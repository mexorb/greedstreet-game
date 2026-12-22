import mqtt, { type MqttClient } from 'mqtt';
import type { GameState, Move, MoveActionResult } from '@greedstreet/shared';
import { parseAvatarUrl, parseLocalAvatar, stripLocalAvatarsForSync } from './avatar';
import {
  createLobbyWebSocket,
  createRoomWebSocket,
  isRealtimeEnabled,
  type RoomWebSocketClient,
} from './realtimeTransport';
import {
  MAX_ROOM_PAYLOAD_BYTES,
  parseAndValidateRoomEnvelope,
  type ConnectionLifecycleState,
  type FriendLobbyMember,
  type InboundRoomMessage,
  type RoomAIBotConfig,
  type RoomLobbyConfig,
  type RoomMeta,
  type RoomSyncMessage,
} from './roomProtocol';

export type {
  ConnectionLifecycleState,
  FriendLobbyMember,
  InboundRoomMessage,
  RoomAIBotConfig,
  RoomLobbyConfig,
  RoomMeta,
  RoomSyncMessage,
};

function getDeletedRoomsMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem('greedstreet_deleted_rooms');
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function markRoomDeleted(roomCode: string, deleted = true): void {
  try {
    const map = getDeletedRoomsMap();
    const now = Date.now();
    // Prune deleted markers older than 24 hours
    for (const [k, ts] of Object.entries(map)) {
      if (now - ts > 24 * 60 * 60 * 1000) delete map[k];
    }
    if (deleted) {
      map[roomCode] = now;
    } else {
      delete map[roomCode];
    }
    localStorage.setItem('greedstreet_deleted_rooms', JSON.stringify(map));
  } catch {
    // ignore
  }
}

function isRoomDeleted(roomCode: string): boolean {
  return Boolean(getDeletedRoomsMap()[roomCode]);
}

function isRoomExpired(meta: RoomMeta): boolean {
  const last = meta.lastActivityAt ?? meta.createdAt ?? 0;
  return last > 0 && Date.now() - last > ROOM_INACTIVITY_TTL_MS;
}

export function saveRoomMeta(meta: RoomMeta): void {
  try {
    markRoomDeleted(meta.code, false);
    let resolvedPassword = meta.password;
    if (resolvedPassword === '***') {
      const existingRaw = localStorage.getItem(`greedstreet_room_meta_${meta.code}`);
      if (existingRaw) {
        const existing = JSON.parse(existingRaw) as RoomMeta;
        if (existing.password && existing.password !== '***') {
          resolvedPassword = existing.password;
        }
      }
    }
    const stamped: RoomMeta = { ...meta, password: resolvedPassword, lastActivityAt: Date.now() };
    localStorage.setItem(`greedstreet_room_meta_${meta.code}`, JSON.stringify(stamped));
    const list = listRooms().filter((r) => r.code !== meta.code);
    list.unshift(stamped);
    localStorage.setItem('greedstreet_rooms_dir', JSON.stringify(list.slice(0, 15)));
  } catch {
    // ignore storage errors
  }
}

