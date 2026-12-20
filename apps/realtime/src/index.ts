/**
 * GREEDSTREET Realtime Server — Cloudflare Workers + Durable Objects
 *
 * Replaces the shared public MQTT relay with isolated per-room Durable Objects:
 *   - GET /health              → health check
 *   - GET /api/rooms           → live JSON list of public rooms
 *   - GET /ws/room/:roomCode   → WebSocket into isolated RoomDurableObject
 *   - GET /ws/lobby            → WebSocket into singleton LobbyDurableObject
 *
 * Uses Cloudflare WebSocket Hibernation so idle rooms cost near-zero on the free tier.
 */

const MAX_PAYLOAD_BYTES = 1024 * 1024;
const ROOM_INACTIVITY_TTL_MS = 30 * 60 * 1000;
const PUBLIC_ROOM_TTL_MS = 5 * 60 * 1000;
const QUEUE_MEMBER_TTL_MS = 2 * 60 * 1000;

interface WireEnvelope {
  id: string;
  sender: string;
  payload: {
    type: string;
    [key: string]: unknown;
  };
}

interface RoomSnapshot {
  meta?: WireEnvelope;
  roster?: WireEnvelope;
  config?: WireEnvelope;
  startGame?: WireEnvelope;
  gameState?: WireEnvelope;
  updatedAt: number;
}

interface PublicRoomEntry {
  code: string;
  name: string;
  visibility: 'public' | 'private';
  hostName: string;
  hostClientId?: string;
  playerCount?: number;
  createdAt: number;
  lastActivityAt: number;
}

interface QueueEntry {
  id: string;
  name: string;
  color: string;
  avatarUrl?: string;
  isReady: boolean;
  readyAt?: number;
  joinedAt: number;
  updatedAt: number;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}

function parseEnvelope(raw: string): WireEnvelope | null {
  if (!raw || raw.length > MAX_PAYLOAD_BYTES) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<WireEnvelope>;
    if (
      typeof parsed?.id !== 'string' ||
      typeof parsed?.sender !== 'string' ||
      !parsed.payload ||
      typeof parsed.payload !== 'object' ||
      typeof parsed.payload.type !== 'string'
    ) {
      return null;
    }
    return parsed as WireEnvelope;
  } catch {
    return null;
  }
}

export class RoomDurableObject {
  private readonly state: DurableObjectState;
  private snapshot: RoomSnapshot | null = null;
  private loaded = false;

  constructor(state: DurableObjectState, _env: Env) {
    this.state = state;
  }

  private async ensureLoaded(): Promise<RoomSnapshot> {
    if (!this.loaded) {
      this.snapshot = (await this.state.storage.get<RoomSnapshot>('snapshot')) ?? {
        updatedAt: Date.now(),
      };
      this.loaded = true;
    }
    return this.snapshot!;
  }

  private async persistSnapshot(snapshot: RoomSnapshot): Promise<void> {
    snapshot.updatedAt = Date.now();
    this.snapshot = snapshot;
    await this.state.storage.put('snapshot', snapshot);
    await this.state.storage.setAlarm(Date.now() + ROOM_INACTIVITY_TTL_MS);
  }

