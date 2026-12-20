import { describe, expect, it } from 'vitest';
import {
  buildLobbyWebSocketUrl,
  buildRoomWebSocketUrl,
  getRealtimeBaseUrl,
  isRealtimeEnabled,
  normalizeRealtimeRoomCode,
} from './realtimeTransport';

describe('realtimeTransport', () => {
  it('stays disabled when VITE_REALTIME_URL is empty or whitespace', () => {
    expect(getRealtimeBaseUrl('')).toBeNull();
    expect(getRealtimeBaseUrl('   ')).toBeNull();
    expect(isRealtimeEnabled('')).toBe(false);
    expect(buildRoomWebSocketUrl('GR-1234', '')).toBeNull();
    expect(buildLobbyWebSocketUrl('')).toBeNull();
  });

  it('normalizes https/wss URLs and builds room and lobby WebSocket endpoints', () => {
    expect(getRealtimeBaseUrl('https://greedstreet.workers.dev/')).toBe(
      'https://greedstreet.workers.dev'
    );
    expect(getRealtimeBaseUrl('wss://greedstreet.workers.dev///')).toBe(
      'https://greedstreet.workers.dev'
    );
    expect(getRealtimeBaseUrl('greedstreet.workers.dev')).toBe(
      'https://greedstreet.workers.dev'
    );
    expect(isRealtimeEnabled('https://greedstreet.workers.dev')).toBe(true);

    expect(buildRoomWebSocketUrl('gr-4f8k!', 'https://greedstreet.workers.dev/')).toBe(
      'wss://greedstreet.workers.dev/ws/room/GR-4F8K'
    );
    expect(buildRoomWebSocketUrl('QM-9999', 'http://localhost:8787')).toBe(
      'ws://localhost:8787/ws/room/QM-9999'
    );
    expect(buildLobbyWebSocketUrl('https://greedstreet.workers.dev/')).toBe(
      'wss://greedstreet.workers.dev/ws/lobby'
    );
  });

  it('sanitizes room codes safely', () => {
    expect(normalizeRealtimeRoomCode('  gr-ab12/.. ')).toBe('GR-AB12');
    expect(normalizeRealtimeRoomCode('')).toBe('');
  });
});