export function loadRoomMeta(roomCode: string): RoomMeta | null {
  try {
    if (isRoomDeleted(roomCode)) return null;
    const raw = localStorage.getItem(`greedstreet_room_meta_${roomCode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RoomMeta;
    if (isRoomExpired(parsed)) {
      localStorage.removeItem(`greedstreet_room_meta_${roomCode}`);
      localStorage.removeItem(`greedstreet_room_${roomCode}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function listRooms(): RoomMeta[] {
  try {
    const raw = localStorage.getItem('greedstreet_rooms_dir');
    const parsed = raw ? (JSON.parse(raw) as RoomMeta[]) : [];
    const active = parsed.filter((r) => !isRoomExpired(r) && !isRoomDeleted(r.code));
    if (active.length !== parsed.length) {
      localStorage.setItem('greedstreet_rooms_dir', JSON.stringify(active));
      for (const expired of parsed) {
        if (isRoomExpired(expired) || isRoomDeleted(expired.code)) {
          localStorage.removeItem(`greedstreet_room_meta_${expired.code}`);
          localStorage.removeItem(`greedstreet_room_${expired.code}`);
        }
      }
    }
    return active;
  } catch {
    return [];
  }
}

export function verifyRoomPassword(roomCode: string, inputPassword: string): boolean {
  const meta = loadRoomMeta(roomCode);
  if (!meta || meta.visibility === 'public') return true;
  const expected = (meta.password || '').trim();
  if (!expected) return true;
  return expected === inputPassword.trim();
}

export const ROOM_INACTIVITY_TTL_MS = 30 * 60 * 1000;

function getOrCreateTabClientId(): string {
  const fallback =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `tab-${Math.random().toString(36).slice(2, 10)}`;
  if (typeof window === 'undefined') return fallback;
  try {
    // Persist across refreshes & new tabs on the same browser so Admin never loses ownership
    const existingLocal = window.localStorage.getItem('greedstreet_device_id');
    if (existingLocal) return existingLocal;
    const existingSession = window.sessionStorage.getItem('greedstreet_client_id');
    const chosen = existingSession || fallback;
    window.localStorage.setItem('greedstreet_device_id', chosen);
    window.sessionStorage.setItem('greedstreet_client_id', chosen);
    return chosen;
  } catch {
    return fallback;
  }
}

export const TAB_CLIENT_ID = getOrCreateTabClientId();

export function markRoomHost(roomCode: string, host: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem('greedstreet_host_rooms');
    const set = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
    if (host) set.add(roomCode);
    else set.delete(roomCode);
    window.localStorage.setItem('greedstreet_host_rooms', JSON.stringify(Array.from(set)));
  } catch {
    // ignore storage errors
  }
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'GR-';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function getRoomShareUrl(roomCode: string): string {
  if (typeof window === 'undefined') return `/play?room=${roomCode}`;
  const base = (import.meta.env?.BASE_URL || '/').replace(/\/$/, '');
  return `${window.location.origin}${base}/play?room=${encodeURIComponent(roomCode)}`;
}

export function loadRoomRoster(roomCode: string): FriendLobbyMember[] {
  try {
    const raw = localStorage.getItem(`greedstreet_room_${roomCode}`);
    return raw ? (JSON.parse(raw) as FriendLobbyMember[]) : [];
  } catch {
    return [];
  }
}

export function saveRoomRoster(roomCode: string, members: FriendLobbyMember[]): void {
  try {
    localStorage.setItem(`greedstreet_room_${roomCode}`, JSON.stringify(members));
  } catch {
    // ignore storage quota errors
  }
}

export function loadRoomConfig(roomCode: string): RoomLobbyConfig | null {
  try {
    const raw = localStorage.getItem(`greedstreet_room_cfg_${roomCode}`);
    return raw ? (JSON.parse(raw) as RoomLobbyConfig) : null;
  } catch {
    return null;
  }
}

export function saveRoomConfig(roomCode: string, config: RoomLobbyConfig): void {
  try {
    localStorage.setItem(`greedstreet_room_cfg_${roomCode}`, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export interface ActiveRoomMatch {
  gameId: string;
  roomCode: string;
  displayCode?: string;
  roomName?: string;
  updatedAt: number;
}

const ACTIVE_MATCH_TTL_MS = 10 * 60 * 1000;
const ACTIVE_MATCH_INDEX_KEY = 'greedstreet_active_matches_idx';

export function destroyActiveRoomMatch(roomCode: string): void {
  if (!roomCode) return;
  try {
    const clean = cleanTopicCode(roomCode);
    localStorage.removeItem(`greedstreet_active_match_${clean}`);
    const idxRaw = localStorage.getItem(ACTIVE_MATCH_INDEX_KEY);
    if (idxRaw) {
      const idx = JSON.parse(idxRaw) as ActiveRoomMatch[];
      localStorage.setItem(
        ACTIVE_MATCH_INDEX_KEY,
        JSON.stringify(idx.filter((m) => m.roomCode !== clean))
      );
    }
  } catch {
    // ignore
  }
}

export function saveActiveRoomMatch(roomCode: string, gameId: string, roomName?: string): void {
  if (!roomCode || !gameId) return;
  try {
    const clean = cleanTopicCode(roomCode);
    const meta = loadRoomMeta(roomCode);
    const entry: ActiveRoomMatch = {
      gameId,
      roomCode: clean,
      displayCode: roomCode,
      roomName: roomName || meta?.name,
      updatedAt: Date.now(),
    };
    localStorage.setItem(`greedstreet_active_match_${clean}`, JSON.stringify(entry));
    const idxRaw = localStorage.getItem(ACTIVE_MATCH_INDEX_KEY);
    const idx = idxRaw ? (JSON.parse(idxRaw) as ActiveRoomMatch[]) : [];
    const nextIdx = [entry, ...idx.filter((m) => m.roomCode !== clean && Date.now() - (m.updatedAt ?? 0) <= ACTIVE_MATCH_TTL_MS)].slice(0, 10);
    localStorage.setItem(ACTIVE_MATCH_INDEX_KEY, JSON.stringify(nextIdx));
  } catch {
    // ignore
  }
}

export function loadActiveRoomMatch(roomCode: string): ActiveRoomMatch | null {
  if (!roomCode) return null;
  try {
    const clean = cleanTopicCode(roomCode);
    const raw = localStorage.getItem(`greedstreet_active_match_${clean}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveRoomMatch;
    if (!parsed?.gameId || Date.now() - (parsed.updatedAt ?? 0) > ACTIVE_MATCH_TTL_MS) {
      localStorage.removeItem(`greedstreet_active_match_${clean}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function listActiveRoomMatches(): ActiveRoomMatch[] {
  try {
    const raw = localStorage.getItem(ACTIVE_MATCH_INDEX_KEY);
    const parsed = raw ? (JSON.parse(raw) as ActiveRoomMatch[]) : [];
    const active = parsed.filter((m) => m?.gameId && Date.now() - (m.updatedAt ?? 0) <= ACTIVE_MATCH_TTL_MS);
    if (active.length !== parsed.length) {
      localStorage.setItem(ACTIVE_MATCH_INDEX_KEY, JSON.stringify(active));
    }
    return active.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  } catch {
    return [];
  }
}

export function listMyRooms(): RoomMeta[] {
  return listRooms().filter(
    (r) =>
      r.hostClientId === TAB_CLIENT_ID ||
      isLocalRoomHost(r.code) ||
      loadRoomRoster(r.code).some((m) => m.id === TAB_CLIENT_ID)
  );
}

// These relays do not share topics. All clients in a deployment must use the same broker.
const MQTT_BROKER = import.meta.env.VITE_MQTT_BROKER_URL || 'wss://broker.emqx.io:8084/mqtt';
const DIRECTORY_TTL_MS = 60_000;

function relayDebug(event: string, detail?: string): void {
  if (import.meta.env.DEV && import.meta.env.VITE_MQTT_DEBUG === 'true') {
    console.debug(`[game relay] ${event}`, detail ?? '');
  }
}

interface RoomSnapshot {
  meta?: RoomMeta;
  members?: FriendLobbyMember[];
  config?: RoomLobbyConfig;
}

interface ActiveRoomSession {
  roomCode: string;
  isHost: boolean;
  client: MqttClient | null;
  wsClient?: RoomWebSocketClient | null;
  listeners: Set<(msg: RoomSyncMessage, envelope?: InboundRoomMessage) => void>;
  statusListeners: Set<(status: 'connecting' | 'ready' | 'error') => void>;
  status: 'connecting' | 'ready' | 'error';
  disconnectTimer?: ReturnType<typeof setTimeout>;
  directoryTimer?: ReturnType<typeof setInterval>;
  snapshotTimer?: ReturnType<typeof setTimeout>;
  advertise: boolean;
  seenEnvelopeIds: Set<string>;
}

let activeRoomSession: ActiveRoomSession | null = null;

function cleanTopicCode(roomCode: string): string {
  return roomCode.replace(/[^A-Z0-9]/gi, '').toUpperCase();
}

function eventsTopic(roomCode: string): string {
  return `greedstreet/v1/rooms/${cleanTopicCode(roomCode)}/events`;
}

function snapshotTopic(roomCode: string): string {
  return `greedstreet/v1/rooms/${cleanTopicCode(roomCode)}/snapshot`;
}

function nextEnvelopeId(): string {
  return `${TAB_CLIENT_ID}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function rememberEnvelope(seenEnvelopeIds: Set<string>, id: string): boolean {
  if (seenEnvelopeIds.has(id)) return false;
  seenEnvelopeIds.add(id);
  if (seenEnvelopeIds.size > 250) {
    const first = seenEnvelopeIds.values().next().value;
    if (first) seenEnvelopeIds.delete(first);
  }
  return true;
}

function publicRoomTopic(roomCode: string): string {
  return `greedstreet/v1/public-rooms/${cleanTopicCode(roomCode)}`;
}

const publicDirectoryByCode = new Map<string, RoomMeta>();
const publicDirectoryListeners = new Set<(rooms: RoomMeta[]) => void>();
let publicDirectoryClient: MqttClient | null = null;
let publicDirectoryWs: RoomWebSocketClient | null = null;

function sendLobbyCommand(payload: Record<string, unknown>): boolean {
  if (publicDirectoryWs?.isOpen()) {
    return publicDirectoryWs.send(JSON.stringify(payload));
  }
  return false;
}

function notifyPublicDirectoryListeners(): void {
  const now = Date.now();
  for (const [code, room] of publicDirectoryByCode) {
    if (now - (room.lastActivityAt ?? room.createdAt) > DIRECTORY_TTL_MS || isRoomDeleted(room.code)) {
      publicDirectoryByCode.delete(code);
    }
  }
  const sorted = Array.from(publicDirectoryByCode.values())
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  publicDirectoryListeners.forEach((fn) => fn(sorted));
}

export function subscribePublicRooms(onRoomsChange: (rooms: RoomMeta[]) => void): () => void {
  publicDirectoryListeners.add(onRoomsChange);
  notifyPublicDirectoryListeners();

  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
    return () => {
      publicDirectoryListeners.delete(onRoomsChange);
    };
  }

  if (isRealtimeEnabled()) {
    if (!publicDirectoryWs) {
      publicDirectoryWs = createLobbyWebSocket({
        onStatus: () => {},
        onOpen: () => {},
        onMessage: (raw) => {
          try {
            const msg = JSON.parse(raw) as { type?: string; rooms?: RoomMeta[] };
            if (msg?.type === 'PUBLIC_ROOMS' && Array.isArray(msg.rooms)) {
              publicDirectoryByCode.clear();
              for (const room of msg.rooms) {
                if (room?.code && room.visibility === 'public' && !isRoomDeleted(room.code)) {
                  publicDirectoryByCode.set(cleanTopicCode(room.code), { ...room, password: undefined });
                }
              }
              notifyPublicDirectoryListeners();
            }
          } catch {
            // ignore malformed lobby message
          }
        },
      });
    }
  } else if (!publicDirectoryClient) {
    const client = mqtt.connect(MQTT_BROKER, {
      clientId: `gs-dir-${TAB_CLIENT_ID.slice(0, 8)}-${Math.random().toString(36).slice(2, 6)}`,
      clean: true,
      connectTimeout: 5000,
      reconnectPeriod: 4000,
    });
    publicDirectoryClient = client;

    client.on('connect', () => {
      client.subscribe('greedstreet/v1/public-rooms/+', { qos: 1 }, (error, granted) => {
        if (error || granted?.[0]?.qos !== 1) relayDebug('directory subscription failed');
      });
    });
    client.on('error', () => relayDebug('directory connection failed'));

    client.on('message', (topic, rawPayload) => {
      const code = topic.split('/').pop() || '';
      if (rawPayload.length > 4096) return;
      const text = rawPayload.toString().trim();
      if (!text) {
        publicDirectoryByCode.delete(code);
        notifyPublicDirectoryListeners();
        return;
      }
      try {
        const inbound = parseAndValidateRoomEnvelope({
          id: 'public-listing', sender: 'directory', payload: { type: 'ROOM_META', meta: JSON.parse(text) },
        });
        if (inbound?.payload.type !== 'ROOM_META') return;
        const { meta } = inbound.payload;
        if (meta.visibility !== 'public' || cleanTopicCode(meta.code) !== code) return;
        publicDirectoryByCode.set(code, { ...meta, password: undefined });
        notifyPublicDirectoryListeners();
      } catch {
        // ignore malformed directory entry
      }
    });
  }

  const expiryTimer = setInterval(notifyPublicDirectoryListeners, 10_000);
  return () => {
    clearInterval(expiryTimer);
    publicDirectoryListeners.delete(onRoomsChange);
    if (publicDirectoryListeners.size === 0) {
      if (publicDirectoryClient) {
        try {
          publicDirectoryClient.end(true);
        } catch {
          // ignore
        }
        publicDirectoryClient = null;
      }
      if (publicDirectoryWs) {
        try {
          publicDirectoryWs.close();
        } catch {
          // ignore
        }
        publicDirectoryWs = null;
      }
    }
  };
}

export function isLocalRoomHost(roomCode: string): boolean {
  const meta = loadRoomMeta(roomCode);
  if (meta?.hostClientId && meta.hostClientId === TAB_CLIENT_ID) {
    return true;
  }
  if (activeRoomSession && activeRoomSession.roomCode === roomCode) {
    return activeRoomSession.isHost;
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem('greedstreet_host_rooms');
      if (raw && (JSON.parse(raw) as string[]).includes(roomCode)) {
        return true;
      }
    } catch {
      // ignore
    }
  }
  return loadRoomRoster(roomCode).some((m) => m.id === TAB_CLIENT_ID && m.isHost);
}

export function getRoomTransportStatus(
  roomCode?: string | null
): ConnectionLifecycleState {
  if (!roomCode || !activeRoomSession || activeRoomSession.roomCode !== roomCode) {
    return 'local';
  }
  if (activeRoomSession.status === 'ready') return 'connected';
  if (activeRoomSession.status === 'error') return 'reconnecting';
  return 'connecting';
}

const pendingActionAcks = new Map<
  string,
  (ack: Extract<RoomSyncMessage, { type: 'ACTION_ACK' }>) => void
>();

export function sendRoomActionRequest(
  roomCode: string,
  move: Move,
  senderClientId: string = TAB_CLIENT_ID,
  timeoutMs = 6500,
  expectedStateVersion?: number
): Promise<{ result: MoveActionResult; gameState?: GameState }> {
  const requestId = move.actionId || move.id;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingActionAcks.delete(requestId);
      resolve({
        result: {
          status: 'rejected',
          error: 'Host did not confirm action in time (host may be offline or disconnected)',
          reasonCode: 'HOST_TIMEOUT',
          requestId,
        },
      });
    }, timeoutMs);

    pendingActionAcks.set(requestId, (ack) => {
      clearTimeout(timer);
      pendingActionAcks.delete(requestId);
      resolve({ result: ack.result, gameState: ack.gameState });
    });

    if (!broadcastRoomMessage(roomCode, {
      type: 'ACTION_REQUEST',
      requestId,
      senderClientId,
      expectedStateVersion,
      move,
    })) {
      clearTimeout(timer);
      pendingActionAcks.delete(requestId);
      resolve({ result: { status: 'rejected', error: 'The room relay is reconnecting.', requestId } });
    }
  });
}

export function closeRoomChannel(roomCode?: string): void {
  if (!activeRoomSession) return;
  if (roomCode && activeRoomSession.roomCode !== roomCode) return;
  const session = activeRoomSession;
  activeRoomSession = null;
  clearTimeout(session.disconnectTimer);
  clearTimeout(session.snapshotTimer);
  clearInterval(session.directoryTimer);
  try {
    session.client?.end(!session.client.connected);
  } catch {
    // ignore
  }
  try {
    session.wsClient?.close();
  } catch {
    // ignore
  }
  session.wsClient = null;
}

function publishRetainedSnapshot(session: ActiveRoomSession): void {
  const { roomCode, client } = session;
  if (!client?.connected || session.status !== 'ready') return;
  const meta = loadRoomMeta(roomCode);
  const roster = loadRoomRoster(roomCode);
  const config = loadRoomConfig(roomCode) ?? undefined;
  if (!meta && roster.length === 0 && !config) return;
  const safeMeta: RoomMeta | undefined = meta
    ? {
        ...meta,
        password: meta.visibility === 'private' ? '***' : undefined,
        playerCount: roster.length || 1,
        lastActivityAt: Date.now(),
      }
    : undefined;
  const snap: RoomSnapshot = { meta: safeMeta, members: roster.map(wireAvatar), config };
  try {
    client.publish(snapshotTopic(roomCode), JSON.stringify(snap), { retain: true, qos: 1 });
    if (session.advertise && safeMeta?.visibility === 'public') {
      client.publish(publicRoomTopic(roomCode), JSON.stringify(safeMeta), { retain: true, qos: 1 });
    }
  } catch {
    // ignore
  }
}

function scheduleRetainedSnapshot(session: ActiveRoomSession): void {
  if (session.snapshotTimer) clearTimeout(session.snapshotTimer);
  session.snapshotTimer = setTimeout(() => {
    session.snapshotTimer = undefined;
    publishRetainedSnapshot(session);
  }, 25);
}

function publishPublicDirectoryHeartbeat(session: ActiveRoomSession): void {
  const { roomCode, client } = session;
  if (!session.advertise || !client?.connected || session.status !== 'ready') return;
  const meta = loadRoomMeta(roomCode);
  if (!meta || meta.visibility !== 'public') return;
  const roster = loadRoomRoster(roomCode);
  const safeMeta: RoomMeta = {
    ...meta,
    password: undefined,
    playerCount: roster.length || 1,
    lastActivityAt: Date.now(),
  };
  if (session.wsClient?.isOpen() && isRealtimeEnabled()) {
    if (!publicDirectoryWs) {
      publicDirectoryWs = createLobbyWebSocket({
        onStatus: () => {},
        onOpen: () => {
          if (session.advertise) sendLobbyCommand({ type: 'UPSERT_ROOM', room: safeMeta });
        },
        onMessage: () => {},
      });
    } else {
      sendLobbyCommand({ type: 'UPSERT_ROOM', room: safeMeta });
    }
    return;
  }
  try {
    client?.publish(publicRoomTopic(roomCode), JSON.stringify(safeMeta), { retain: true, qos: 0 });
  } catch {
    // ignore
  }
}

export function openRoomChannel(
  roomCode: string,
  onMessage: (msg: RoomSyncMessage, envelope?: InboundRoomMessage) => void,
  opts?: {
    isHost?: boolean;
    gameId?: string;
    onPeerStatus?: (status: 'connecting' | 'ready' | 'error') => void;
  }
): () => void {
  const hostMode =
    opts?.isHost ??
    (activeRoomSession?.roomCode === roomCode
      ? activeRoomSession.isHost
      : isLocalRoomHost(roomCode));

  const detach = (session: ActiveRoomSession) => {
    session.listeners.delete(onMessage);
    if (opts?.onPeerStatus) session.statusListeners.delete(opts.onPeerStatus);
    if (session.listeners.size === 0 && activeRoomSession === session) {
      session.disconnectTimer = setTimeout(() => {
        if (activeRoomSession === session && session.listeners.size === 0) closeRoomChannel(roomCode);
      }, 1000);
    }
  };

  // Reuse the subscription across /play -> /game/:id navigation.
  if (
    activeRoomSession &&
    activeRoomSession.roomCode === roomCode &&
    activeRoomSession.isHost === hostMode
  ) {
    clearTimeout(activeRoomSession.disconnectTimer);
    activeRoomSession.listeners.add(onMessage);
    if (opts?.onPeerStatus) {
      activeRoomSession.statusListeners.add(opts.onPeerStatus);
      opts.onPeerStatus(activeRoomSession.status);
    }
    const existingSession = activeRoomSession;
    return () => detach(existingSession);
  }

  // Close any previous room session before opening a new room
  closeRoomChannel();

  const listeners = new Set<(msg: RoomSyncMessage, envelope?: InboundRoomMessage) => void>([onMessage]);
  const statusListeners = new Set<(status: 'connecting' | 'ready' | 'error') => void>(
    opts?.onPeerStatus ? [opts.onPeerStatus] : []
  );

  let trustedHostId = loadRoomMeta(roomCode)?.hostClientId;
  const emitMessage = (msg: RoomSyncMessage, envelope: InboundRoomMessage) => {
    const sender = envelope.transportSender;
    if (msg.type === 'ROOM_META') {
      if (msg.meta.code !== roomCode || msg.meta.hostClientId !== sender) return;
      if (!hostMode && !trustedHostId) trustedHostId = sender;
    }
    if (msg.type === 'ROOM_CLOSED' && msg.roomCode !== roomCode) return;
    if (!hostMode && !trustedHostId && msg.type === 'STATE_SYNC' &&
      msg.gameState.id === opts?.gameId && msg.gameState.hostClientId === sender) {
      trustedHostId = sender;
    }
    if (
      ['ROOM_META', 'LOBBY_ROSTER', 'ROOM_CONFIG', 'JOIN_REJECTED', 'ROOM_CLOSED', 'START_GAME', 'STATE_SYNC', 'ACTION_ACK'].includes(msg.type) &&
      (hostMode || sender !== trustedHostId)
    ) return;
    if (msg.type === 'ACTION_ACK') {
      if (msg.targetClientId !== TAB_CLIENT_ID) return;
      pendingActionAcks.get(msg.requestId)?.(msg);
    }
    listeners.forEach((fn) => fn(msg, envelope));
  };
  const setStatus = (status: 'connecting' | 'ready' | 'error') => {
    if (activeRoomSession && activeRoomSession.roomCode === roomCode) {
      activeRoomSession.status = status;
    }
    statusListeners.forEach((fn) => fn(status));
  };

  const session: ActiveRoomSession = {
    roomCode,
    isHost: hostMode,
    client: null,
    listeners,
    statusListeners,
    status: 'connecting',
    advertise: !loadActiveRoomMatch(roomCode),
    seenEnvelopeIds: new Set(),
  };
  activeRoomSession = session;

  const connectRealtime = () => {
    if (typeof window === 'undefined' || activeRoomSession !== session) return;
    const wsClient = createRoomWebSocket(roomCode, {
      onStatus: setStatus,
      onOpen: () => {
        if (activeRoomSession !== session) return;
        if (hostMode) {
          const meta = loadRoomMeta(roomCode);
          if (meta) {
            broadcastRoomMessage(roomCode, {
              type: 'ROOM_META',
              meta: { ...meta, password: meta.visibility === 'private' ? '***' : undefined },
            });
          }
          const config = loadRoomConfig(roomCode);
          if (config) broadcastRoomMessage(roomCode, { type: 'ROOM_CONFIG', config });
          const roster = loadRoomRoster(roomCode);
          if (roster.length) broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: roster });
          if (session.advertise) publishPublicDirectoryHeartbeat(session);
        } else {
          broadcastRoomMessage(roomCode, { type: 'SYNC_REQUEST', senderId: TAB_CLIENT_ID });
        }
      },
      onMessage: (raw) => {
        if (activeRoomSession !== session) return;
        const inbound = parseAndValidateRoomEnvelope(raw);
        if (!inbound) return;
        if (inbound.transportSender === TAB_CLIENT_ID) return;
        if (!rememberEnvelope(session.seenEnvelopeIds, inbound.envelopeId)) return;
        emitMessage(inbound.payload, inbound);
      },
    });
    session.wsClient = wsClient;
    if (!wsClient) {
      connectBroker();
    }
  };

  const connectBroker = () => {
    if (typeof window === 'undefined' || activeRoomSession !== session) return;
    try {
      setStatus('connecting');
      const client = mqtt.connect(MQTT_BROKER, {
        clientId: `gs-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`,
        clean: true,
        connectTimeout: 4500,
        reconnectPeriod: 1200,
        keepalive: 20,
        resubscribe: false,
        queueQoSZero: false,
      });
      session.client = client;

      client.on('connect', () => {
        if (activeRoomSession !== session) {
          client.end(true);
          return;
        }
        client.subscribe([eventsTopic(roomCode), snapshotTopic(roomCode)], { qos: 1 }, (error, granted) => {
          if (activeRoomSession !== session || !client.connected) return;
          if (error || granted?.length !== 2 || granted.some(({ qos }) => qos !== 1)) {
            relayDebug('room subscription failed');
            setStatus('error');
            client.reconnect();
            return;
          }
          setStatus('ready');
          if (hostMode) {
            publishRetainedSnapshot(session);
            if (session.advertise) publishPublicDirectoryHeartbeat(session);
            clearInterval(session.directoryTimer);
            session.directoryTimer = setInterval(() => {
              if (session.advertise) publishPublicDirectoryHeartbeat(session);
            }, 10_000);
          }
        });
      });

      client.on('message', (topic, rawPayload) => {
        if (activeRoomSession !== session) return;
        if (!rawPayload.length || rawPayload.length > MAX_ROOM_PAYLOAD_BYTES) return;
        const text = rawPayload.toString();
        try {
          if (topic === snapshotTopic(roomCode)) {
            if (hostMode) return; // host owns local canonical meta/roster/config
            const snap = JSON.parse(text) as RoomSnapshot | null;
            const meta = snap?.meta;
            if (!meta || isRoomExpired(meta)) return;
            // Retained data is useful for room details, not for admitting a player.
            const inbound = parseAndValidateRoomEnvelope({
              id: 'snapshot-meta', sender: meta.hostClientId, payload: { type: 'ROOM_META', meta },
            });
            if (inbound) emitMessage(inbound.payload, inbound);
            return;
          }

          if (topic !== eventsTopic(roomCode)) return;
          const inbound = parseAndValidateRoomEnvelope(text);
          if (!inbound) {
            relayDebug('invalid room message');
            return;
          }
          if (inbound.transportSender === TAB_CLIENT_ID) return;
          if (!rememberEnvelope(session.seenEnvelopeIds, inbound.envelopeId)) {
            relayDebug('duplicate room message', inbound.payload.type);
            return;
          }
          emitMessage(inbound.payload, inbound);
        } catch {
          relayDebug('room message could not be processed');
        }
      });

      client.on('error', () => {
        if (activeRoomSession === session && !client.connected) {
          setStatus('error');
        }
      });

      client.on('close', () => {
        if (activeRoomSession === session) setStatus('connecting');
      });
    } catch {
      setStatus('error');
    }
  };

  if (typeof window !== 'undefined' && typeof WebSocket !== 'undefined') {
    if (isRealtimeEnabled()) {
      connectRealtime();
    } else {
      connectBroker();
    }
  }

  return () => detach(session);
}

export function unpublishPublicRoom(roomCode: string): void {
  if (activeRoomSession?.roomCode === roomCode) {
    activeRoomSession.advertise = false;
    try {
      activeRoomSession.client?.publish(publicRoomTopic(roomCode), '', { retain: true, qos: 1 });
    } catch {
      // ignore
    }
    sendLobbyCommand({ type: 'REMOVE_ROOM', code: roomCode });
  }
}

export function deleteRoom(roomCode: string): void {
  const clean = cleanTopicCode(roomCode);
  markRoomDeleted(roomCode, true);
  markRoomHost(roomCode, false);
  destroyActiveRoomMatch(roomCode);
  publicDirectoryByCode.delete(clean);
  if (activeRoomSession?.roomCode === roomCode) activeRoomSession.advertise = false;
  sendLobbyCommand({ type: 'REMOVE_ROOM', code: roomCode });

  // Wipe retained snapshot & public directory entry on broker via whichever MQTT client is connected
  const clientsToTry = [
    activeRoomSession?.roomCode === roomCode ? activeRoomSession.client : null,
    publicDirectoryClient,
  ].filter((c): c is MqttClient => Boolean(c && c.connected));

  for (const client of clientsToTry) {
    try {
      client.publish(snapshotTopic(roomCode), '', { retain: true, qos: 1 });
      client.publish(publicRoomTopic(roomCode), '', { retain: true, qos: 1 });
    } catch {
      // ignore
    }
  }

  broadcastRoomMessage(roomCode, { type: 'ROOM_CLOSED', roomCode, senderClientId: TAB_CLIENT_ID });
  try {
    localStorage.removeItem(`greedstreet_room_meta_${roomCode}`);
    localStorage.removeItem(`greedstreet_room_${roomCode}`);
    localStorage.removeItem(`greedstreet_room_cfg_${roomCode}`);
    const nextDir = listRooms().filter((r) => r.code !== roomCode);
    localStorage.setItem('greedstreet_rooms_dir', JSON.stringify(nextDir));
  } catch {
    // ignore storage errors
  }
  notifyPublicDirectoryListeners();
  setTimeout(() => closeRoomChannel(roomCode), 180);
}

function wireAvatar<T extends { avatarUrl?: string | null }>(value: T): T {
  if (value.avatarUrl == null) return value;
  return { ...value, avatarUrl: parseAvatarUrl(value.avatarUrl) ?? undefined };
}

export function broadcastRoomMessage(roomCode: string, msg: RoomSyncMessage): boolean {
  const session = activeRoomSession;
  const connected = Boolean(session?.wsClient?.isOpen() || session?.client?.connected);
  if (!session || session.roomCode !== roomCode || session.status !== 'ready' || !connected) {
    relayDebug('publish skipped: relay not ready', msg.type);
    return false;
  }

  let wireMsg: RoomSyncMessage = msg;
  if (msg.type === 'STATE_SYNC' || msg.type === 'START_GAME') {
    wireMsg = { ...msg, gameState: stripLocalAvatarsForSync(msg.gameState) };
  } else if (msg.type === 'ACTION_ACK' && msg.gameState) {
    wireMsg = { ...msg, gameState: stripLocalAvatarsForSync(msg.gameState) };
  } else if (msg.type === 'JOIN_REQUEST') {
    wireMsg = { ...msg, member: wireAvatar(msg.member) };
  } else if (msg.type === 'MEMBER_UPDATE') {
    const patch = parseLocalAvatar(msg.patch.avatarUrl)
      ? { ...msg.patch, avatarUrl: null, avatarCleared: true }
      : wireAvatar(msg.patch);
    wireMsg = { ...msg, patch };
  } else if (msg.type === 'LOBBY_ROSTER') {
    wireMsg = { ...msg, members: msg.members.map(wireAvatar) };
  } else if (msg.type === 'PROFILE_UPDATE') {
    wireMsg = wireAvatar(msg);
  } else if (msg.type === 'AVATAR_SYNC' && msg.avatarUrl !== null && !parseAvatarUrl(msg.avatarUrl)) {
    if (!parseLocalAvatar(msg.avatarUrl)) {
      relayDebug('publish skipped: invalid avatar image', msg.type);
      return false;
    }
    // Replacing a shared URL with a device image removes the old URL for peers.
    wireMsg = { ...msg, avatarUrl: null, avatarCleared: true };
  }
  const env = { id: nextEnvelopeId(), sender: TAB_CLIENT_ID, payload: wireMsg };
  const payload = JSON.stringify(env);

  try {
    if (session.wsClient?.isOpen()) {
      return session.wsClient.send(payload);
    }
    const qos = msg.type === 'EMOTE' ? 0 : 1;
    session.client!.publish(eventsTopic(roomCode), payload, { qos }, (error) => {
      if (error) relayDebug('room publish failed', msg.type);
    });
    if (session.isHost && (msg.type === 'LOBBY_ROSTER' || msg.type === 'ROOM_META' || msg.type === 'ROOM_CONFIG')) {
      scheduleRetainedSnapshot(session);
    }
    return true;
  } catch {
    relayDebug('room publish failed', msg.type);
    return false;
  }
}

// ============================================================================
// Admin-less Worldwide Online Matchmaking Queue
// ============================================================================
export interface OnlineQueueMember {
  id: string;
  name: string;
  color: string;
  avatarUrl?: string;
  isReady: boolean;
  readyAt?: number;
  joinedAt: number;
  updatedAt: number;
}

export interface OnlineQueueStartPayload {
  gameId: string;
  roomCode: string;
  gameState: GameState;
  playerIds: string[];
}

const ONLINE_QUEUE_TTL_MS = 45 * 1000;
const ONLINE_QUEUE_TOPIC_PREFIX = 'greedstreet/v1/online-queue-v2';
const ONLINE_QUEUE_START_TOPIC = 'greedstreet/v1/online-queue-start-v2';
export const ONLINE_MATCH_START_TIMEOUT_MS = 12_000;

type OnlineQueueStartMessage =
  | { type: 'prepare'; payload: OnlineQueueStartPayload; expiresAt: number }
  | { type: 'ack'; gameId: string; memberId: string }
  | { type: 'commit'; gameId: string; hostId: string };

export function joinOnlineQueue(
  initialMember: Omit<OnlineQueueMember, 'updatedAt'>,
  callbacks: {
    onQueueChange: (members: OnlineQueueMember[]) => void;
    onMatchStart: (payload: OnlineQueueStartPayload) => void;
    onStatus?: (status: 'connecting' | 'ready' | 'error') => void;
  }
): {
  updateMember: (patch: Partial<Pick<OnlineQueueMember, 'name' | 'color' | 'avatarUrl' | 'isReady' | 'readyAt'>>) => void;
  startMatch: (payload: OnlineQueueStartPayload) => Promise<boolean>;
  leave: () => void;
} {
  let currentMember: OnlineQueueMember = { ...initialMember, updatedAt: Date.now() };
  const membersMap = new Map<string, OnlineQueueMember>();
  membersMap.set(currentMember.id, currentMember);

  const emitQueue = () => {
    const now = Date.now();
    const active: OnlineQueueMember[] = [];
    for (const [id, m] of membersMap.entries()) {
      if (now - (m.updatedAt ?? m.joinedAt) > ONLINE_QUEUE_TTL_MS) {
        membersMap.delete(id);
      } else {
        active.push(m);
      }
    }
    active.sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
    callbacks.onQueueChange(active);
  };

  emitQueue();

  let client: MqttClient | null = null;
  let queueWs: RoomWebSocketClient | null = null;
  let subscribed = false;
  let closed = false;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let prepared: Extract<OnlineQueueStartMessage, { type: 'prepare' }> | null = null;
  let confirmMember: ((message: Extract<OnlineQueueStartMessage, { type: 'ack' }>) => void) | null = null;
  let cancelStart: (() => void) | null = null;

  const handleQueueStartMessage = (message: OnlineQueueStartMessage) => {
    if (message?.type === 'ack') {
      confirmMember?.(message);
    } else if (message?.type === 'prepare') {
      const { payload, expiresAt } = message;
      const now = Date.now();
      if (!currentMember.isReady || !payload || typeof payload.gameId !== 'string' ||
        payload.gameId !== payload.gameState?.id || !/^QM-[A-Z0-9]{4}$/.test(payload.roomCode) ||
        !Number.isFinite(expiresAt) || expiresAt <= now || expiresAt > now + ONLINE_MATCH_START_TIMEOUT_MS + 5_000 ||
        !Array.isArray(payload.gameState.players) || !Array.isArray(payload.playerIds) ||
        payload.playerIds.length < 2 || payload.playerIds.length > 6 ||
        !payload.playerIds.includes(currentMember.id)) return;
      const host = [...payload.playerIds].sort((a, b) => a.localeCompare(b))[0];
      if (host === currentMember.id || host !== payload.gameState.hostClientId ||
        !membersMap.get(host)?.isReady ||
        !payload.gameState.players.some((player) => player.clientId === currentMember.id)) return;
      if (prepared && prepared.expiresAt > now && prepared.payload.gameId !== payload.gameId) return;
      prepared = message;
      publishStart({ type: 'ack', gameId: payload.gameId, memberId: currentMember.id });
    } else if (message?.type === 'commit' && currentMember.isReady && prepared &&
      prepared.expiresAt >= Date.now() && prepared.payload.gameId === message.gameId &&
      prepared.payload.gameState.hostClientId === message.hostId) {
      const { payload } = prepared;
      prepared = null;
      callbacks.onMatchStart({ ...payload, gameState: stripLocalAvatarsForSync(payload.gameState) });
    }
  };

  const publishStart = (message: OnlineQueueStartMessage, sent?: () => void) => {
    if (closed) return;
    if (queueWs?.isOpen()) {
      const ok = queueWs.send(JSON.stringify({ type: 'QUEUE_START', message }));
      if (ok) sent?.();
      return;
    }
    if (!client?.connected || !subscribed) return;
    client.publish(ONLINE_QUEUE_START_TOPIC, JSON.stringify(message), { qos: 1 }, (error) => {
      if (error) relayDebug('queue match publication failed', message.type);
      else sent?.();
    });
  };

  const publishCurrent = () => {
    currentMember = { ...currentMember, updatedAt: Date.now() };
    membersMap.set(currentMember.id, currentMember);
    if (closed) return;
    if (queueWs?.isOpen()) {
      queueWs.send(JSON.stringify({ type: 'QUEUE_UPSERT', member: wireAvatar(currentMember) }));
      return;
    }
    if (client?.connected && subscribed) {
      try {
        client.publish(
          `${ONLINE_QUEUE_TOPIC_PREFIX}/${currentMember.id}`,
          JSON.stringify(wireAvatar(currentMember)),
          { retain: true, qos: 1 }
        );
      } catch {
        // ignore
      }
    }
  };

  if (typeof window !== 'undefined' && typeof WebSocket !== 'undefined' && isRealtimeEnabled()) {
    callbacks.onStatus?.('connecting');
    queueWs = createLobbyWebSocket({
      onStatus: (status) => {
        if (!closed) callbacks.onStatus?.(status);
      },
      onOpen: () => {
        if (closed) return;
        subscribed = true;
        publishCurrent();
      },
      onMessage: (raw) => {
        if (closed) return;
        try {
          const data = JSON.parse(raw) as {
            type?: string;
            members?: OnlineQueueMember[];
            message?: OnlineQueueStartMessage;
          };
          if (data?.type === 'QUEUE_STATE' && Array.isArray(data.members)) {
            membersMap.clear();
            for (const m of data.members) {
              if (!m?.id || typeof m.name !== 'string' || typeof m.color !== 'string') continue;
              if (Date.now() - (m.updatedAt ?? m.joinedAt) > ONLINE_QUEUE_TTL_MS) continue;
              membersMap.set(m.id, wireAvatar(m));
            }
            membersMap.set(currentMember.id, currentMember);
            emitQueue();
          } else if (data?.type === 'QUEUE_START' && data.message) {
            handleQueueStartMessage(data.message);
          }
        } catch {
          relayDebug('invalid realtime queue message');
        }
      },
    });
    heartbeatTimer = setInterval(() => {
      if (closed) return;
      publishCurrent();
      emitQueue();
    }, 15000);
  } else if (typeof window !== 'undefined' && typeof WebSocket !== 'undefined') {
    callbacks.onStatus?.('connecting');
    client = mqtt.connect(MQTT_BROKER, {
      clientId: `gs-q-${TAB_CLIENT_ID.slice(0, 8)}-${Math.random().toString(36).slice(2, 6)}`,
      clean: true,
      connectTimeout: 4500,
      reconnectPeriod: 1200,
      keepalive: 15,
      resubscribe: false,
      will: {
        topic: `${ONLINE_QUEUE_TOPIC_PREFIX}/${currentMember.id}`,
        payload: '',
        qos: 1,
        retain: true,
      },
    });

    client.on('connect', () => {
      if (closed || !client) return;
      client.subscribe([`${ONLINE_QUEUE_TOPIC_PREFIX}/+`, ONLINE_QUEUE_START_TOPIC], { qos: 1 }, (error, granted) => {
        if (closed || !client?.connected) return;
        if (error || granted?.length !== 2 || granted.some(({ qos }) => qos !== 1)) {
          callbacks.onStatus?.('error');
          relayDebug('queue subscription failed');
          return;
        }
        subscribed = true;
        publishCurrent();
        callbacks.onStatus?.('ready');
      });
    });

    heartbeatTimer = setInterval(() => {
      if (closed) return;
      publishCurrent();
      emitQueue();
    }, 15000);

    client.on('error', () => {
      if (!closed) callbacks.onStatus?.('error');
    });
    client.on('close', () => {
      subscribed = false;
      if (!closed) callbacks.onStatus?.('connecting');
    });

    client.on('message', (topic, rawPayload) => {
      if (closed) return;
      if (rawPayload.length > MAX_ROOM_PAYLOAD_BYTES) return;
      const text = rawPayload.toString().trim();
      if (topic === ONLINE_QUEUE_START_TOPIC) {
        try {
          const message = JSON.parse(text) as OnlineQueueStartMessage;
          if (message?.type === 'ack') {
            confirmMember?.(message);
          } else if (message?.type === 'prepare') {
            const { payload, expiresAt } = message;
            const now = Date.now();
            if (!currentMember.isReady || !payload || typeof payload.gameId !== 'string' ||
              payload.gameId !== payload.gameState?.id || !/^QM-[A-Z0-9]{4}$/.test(payload.roomCode) ||
              !Number.isFinite(expiresAt) || expiresAt <= now || expiresAt > now + ONLINE_MATCH_START_TIMEOUT_MS + 5_000 ||
              !Array.isArray(payload.gameState.players) || !Array.isArray(payload.playerIds) ||
              payload.playerIds.length < 2 || payload.playerIds.length > 6 ||
              !payload.playerIds.includes(currentMember.id)) return;
            const host = [...payload.playerIds].sort((a, b) => a.localeCompare(b))[0];
            if (host === currentMember.id || host !== payload.gameState.hostClientId ||
              !membersMap.get(host)?.isReady ||
              !payload.gameState.players.some((player) => player.clientId === currentMember.id)) return;
            if (prepared && prepared.expiresAt > now && prepared.payload.gameId !== payload.gameId) return;
            prepared = message;
            publishStart({ type: 'ack', gameId: payload.gameId, memberId: currentMember.id });
          } else if (message?.type === 'commit' && currentMember.isReady && prepared &&
            prepared.expiresAt >= Date.now() && prepared.payload.gameId === message.gameId &&
            prepared.payload.gameState.hostClientId === message.hostId) {
            const { payload } = prepared;
            prepared = null;
            callbacks.onMatchStart({ ...payload, gameState: stripLocalAvatarsForSync(payload.gameState) });
          }
        } catch {
          relayDebug('invalid queue match message');
        }
        return;
      }
      if (topic.startsWith(`${ONLINE_QUEUE_TOPIC_PREFIX}/`)) {
        const id = topic.slice(ONLINE_QUEUE_TOPIC_PREFIX.length + 1);
        if (!text) {
          membersMap.delete(id);
          emitQueue();
          return;
        }
        try {
          const m = JSON.parse(text) as OnlineQueueMember;
          if (m?.id !== id || typeof m.name !== 'string' || typeof m.color !== 'string' ||
            typeof m.isReady !== 'boolean' || !Number.isFinite(m.joinedAt) || !Number.isFinite(m.updatedAt) ||
            (m.readyAt !== undefined && !Number.isFinite(m.readyAt))) return;
          if (m.updatedAt < (membersMap.get(id)?.updatedAt ?? 0)) return;
          if (Date.now() - (m.updatedAt ?? m.joinedAt) > ONLINE_QUEUE_TTL_MS) {
            membersMap.delete(m.id);
          } else {
            membersMap.set(m.id, wireAvatar(m));
          }
          emitQueue();
        } catch {
          // ignore
        }
      }
    });
  } else {
    callbacks.onStatus?.('error');
  }

  const leave = () => {
    if (closed) return;
    closed = true;
    cancelStart?.();
    prepared = null;
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', leave);
      window.removeEventListener('pagehide', leave);
    }
    if (queueWs) {
      try {
        if (queueWs.isOpen()) {
          queueWs.send(JSON.stringify({ type: 'QUEUE_LEAVE', memberId: currentMember.id }));
        }
        queueWs.close();
      } catch {
        // ignore
      }
      queueWs = null;
    }
    if (client) {
      try {
        if (client.connected) {
          client.publish(`${ONLINE_QUEUE_TOPIC_PREFIX}/${currentMember.id}`, '', {
            retain: true,
            qos: 1,
          });
        }
        client.end(!client.connected);
      } catch {
        // ignore
      }
      client = null;
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', leave);
    window.addEventListener('pagehide', leave);
  }

  return {
    updateMember: (patch) => {
      if (patch.isReady === false) {
        prepared = null;
        cancelStart?.();
      }
      currentMember = { ...currentMember, ...patch, updatedAt: Date.now() };
      publishCurrent();
      emitQueue();
    },
    startMatch: (payload) => {
      if (closed || !currentMember.isReady || cancelStart) return Promise.resolve(false);
      const guests = payload.playerIds.filter((id) => id !== currentMember.id);
      const readiness = new Map(guests.map((id) => [id, membersMap.get(id)?.readyAt]));
      const guestsAreReady = () => guests.every((id) => {
        const member = membersMap.get(id);
        return member?.isReady && member.readyAt === readiness.get(id) &&
          Date.now() - member.updatedAt <= ONLINE_QUEUE_TTL_MS;
      });
      if (!guests.length || !guestsAreReady()) return Promise.resolve(false);
      return new Promise<boolean>((resolve) => {
        const awaiting = new Set(guests);
        const offer: OnlineQueueStartMessage = {
          type: 'prepare',
          payload: { ...payload, gameState: stripLocalAvatarsForSync(payload.gameState) },
          expiresAt: Date.now() + ONLINE_MATCH_START_TIMEOUT_MS,
        };
        let finished = false;
        let committing = false;
        const send = () => {
          if (!committing && !guestsAreReady()) {
            finish(false);
            return;
          }
          if (awaiting.size) publishStart(offer);
          else if (queueWs?.isOpen() || (client?.connected && subscribed)) {
            committing = true;
            publishStart({ type: 'commit', gameId: payload.gameId, hostId: currentMember.id }, () => finish(true));
          }
        };
        const retry = setInterval(send, 750);
        const timeout = setTimeout(() => finish(false), ONLINE_MATCH_START_TIMEOUT_MS);
        function finish(started: boolean) {
          if (finished) return;
          finished = true;
          clearInterval(retry);
          clearTimeout(timeout);
          confirmMember = null;
          cancelStart = null;
          resolve(started);
        }
        cancelStart = () => finish(false);
        confirmMember = (ack) => {
          if (ack.gameId !== payload.gameId || !awaiting.delete(ack.memberId)) return;
          if (!awaiting.size) send();
        };
        send();
      });
    },
    leave,
  };
}