  private broadcast(raw: string, exclude?: WebSocket): void {
    for (const socket of this.state.getWebSockets()) {
      if (exclude && socket === exclude) continue;
      try {
        socket.send(raw);
      } catch {
        // Closed socket will be cleaned up by runtime
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      if (url.pathname.endsWith('/snapshot')) {
        const snap = await this.ensureLoaded();
        return jsonResponse({ snapshot: snap });
      }
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.state.acceptWebSocket(server);

    const snap = await this.ensureLoaded();
    const replay: (WireEnvelope | undefined)[] = [
      snap.meta,
      snap.config,
      snap.roster,
      snap.startGame,
      snap.gameState,
    ];
    for (const env of replay) {
      if (!env) continue;
      try {
        server.send(JSON.stringify(env));
      } catch {
        break;
      }
    }

    return new Response(null, { status: 101, webSocket: client } as CloudflareResponseInit);
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const raw = typeof message === 'string' ? message : new TextDecoder().decode(message);
    if (raw === '{"type":"PING"}') {
      try {
        ws.send('{"type":"PONG"}');
      } catch {
        // ignore
      }
      return;
    }

    const env = parseEnvelope(raw);
    if (!env) return;

    const snap = await this.ensureLoaded();
    const msgType = env.payload.type;

    if (msgType === 'ROOM_META') {
      snap.meta = env;
      await this.persistSnapshot(snap);
    } else if (msgType === 'LOBBY_ROSTER') {
      snap.roster = env;
      await this.persistSnapshot(snap);
    } else if (msgType === 'ROOM_CONFIG') {
      snap.config = env;
      await this.persistSnapshot(snap);
    } else if (msgType === 'START_GAME') {
      snap.startGame = env;
      snap.gameState = undefined;
      await this.persistSnapshot(snap);
    } else if (msgType === 'STATE_SYNC') {
      snap.gameState = env;
      await this.persistSnapshot(snap);
    } else if (msgType === 'DELETE_ROOM') {
      this.broadcast(raw, ws);
      await this.state.storage.deleteAll();
      this.snapshot = { updatedAt: Date.now() };
      return;
    } else if (msgType === 'SYNC_REQUEST') {
      const replay: (WireEnvelope | undefined)[] = [
        snap.meta,
        snap.config,
        snap.roster,
        snap.startGame,
        snap.gameState,
      ];
      for (const item of replay) {
        if (!item) continue;
        try {
          ws.send(JSON.stringify(item));
        } catch {
          break;
        }
      }
    }

    // Fan out to all other connected sockets in this isolated room.
    this.broadcast(raw, ws);
  }

  async webSocketClose(_ws: WebSocket, _code: number, _reason: string, _wasClean: boolean): Promise<void> {
    // WebSocket Hibernation handles socket disposal automatically.
  }

  async alarm(): Promise<void> {
    if (this.state.getWebSockets().length === 0) {
      await this.state.storage.deleteAll();
      this.snapshot = null;
      this.loaded = false;
      return;
    }
    await this.state.storage.setAlarm(Date.now() + ROOM_INACTIVITY_TTL_MS);
  }
}

export class LobbyDurableObject {
  private readonly state: DurableObjectState;
  private rooms = new Map<string, PublicRoomEntry>();
  private queue = new Map<string, QueueEntry>();
  private loaded = false;

  constructor(state: DurableObjectState, _env: Env) {
    this.state = state;
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    const savedRooms = (await this.state.storage.get<PublicRoomEntry[]>('public_rooms')) ?? [];
    const now = Date.now();
    this.rooms = new Map(
      savedRooms
        .filter((r) => r?.code && now - (r.lastActivityAt || r.createdAt || 0) <= PUBLIC_ROOM_TTL_MS)
        .map((r) => [r.code, r])
    );
    this.loaded = true;
  }

  private pruneStale(): boolean {
    const now = Date.now();
    let changed = false;
    for (const [code, room] of this.rooms.entries()) {
      if (now - (room.lastActivityAt || room.createdAt || 0) > PUBLIC_ROOM_TTL_MS) {
        this.rooms.delete(code);
        changed = true;
      }
    }
    for (const [id, member] of this.queue.entries()) {
      if (now - (member.updatedAt || member.joinedAt || 0) > QUEUE_MEMBER_TTL_MS) {
        this.queue.delete(id);
        changed = true;
      }
    }
    return changed;
  }

  private broadcast(payload: unknown, exclude?: WebSocket): void {
    const raw = JSON.stringify(payload);
    for (const socket of this.state.getWebSockets()) {
      if (exclude && socket === exclude) continue;
      try {
        socket.send(raw);
      } catch {
        // ignore closed sockets
      }
    }
  }

  private getPublicRoomsList(): PublicRoomEntry[] {
    this.pruneStale();
    return Array.from(this.rooms.values()).sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  }

  private getQueueList(): QueueEntry[] {
    this.pruneStale();
    return Array.from(this.queue.values()).sort((a, b) => a.joinedAt - b.joinedAt);
  }

  async fetch(request: Request): Promise<Response> {
    await this.ensureLoaded();
    const url = new URL(request.url);

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      if (url.pathname.endsWith('/rooms')) {
        return jsonResponse({ rooms: this.getPublicRoomsList() });
      }
      return jsonResponse({
        rooms: this.getPublicRoomsList().length,
        queued: this.getQueueList().length,
      });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.state.acceptWebSocket(server);

    try {
      server.send(JSON.stringify({ type: 'PUBLIC_ROOMS', rooms: this.getPublicRoomsList() }));
      server.send(JSON.stringify({ type: 'QUEUE_STATE', members: this.getQueueList() }));
    } catch {
      // ignore
    }

    return new Response(null, { status: 101, webSocket: client } as CloudflareResponseInit);
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.ensureLoaded();
    const raw = typeof message === 'string' ? message : new TextDecoder().decode(message);
    if (!raw || raw.length > MAX_PAYLOAD_BYTES) return;

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = msg.type;
    if (type === 'PING') {
      try {
        ws.send('{"type":"PONG"}');
      } catch {
        // ignore
      }
      return;
    }

    if (type === 'UPSERT_ROOM' && msg.room && typeof msg.room === 'object') {
      const r = msg.room as PublicRoomEntry;
      if (r.code && r.visibility === 'public') {
        const entry: PublicRoomEntry = {
          code: normalizeRoomCode(r.code),
          name: String(r.name || 'GREEDSTREET Room').slice(0, 60),
          visibility: 'public',
          hostName: String(r.hostName || 'Host').slice(0, 32),
          hostClientId: typeof r.hostClientId === 'string' ? r.hostClientId : undefined,
          playerCount: typeof r.playerCount === 'number' ? r.playerCount : 1,
          createdAt: typeof r.createdAt === 'number' ? r.createdAt : Date.now(),
          lastActivityAt: Date.now(),
        };
        this.rooms.set(entry.code, entry);
        await this.state.storage.put('public_rooms', this.getPublicRoomsList());
        this.broadcast({ type: 'PUBLIC_ROOMS', rooms: this.getPublicRoomsList() });
      }
      return;
    }

    if (type === 'REMOVE_ROOM' && typeof msg.code === 'string') {
      const code = normalizeRoomCode(msg.code);
      if (this.rooms.delete(code)) {
        await this.state.storage.put('public_rooms', this.getPublicRoomsList());
        this.broadcast({ type: 'PUBLIC_ROOMS', rooms: this.getPublicRoomsList() });
      }
      return;
    }

    if (type === 'QUEUE_UPSERT' && msg.member && typeof msg.member === 'object') {
      const m = msg.member as QueueEntry;
      if (typeof m.id === 'string' && m.id) {
        this.queue.set(m.id, {
          ...m,
          updatedAt: Date.now(),
        });
        this.broadcast({ type: 'QUEUE_STATE', members: this.getQueueList() });
      }
      return;
    }

    if (type === 'QUEUE_LEAVE' && typeof msg.memberId === 'string') {
      if (this.queue.delete(msg.memberId)) {
        this.broadcast({ type: 'QUEUE_STATE', members: this.getQueueList() });
      }
      return;
    }

    if (type === 'QUEUE_START') {
      this.broadcast(msg, ws);
    }
  }

  async webSocketClose(_ws: WebSocket): Promise<void> {
    this.pruneStale();
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/health' || path === '/') {
      return jsonResponse({ ok: true, service: 'greedstreet-realtime' });
    }

    if (path === '/api/rooms') {
      const lobby = env.LOBBY.get(env.LOBBY.idFromName('global'));
      return lobby.fetch(new Request(`${url.origin}/rooms`, request));
    }

    if (path === '/ws/lobby') {
      const lobby = env.LOBBY.get(env.LOBBY.idFromName('global'));
      return lobby.fetch(request);
    }

    if (path.startsWith('/ws/room/')) {
      const rawCode = path.slice('/ws/room/'.length);
      const code = normalizeRoomCode(rawCode);
      if (!code) {
        return jsonResponse({ error: 'Invalid room code' }, 400);
      }
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      return stub.fetch(request);
    }

    return jsonResponse({ error: 'Not found' }, 404);
  },
};
