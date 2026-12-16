import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLocalMatchState } from '../store/gameStore';
import { joinOnlineQueue, ONLINE_MATCH_START_TIMEOUT_MS } from './friendLobby';

const relay = vi.hoisted(() => ({ connect: vi.fn() }));
vi.mock('mqtt', () => ({ default: relay }));

function setupQueue() {
  const publish = vi.fn((_topic: string, _message: string, _options: object, done?: () => void) => done?.());
  const client = Object.assign(new EventEmitter(), {
    connected: true,
    subscribe: (topics: string[], _options: object, done: (err: null, grants: { qos: number }[]) => void) =>
      done(null, topics.map(() => ({ qos: 1 }))),
    publish,
    end: vi.fn(),
  });
  relay.connect.mockReturnValue(client);
  const player = (id: string, color: string) => ({
    id, name: id, color, isReady: true, readyAt: Date.now(), joinedAt: Date.now(),
  });
  const host = player('host', '#ff0000');
  const guest = player('guest', '#0000ff');
  const session = joinOnlineQueue(host, { onQueueChange: vi.fn(), onMatchStart: vi.fn() });
  client.emit('connect');
  const rosterTopic = publish.mock.calls[0][0].replace(/\/host$/, '/guest');
  const guestReady = (isReady: boolean) => {
    client.emit('message', rosterTopic, JSON.stringify({ ...guest, isReady, updatedAt: Date.now() }));
  };
  guestReady(true);
  const offer = () => {
    const gameState = createLocalMatchState([host, guest].map(({ id, name, color }) => ({
      name, color, clientId: id, isAI: false,
    })));
    return { gameId: gameState.id, roomCode: 'QM-TEST', gameState, playerIds: [host.id, guest.id] };
  };
  const startMessages = () => publish.mock.calls
    .filter(([topic]) => topic !== publish.mock.calls[0][0])
    .map(([topic, message]) => ({ topic, type: JSON.parse(message).type }));
  const ack = (gameId: string) => {
    client.emit('message', startMessages().at(-1)?.topic, JSON.stringify({ type: 'ack', gameId, memberId: guest.id }));
  };
  return { session, offer, startMessages, ack, guestReady };
}

describe('Quick Match coordinator', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('times out without an acknowledgement, ignores a stale ACK, and can retry', async () => {
    vi.useFakeTimers();
    const { session, offer, startMessages, ack } = setupQueue();
    try {
      const abandoned = offer();
      const firstAttempt = session.startMatch(abandoned);
      await vi.advanceTimersByTimeAsync(ONLINE_MATCH_START_TIMEOUT_MS);
      await expect(firstAttempt).resolves.toBe(false);
      const next = offer();
      const secondAttempt = session.startMatch(next);
      ack(abandoned.gameId);
      expect(startMessages().some(({ type }) => type === 'commit')).toBe(false);
      ack(next.gameId);
      await expect(secondAttempt).resolves.toBe(true);
      expect(startMessages().filter(({ type }) => type === 'commit')).toHaveLength(1);
    } finally {
      session.leave();
    }
  });

  it('does not commit when a guest withdraws readiness before its ACK arrives', async () => {
    vi.useFakeTimers();
    const { session, offer, startMessages, ack, guestReady } = setupQueue();
    try {
      const game = offer();
      const start = session.startMatch(game);
      guestReady(false);
      ack(game.gameId);
      await expect(start).resolves.toBe(false);
      expect(startMessages().map(({ type }) => type)).toEqual(['prepare']);
    } finally {
      session.leave();
    }
  });
});
