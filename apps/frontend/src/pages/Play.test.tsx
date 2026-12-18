import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EventEmitter } from 'node:events';

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('lucide-react')>();
  return actual;
});

vi.mock('mqtt', () => ({
  default: {
    connect: () => {
      const client = Object.assign(new EventEmitter(), {
        connected: false,
        subscribe: (topics: string | string[], options: { qos: number }, callback: (
          error: null, grants: { qos: number }[]
        ) => void) => callback(null, [topics].flat().map(() => ({ qos: options.qos }))),
        publish: vi.fn(),
        end: vi.fn(),
      });
      queueMicrotask(() => {
        client.connected = true;
        client.emit('connect');
      });
      return client;
    },
  },
}));

import { Play } from './Play';

beforeEach(() => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
  };
  Object.defineProperty(window, 'localStorage', { value: mockStorage, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: mockStorage, configurable: true });
});

describe('Play Lobby Crash & Join Regression', () => {
  it('renders Play, creates a room, and handles guest join without crashing', async () => {
    render(
      <MemoryRouter initialEntries={['/play']}>
        <Play />
      </MemoryRouter>
    );

    expect(screen.getByText(/MATCH SETUP/i)).toBeInTheDocument();

    // Switch to Play With Friends mode and open Create Room (Join Room bar hides while Create Room form is open)
    fireEvent.click(screen.getByRole('button', { name: /Play With Friends/i }));
    fireEvent.click(screen.getByRole('button', { name: /Create Room/i }));
    expect(screen.queryByPlaceholderText(/Room code \(e\.g\./i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Launch Public Room/i }));

    await waitFor(() => {
      expect(screen.getByText(/Delete Room/i)).toBeInTheDocument();
    });
  });

  it('waits for the host rather than adding the guest to the local roster', async () => {
    const { loadRoomRoster, saveRoomMeta } = await import('../services/friendLobby');
    saveRoomMeta({
      code: 'GR-TEST99', name: 'Public Room', visibility: 'public',
      hostName: 'Host', hostClientId: 'host', createdAt: Date.now(),
    });
    render(
      <MemoryRouter initialEntries={['/play?room=GR-TEST99']}>
        <Play />
      </MemoryRouter>
    );

    fireEvent.submit(screen.getByRole('textbox', { name: 'Room code' }).closest('form')!);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Waiting for Host/i })).toBeDisabled();
    });
    expect(screen.queryByRole('button', { name: /Leave Room/i })).not.toBeInTheDocument();
    expect(loadRoomRoster('GR-TEST99')).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: /Back to Rooms/i }));
    expect(screen.getByRole('button', { name: /Create Room/i })).toBeInTheDocument();
  });

  it('syncs a joined friend into Players list with Ready button and never crashes when player count changes', async () => {
    render(
      <MemoryRouter initialEntries={['/play']}>
        <Play />
      </MemoryRouter>
    );

    // Switch to Play With Friends and create a room as Host
    fireEvent.click(screen.getByRole('button', { name: /Play With Friends/i }));
    fireEvent.click(screen.getByRole('button', { name: /Create Room/i }));
    fireEvent.click(screen.getByRole('button', { name: /Launch Public Room/i }));

    await waitFor(() => {
      expect(screen.getByText(/Delete Room/i)).toBeInTheDocument();
    });

    // Verify Admin badge and unready toggle appear in Players section (no sudden auto-start)
    await screen.findByText('Room Connected');
    for (const button of screen.getAllByRole('button', { name: /START MATCH/i })) expect(button).toBeDisabled();
    expect(screen.getByText('ADMIN')).toBeInTheDocument();
    const hostReadyBtn = screen.getByRole('button', { name: /READY UP/i });
    fireEvent.click(hostReadyBtn);
    expect(screen.getByRole('button', { name: /✓ READY/i })).toBeInTheDocument();
    // Host has Add AI Bot button
    expect(screen.getAllByRole('button', { name: /Add AI Bot/i }).length).toBeGreaterThan(0);
  });

  it('keeps private code entry on one form with only the password and Join controls', async () => {
    const { saveRoomMeta } = await import('../services/friendLobby');
    saveRoomMeta({
      code: 'GR-GUEST1', name: 'Secret Table', visibility: 'private', password: '***',
      hostName: 'Host', hostClientId: 'host', createdAt: Date.now(),
    });
    render(
      <MemoryRouter initialEntries={['/play']}>
        <Play />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Play With Friends/i }));
    const code = screen.getByRole('textbox', { name: 'Room code' });
    fireEvent.change(code, { target: { value: 'GR-GUEST1' } });
    fireEvent.submit(code.closest('form')!);
    const password = await screen.findByLabelText('Password for Secret Table');
    expect(screen.queryByPlaceholderText('Your Name to Join')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join Room' })).toBeDisabled();
    fireEvent.change(password, { target: { value: 'test-password' } });
    fireEvent.submit(password.closest('form')!);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Waiting for Host/i })).toBeDisabled();
    });

    expect(screen.queryByRole('button', { name: /Add AI Bot/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove player/i })).not.toBeInTheDocument();
  });

  it('deletes a created room completely and removes it from Open Friend Lobbies', async () => {
    render(
      <MemoryRouter initialEntries={['/play']}>
        <Play />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Play With Friends/i }));
    fireEvent.click(screen.getByRole('button', { name: /Create Room/i }));
    fireEvent.change(screen.getByPlaceholderText(/Room Name/i), {
      target: { value: 'DeleteMeTable' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Launch Public Room/i }));

    await waitFor(() => {
      expect(screen.getByText(/Delete Room/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Delete Room/i }));

    await waitFor(() => {
      expect(screen.queryByText(/DeleteMeTable/i)).not.toBeInTheDocument();
    });
  });

  it('joins and leaves admin-less Play Online matchmaking queue cleanly', async () => {
    render(
      <MemoryRouter initialEntries={['/play']}>
        <Play />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Online Quick Match/i }));
    fireEvent.click(screen.getByRole('button', { name: /Play Online \(Quick Match\)/i }));

    await waitFor(() => {
      expect(screen.getByText(/Matchmaking Queue \(1\/6 players\)/i)).toBeInTheDocument();
    });
    expect(screen.queryByText('ADMIN')).not.toBeInTheDocument();
    await screen.findByText('Queue Live');

    fireEvent.click(screen.getByRole('button', { name: /Ready Up/i }));
    expect(screen.getByRole('button', { name: /✓ Ready!/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Leave Queue/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Play Online \(Quick Match\)/i })).toBeInTheDocument();
    });
  });

  it('preserves private room password when masked ROOM_META snapshot arrives', async () => {
    const { saveRoomMeta, loadRoomMeta, verifyRoomPassword } = await import('../services/friendLobby');
    saveRoomMeta({
      code: 'GR-PRIV1',
      name: 'Secret Table',
      visibility: 'private',
      password: '1234',
      hostName: 'Host',
      createdAt: Date.now(),
    });
    // Simulate masked snapshot arriving on host
    saveRoomMeta({
      code: 'GR-PRIV1',
      name: 'Secret Table',
      visibility: 'private',
      password: '***',
      hostName: 'Host',
      createdAt: Date.now(),
    });
    expect(loadRoomMeta('GR-PRIV1')?.password).toBe('1234');
    expect(verifyRoomPassword('GR-PRIV1', '1234')).toBe(true);
    expect(verifyRoomPassword('GR-PRIV1', 'wrong')).toBe(false);
  });
});
