/**
 * Thin WebSocket transport for the GREEDSTREET Cloudflare Durable Objects server.
 * Activated automatically when `VITE_REALTIME_URL` is configured; otherwise the
 * frontend transparently falls back to the existing MQTT relay in `friendLobby.ts`.
 */

export function getRealtimeBaseUrl(raw?: string): string | null {
  const source =
    raw !== undefined
      ? raw
      : (import.meta as { env?: { VITE_REALTIME_URL?: string } }).env?.VITE_REALTIME_URL ?? '';
  const trimmed = source.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^wss?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^wss:\/\//i, 'https://').replace(/^ws:\/\//i, 'http://');
  }
  return `https://${trimmed}`;
}

export function isRealtimeEnabled(raw?: string): boolean {
  return getRealtimeBaseUrl(raw) !== null;
}

export function normalizeRealtimeRoomCode(roomCode: string): string {
  return roomCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}

export function buildRoomWebSocketUrl(roomCode: string, rawBase?: string): string | null {
  const base = getRealtimeBaseUrl(rawBase);
  const code = normalizeRealtimeRoomCode(roomCode);
  if (!base || !code) return null;
  const wsBase = base.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
  return `${wsBase}/ws/room/${encodeURIComponent(code)}`;
}

export function buildLobbyWebSocketUrl(rawBase?: string): string | null {
  const base = getRealtimeBaseUrl(rawBase);
  if (!base) return null;
  const wsBase = base.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
  return `${wsBase}/ws/lobby`;
}

export interface RoomWebSocketClient {
  send(payload: string): boolean;
  isOpen(): boolean;
  close(): void;
}

function createReconnectingWebSocket(
  url: string | null,
  callbacks: {
    onOpen: () => void;
    onMessage: (raw: string) => void;
    onStatus: (status: 'connecting' | 'ready' | 'error') => void;
  }
): RoomWebSocketClient | null {
  if (!url || typeof WebSocket === 'undefined') return null;

  let socket: WebSocket | null = null;
  let closed = false;
  let attempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;

  const clearTimers = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  const connect = () => {
    if (closed) return;
    callbacks.onStatus('connecting');
    try {
      const ws = new WebSocket(url);
      socket = ws;

      ws.addEventListener('open', () => {
        if (closed || socket !== ws) return;
        attempt = 0;
        callbacks.onStatus('ready');
        callbacks.onOpen();
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send('{"type":"PING"}');
            } catch {
              // ignore
            }
          }
        }, 25_000);
      });

      ws.addEventListener('message', (event) => {
        if (closed || socket !== ws) return;
        const data = typeof event.data === 'string' ? event.data : '';
        if (!data || data === '{"type":"PONG"}') return;
        callbacks.onMessage(data);
      });

      ws.addEventListener('close', () => {
        if (socket === ws) socket = null;
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (closed) return;
        callbacks.onStatus('connecting');
        const delay = Math.min(10_000, 1_000 * Math.pow(2, attempt++));
        reconnectTimer = setTimeout(connect, delay);
      });

      ws.addEventListener('error', () => {
        if (!closed) callbacks.onStatus('error');
      });
    } catch {
      callbacks.onStatus('error');
      if (!closed) {
        const delay = Math.min(10_000, 1_000 * Math.pow(2, attempt++));
        reconnectTimer = setTimeout(connect, delay);
      }
    }
  };

  connect();

  return {
    send(payload: string): boolean {
      if (!socket || socket.readyState !== WebSocket.OPEN) return false;
      try {
        socket.send(payload);
        return true;
      } catch {
        return false;
      }
    },
    isOpen(): boolean {
      return Boolean(socket && socket.readyState === WebSocket.OPEN);
    },
    close(): void {
      closed = true;
      clearTimers();
      try {
        socket?.close();
      } catch {
        // ignore
      }
      socket = null;
    },
  };
}

export function createRoomWebSocket(
  roomCode: string,
  callbacks: {
    onOpen: () => void;
    onMessage: (raw: string) => void;
    onStatus: (status: 'connecting' | 'ready' | 'error') => void;
  },
  rawBase?: string
): RoomWebSocketClient | null {
  return createReconnectingWebSocket(buildRoomWebSocketUrl(roomCode, rawBase), callbacks);
}

export function createLobbyWebSocket(
  callbacks: {
    onOpen: () => void;
    onMessage: (raw: string) => void;
    onStatus: (status: 'connecting' | 'ready' | 'error') => void;
  },
  rawBase?: string
): RoomWebSocketClient | null {
  return createReconnectingWebSocket(buildLobbyWebSocketUrl(rawBase), callbacks);
}
