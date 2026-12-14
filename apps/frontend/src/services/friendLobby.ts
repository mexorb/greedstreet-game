import mqtt, { type MqttClient } from 'mqtt';
import type { GameState, Move, MoveActionResult, SpectatorMember } from '@monopoly/shared';
import { stripLargeAvatarsForSync } from './avatar';

export interface FriendLobbyMember {
  id: string;
  name: string;
  color: string;
  avatarUrl?: string;
  avatarVersion?: number;
  isHost: boolean;
  isReady?: boolean;
  readyAt?: number;
  joinedAt: number;
}

export interface RoomAIBotConfig {
  id?: string;
  name: string;
  color: string;
  aiDifficulty?: string;
}

export interface RoomLobbyConfig {
  aiBots: RoomAIBotConfig[];
  boardEdition?: string;
  startingMoney?: number;
  auctionOnDecline?: boolean;
  freeParkingJackpot?: boolean;
  freeParkingCollectsTaxes?: boolean;
  freeParkingJackpotAmount?: number;
  incomeTaxMode?: 'flat' | 'classic10Percent';
  bailAmount?: number;
}

export const ROOM_INACTIVITY_TTL_MS = 30 * 60 * 1000;

export interface RoomMeta {
  code: string;
  name: string;
  visibility: 'public' | 'private';
  password?: string;
  hostName: string;
  hostClientId?: string;
  playerCount?: number;
  createdAt: number;
  lastActivityAt?: number;
}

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
  return (meta.password ?? '') === inputPassword;
}

export type RoomSyncMessage =
  | { type: 'ROOM_META'; meta: RoomMeta }
  | { type: 'LOBBY_ROSTER'; members: FriendLobbyMember[] }
  | { type: 'ROOM_CONFIG'; config: RoomLobbyConfig }
  | { type: 'JOIN_REQUEST'; member: FriendLobbyMember; password?: string }
  | { type: 'JOIN_REJECTED'; targetId: string; reason: string }
  | { type: 'READY_TOGGLE'; memberId: string; isReady: boolean; readyAt?: number }
  | {
      type: 'MEMBER_UPDATE';
      memberId: string;
      patch: Partial<Pick<FriendLobbyMember, 'name' | 'color' | 'avatarUrl'>>;
    }
  | { type: 'EMOTE'; senderId: string; playerId: string; playerName: string; emoji: string; ts: number }
  | {
      type: 'CHAT';
      senderId: string;
      playerId: string;
      playerName: string;
      color: string;
      text: string;
      ts: number;
    }
  | { type: 'SYNC_REQUEST'; senderId: string }
  | { type: 'START_GAME'; gameId: string; gameState: GameState; senderClientId?: string }
  | { type: 'STATE_SYNC'; gameState: GameState; senderTabId: string }
  | {
      type: 'ACTION_REQUEST';
      requestId: string;
      senderClientId: string;
      expectedStateVersion?: number;
      move: Move;
    }
  | {
      type: 'ACTION_ACK';
      requestId: string;
      targetClientId: string;
      result: MoveActionResult;
      gameState?: GameState;
    }
  | {
      type: 'PROFILE_UPDATE';
      senderClientId: string;
      playerId: string;
      name?: string;
      avatarVersion?: number;
      avatarUrl?: string;
    }
  | {
      type: 'AVATAR_SYNC';
      senderClientId: string;
      playerId: string;
      avatarVersion: number;
      avatarUrl: string;
    }
  | {
      type: 'AVATAR_REQUEST';
      requesterClientId: string;
      playerId: string;
      avatarVersion?: number;
    }
  | { type: 'SPECTATOR_JOIN'; spectator: SpectatorMember }
  | { type: 'SPECTATOR_LEAVE'; spectatorId: string; clientId: string }
  | { type: 'PEER_HEARTBEAT'; senderClientId: string; playerId?: string; isSpectator?: boolean; isHost?: boolean; ts: number }
  | { type: 'ROOM_CLOSED'; roomCode: string };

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

const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

const seenEnvelopeIds = new Set<string>();
const pendingOutgoing = new Map<string, RoomSyncMessage[]>();

interface RoomSnapshot {
  meta?: RoomMeta;
  members?: FriendLobbyMember[];
  config?: RoomLobbyConfig;
}

interface ActiveRoomSession {
  roomCode: string;
  isHost: boolean;
  client: MqttClient | null;
  channel: BroadcastChannel | null;
  listeners: Set<(msg: RoomSyncMessage) => void>;
  statusListeners: Set<(status: 'connecting' | 'ready' | 'error') => void>;
  status: 'connecting' | 'ready' | 'error';
  failoverTimer?: ReturnType<typeof setTimeout>;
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

function rememberEnvelope(id: string): boolean {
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

function notifyPublicDirectoryListeners(): void {
  const sorted = Array.from(publicDirectoryByCode.values())
    .filter((r) => !isRoomExpired(r) && !isRoomDeleted(r.code))
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  publicDirectoryListeners.forEach((fn) => fn(sorted));
}

export function subscribePublicRooms(onRoomsChange: (rooms: RoomMeta[]) => void): () => void {
  publicDirectoryListeners.add(onRoomsChange);
  for (const local of listRooms().filter((r) => r.visibility === 'public')) {
    publicDirectoryByCode.set(local.code, local);
  }
  notifyPublicDirectoryListeners();

  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
    return () => {
      publicDirectoryListeners.delete(onRoomsChange);
    };
  }

  if (!publicDirectoryClient) {
    const client = mqtt.connect(MQTT_BROKERS[0], {
      clientId: `gs-dir-${TAB_CLIENT_ID.slice(0, 8)}-${Math.random().toString(36).slice(2, 6)}`,
      clean: true,
      connectTimeout: 5000,
      reconnectPeriod: 4000,
    });
    publicDirectoryClient = client;

    client.on('connect', () => {
      client.subscribe('greedstreet/v1/public-rooms/+', { qos: 0 });
    });

    client.on('message', (topic, rawPayload) => {
      const code = topic.split('/').pop() || '';
      const text = rawPayload.toString().trim();
      if (!text) {
        publicDirectoryByCode.delete(code);
        notifyPublicDirectoryListeners();
        return;
      }
      try {
        const meta = JSON.parse(text) as RoomMeta;
        if (!meta?.code || meta.visibility !== 'public') return;
        if (isRoomExpired(meta) || isRoomDeleted(meta.code)) {
          publicDirectoryByCode.delete(meta.code);
          notifyPublicDirectoryListeners();
          return;
        }
        publicDirectoryByCode.set(meta.code, meta);
        notifyPublicDirectoryListeners();
      } catch {
        // ignore malformed directory entry
      }
    });
  }

  return () => {
    publicDirectoryListeners.delete(onRoomsChange);
    if (publicDirectoryListeners.size === 0 && publicDirectoryClient) {
      try {
        publicDirectoryClient.end(true);
      } catch {
        // ignore
      }
      publicDirectoryClient = null;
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

export function isRoomHost(roomCode: string): boolean {
  return isLocalRoomHost(roomCode);
}

export function hasActiveRoomTransport(roomCode?: string | null): boolean {
  if (!roomCode || !activeRoomSession || activeRoomSession.roomCode !== roomCode) {
    return false;
  }
  return Boolean(activeRoomSession.client?.connected || activeRoomSession.channel);
}

export function getRoomTransportStatus(
  roomCode?: string | null
): 'local' | 'connecting' | 'ready' | 'reconnecting' {
  if (!roomCode || !activeRoomSession || activeRoomSession.roomCode !== roomCode) {
    return 'local';
  }
  if (activeRoomSession.status === 'ready') return 'ready';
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

    broadcastRoomMessage(roomCode, {
      type: 'ACTION_REQUEST',
      requestId,
      senderClientId,
      expectedStateVersion,
      move,
    });
  });
}

export function closeRoomChannel(roomCode?: string): void {
  if (!activeRoomSession) return;
  if (roomCode && activeRoomSession.roomCode !== roomCode) return;
  const session = activeRoomSession;
  activeRoomSession = null;
  if (session.failoverTimer) clearTimeout(session.failoverTimer);
  session.channel?.close();
  pendingOutgoing.delete(session.roomCode);
  try {
    session.client?.end(true);
  } catch {
    // ignore
  }
}

function publishRetainedSnapshot(roomCode: string, client: MqttClient): void {
  const meta = loadRoomMeta(roomCode);
  const roster = loadRoomRoster(roomCode);
  const config = loadRoomConfig(roomCode) ?? undefined;
  if (!meta && roster.length === 0 && !config) return;
  const safeMeta: RoomMeta | undefined = meta
    ? {
        ...meta,
        password: meta.visibility === 'private' ? '***' : undefined,
        playerCount: roster.length || 1,
      }
    : undefined;
  const snap: RoomSnapshot = { meta: safeMeta, members: roster, config };
  try {
    client.publish(snapshotTopic(roomCode), JSON.stringify(snap), { retain: true, qos: 0 });
    if (safeMeta?.visibility === 'public') {
      client.publish(publicRoomTopic(roomCode), JSON.stringify(safeMeta), { retain: true, qos: 0 });
    }
  } catch {
    // ignore
  }
}

export function openRoomChannel(
  roomCode: string,
  onMessage: (msg: RoomSyncMessage) => void,
  opts?: { isHost?: boolean; onPeerStatus?: (status: 'connecting' | 'ready' | 'error') => void }
): () => void {
  const hostMode =
    opts?.isHost ??
    (activeRoomSession?.roomCode === roomCode
      ? activeRoomSession.isHost
      : isLocalRoomHost(roomCode));

  // Reuse existing persistent session across /play -> /game/:id navigation
  if (
    activeRoomSession &&
    activeRoomSession.roomCode === roomCode &&
    activeRoomSession.isHost === hostMode
  ) {
    activeRoomSession.listeners.add(onMessage);
    if (opts?.onPeerStatus) {
      activeRoomSession.statusListeners.add(opts.onPeerStatus);
      opts.onPeerStatus(activeRoomSession.status);
    }
    const existingSession = activeRoomSession;
    return () => {
      existingSession.listeners.delete(onMessage);
      if (opts?.onPeerStatus) {
        existingSession.statusListeners.delete(opts.onPeerStatus);
      }
    };
  }

  // Close any previous room session before opening a new room
  closeRoomChannel();

  const listeners = new Set<(msg: RoomSyncMessage) => void>([onMessage]);
  const statusListeners = new Set<(status: 'connecting' | 'ready' | 'error') => void>(
    opts?.onPeerStatus ? [opts.onPeerStatus] : []
  );

  const emitMessage = (msg: RoomSyncMessage) => {
    if (msg.type === 'ACTION_ACK' && msg.targetClientId === TAB_CLIENT_ID) {
      const resolver = pendingActionAcks.get(msg.requestId);
      if (resolver) {
        resolver(msg);
      }
    }
    listeners.forEach((fn) => fn(msg));
  };
  const setStatus = (status: 'connecting' | 'ready' | 'error') => {
    if (activeRoomSession && activeRoomSession.roomCode === roomCode) {
      activeRoomSession.status = status;
    }
    statusListeners.forEach((fn) => fn(status));
  };

  // 1. Same-browser BroadcastChannel (fast local tab sync)
  const channel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(`greedstreet-room-${roomCode}`)
      : null;
  if (channel) {
    channel.onmessage = (
      ev: MessageEvent<{ id?: string; sender?: string; payload?: RoomSyncMessage } | RoomSyncMessage>
    ) => {
      if (!ev.data) return;
      const wrapped = ev.data as { id?: string; sender?: string; payload?: RoomSyncMessage };
      if (wrapped.id && wrapped.payload) {
        if (!rememberEnvelope(wrapped.id)) return;
        emitMessage(wrapped.payload);
      } else {
        emitMessage(ev.data as RoomSyncMessage);
      }
    };
  }

  // 2. Cross-network HTTPS/WSS MQTT PubSub Relay (works across 4G/5G mobile CGNAT & Wi-Fi)
  const session: ActiveRoomSession = {
    roomCode,
    isHost: hostMode,
    client: null,
    channel,
    listeners,
    statusListeners,
    status: 'connecting',
  };
  activeRoomSession = session;

  const connectBroker = (brokerIdx: number) => {
    if (typeof window === 'undefined' || activeRoomSession !== session) return;
    const brokerUrl = MQTT_BROKERS[brokerIdx % MQTT_BROKERS.length];
    try {
      setStatus('connecting');
      const client = mqtt.connect(brokerUrl, {
        clientId: `gs-${cleanTopicCode(roomCode)}-${TAB_CLIENT_ID.slice(0, 8)}-${Math.random().toString(36).slice(2, 6)}`,
        clean: true,
        connectTimeout: 5500,
        reconnectPeriod: 2500,
        keepalive: 25,
      });
      session.client = client;

      // Failover to secondary public WSS broker quickly if primary doesn't connect in 3.5s
      session.failoverTimer = setTimeout(() => {
        if (activeRoomSession === session && !client.connected && brokerIdx < MQTT_BROKERS.length - 1) {
          try {
            client.end(true);
          } catch {
            // ignore
          }
          connectBroker(brokerIdx + 1);
        }
      }, 3500);

      client.on('connect', () => {
        if (activeRoomSession !== session) {
          client.end(true);
          return;
        }
        if (session.failoverTimer) clearTimeout(session.failoverTimer);
        client.subscribe([eventsTopic(roomCode), snapshotTopic(roomCode)], { qos: 0 }, () => {
          if (activeRoomSession !== session) return;
          setStatus('ready');

          // Flush queued outgoing messages sent before connect completed
          const queued = pendingOutgoing.get(roomCode);
          if (queued && queued.length > 0) {
            for (const qMsg of queued) {
              const env = { id: nextEnvelopeId(), sender: TAB_CLIENT_ID, payload: qMsg };
              rememberEnvelope(env.id);
              client.publish(eventsTopic(roomCode), JSON.stringify(env), { qos: 0 });
            }
            pendingOutgoing.delete(roomCode);
          }

          // Host publishes retained snapshot so any late-joining friend sees room immediately
          if (hostMode) {
            publishRetainedSnapshot(roomCode, client);
          }
        });
      });

      client.on('message', (topic, rawPayload) => {
        if (activeRoomSession !== session) return;
        const text = rawPayload.toString();
        if (!text) return;
        try {
          if (topic === snapshotTopic(roomCode)) {
            if (hostMode) return; // host owns local canonical meta/roster/config
            const snap = JSON.parse(text) as RoomSnapshot;
            if (snap.meta) emitMessage({ type: 'ROOM_META', meta: snap.meta });
            if (snap.members && snap.members.length > 0) {
              emitMessage({ type: 'LOBBY_ROSTER', members: snap.members });
            }
            if (snap.config) {
              emitMessage({ type: 'ROOM_CONFIG', config: snap.config });
            }
            return;
          }

          const env = JSON.parse(text) as {
            id?: string;
            sender?: string;
            payload?: RoomSyncMessage;
          };
          if (!env?.payload) return;
          if (env.sender === TAB_CLIENT_ID) return;
          if (env.id && !rememberEnvelope(env.id)) return;
          emitMessage(env.payload);
        } catch {
          // ignore malformed messages
        }
      });

      client.on('error', () => {
        if (activeRoomSession === session && !client.connected) {
          setStatus('error');
        }
      });

      client.on('offline', () => {
        if (activeRoomSession === session) setStatus('connecting');
      });
    } catch {
      setStatus('error');
    }
  };

  if (typeof window !== 'undefined' && typeof WebSocket !== 'undefined') {
    connectBroker(0);
  }

  return () => {
    listeners.delete(onMessage);
    if (opts?.onPeerStatus) {
      statusListeners.delete(opts.onPeerStatus);
    }
  };
}

export function unpublishPublicRoom(roomCode: string): void {
  if (activeRoomSession?.roomCode === roomCode && activeRoomSession.client?.connected) {
    try {
      activeRoomSession.client.publish(publicRoomTopic(roomCode), '', { retain: true, qos: 0 });
    } catch {
      // ignore
    }
  }
}

export function deleteRoom(roomCode: string): void {
  const clean = cleanTopicCode(roomCode);
  markRoomDeleted(roomCode, true);
  markRoomHost(roomCode, false);
  publicDirectoryByCode.delete(roomCode);
  publicDirectoryByCode.delete(clean);

  // Wipe retained snapshot & public directory entry on broker via whichever MQTT client is connected
  const clientsToTry = [
    activeRoomSession?.roomCode === roomCode ? activeRoomSession.client : null,
    publicDirectoryClient,
  ].filter((c): c is MqttClient => Boolean(c && c.connected));

  for (const client of clientsToTry) {
    try {
      client.publish(snapshotTopic(roomCode), '', { retain: true, qos: 0 });
      client.publish(publicRoomTopic(roomCode), '', { retain: true, qos: 0 });
    } catch {
      // ignore
    }
  }

  broadcastRoomMessage(roomCode, { type: 'ROOM_CLOSED', roomCode });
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

export function broadcastRoomMessage(roomCode: string, msg: RoomSyncMessage): void {
  let wireMsg: RoomSyncMessage = msg;
  if (msg.type === 'STATE_SYNC') {
    wireMsg = { ...msg, gameState: stripLargeAvatarsForSync(msg.gameState) };
  } else if (msg.type === 'START_GAME') {
    wireMsg = { ...msg, gameState: stripLargeAvatarsForSync(msg.gameState) };
  } else if (msg.type === 'ACTION_ACK' && msg.gameState) {
    wireMsg = { ...msg, gameState: stripLargeAvatarsForSync(msg.gameState) };
  }
  const env = { id: nextEnvelopeId(), sender: TAB_CLIENT_ID, payload: wireMsg };
  rememberEnvelope(env.id);

  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(`greedstreet-room-${roomCode}`);
    channel.postMessage(env);
    channel.close();
  }

  const session = activeRoomSession;
  if (session && session.roomCode === roomCode && session.client?.connected) {
    try {
      session.client.publish(eventsTopic(roomCode), JSON.stringify(env), { qos: 0 });
      if (session.isHost && (msg.type === 'LOBBY_ROSTER' || msg.type === 'ROOM_META' || msg.type === 'ROOM_CONFIG')) {
        publishRetainedSnapshot(roomCode, session.client);
      }
      return;
    } catch {
      // fall through to queue
    }
  }

  const q = pendingOutgoing.get(roomCode) ?? [];
  q.push(msg);
  pendingOutgoing.set(roomCode, q.slice(-12));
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
const ONLINE_QUEUE_TOPIC_PREFIX = 'greedstreet/v1/online-queue';
const ONLINE_QUEUE_START_TOPIC = 'greedstreet/v1/online-queue-start';

export function joinOnlineQueue(
  initialMember: Omit<OnlineQueueMember, 'updatedAt'>,
  callbacks: {
    onQueueChange: (members: OnlineQueueMember[]) => void;
    onMatchStart: (payload: OnlineQueueStartPayload) => void;
    onStatus?: (status: 'connecting' | 'ready' | 'error') => void;
  }
): {
  updateMember: (patch: Partial<Pick<OnlineQueueMember, 'name' | 'color' | 'avatarUrl' | 'isReady' | 'readyAt'>>) => void;
  broadcastStart: (payload: OnlineQueueStartPayload) => void;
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

  const bc =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel('greedstreet-online-queue')
      : null;

  if (bc) {
    bc.onmessage = (ev: MessageEvent<{ type: string; member?: OnlineQueueMember; id?: string; payload?: OnlineQueueStartPayload }>) => {
      if (!ev.data) return;
      if (ev.data.type === 'UPSERT' && ev.data.member) {
        membersMap.set(ev.data.member.id, ev.data.member);
        emitQueue();
      } else if (ev.data.type === 'REMOVE' && ev.data.id) {
        membersMap.delete(ev.data.id);
        emitQueue();
      } else if (ev.data.type === 'START' && ev.data.payload) {
        callbacks.onMatchStart(ev.data.payload);
      }
    };
    bc.postMessage({ type: 'UPSERT', member: currentMember });
  }

  let client: MqttClient | null = null;
  let closed = false;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  const publishCurrent = () => {
    currentMember = { ...currentMember, updatedAt: Date.now() };
    membersMap.set(currentMember.id, currentMember);
    bc?.postMessage({ type: 'UPSERT', member: currentMember });
    if (client?.connected && !closed) {
      try {
        client.publish(
          `${ONLINE_QUEUE_TOPIC_PREFIX}/${currentMember.id}`,
          JSON.stringify(currentMember),
          { retain: true, qos: 0 }
        );
      } catch {
        // ignore
      }
    }
  };

  if (typeof window !== 'undefined' && typeof WebSocket !== 'undefined') {
    callbacks.onStatus?.('connecting');
    client = mqtt.connect(MQTT_BROKERS[0], {
      clientId: `gs-q-${TAB_CLIENT_ID.slice(0, 8)}-${Math.random().toString(36).slice(2, 6)}`,
      clean: true,
      connectTimeout: 5500,
      reconnectPeriod: 2500,
      keepalive: 15,
      will: {
        topic: `${ONLINE_QUEUE_TOPIC_PREFIX}/${currentMember.id}`,
        payload: '',
        qos: 0,
        retain: true,
      },
    });

    client.on('connect', () => {
      if (closed || !client) return;
      callbacks.onStatus?.('ready');
      client.subscribe([`${ONLINE_QUEUE_TOPIC_PREFIX}/+`, ONLINE_QUEUE_START_TOPIC], { qos: 0 }, () => {
        if (closed || !client) return;
        publishCurrent();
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

    client.on('message', (topic, rawPayload) => {
      if (closed) return;
      const text = rawPayload.toString().trim();
      if (topic === ONLINE_QUEUE_START_TOPIC) {
        try {
          const payload = JSON.parse(text) as OnlineQueueStartPayload;
          if (payload?.gameId && payload.playerIds?.includes(currentMember.id)) {
            callbacks.onMatchStart(payload);
          }
        } catch {
          // ignore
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
          if (!m?.id) return;
          if (Date.now() - (m.updatedAt ?? m.joinedAt) > ONLINE_QUEUE_TTL_MS) {
            membersMap.delete(m.id);
          } else {
            membersMap.set(m.id, m);
          }
          emitQueue();
        } catch {
          // ignore
        }
      }
    });
  } else {
    callbacks.onStatus?.('ready');
  }

  const leave = () => {
    if (closed) return;
    closed = true;
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', leave);
      window.removeEventListener('pagehide', leave);
    }
    bc?.postMessage({ type: 'REMOVE', id: currentMember.id });
    bc?.close();
    if (client) {
      try {
        if (client.connected) {
          client.publish(`${ONLINE_QUEUE_TOPIC_PREFIX}/${currentMember.id}`, '', {
            retain: true,
            qos: 0,
          });
        }
        client.end(true);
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
      currentMember = { ...currentMember, ...patch, updatedAt: Date.now() };
      membersMap.set(currentMember.id, currentMember);
      emitQueue();
      bc?.postMessage({ type: 'UPSERT', member: currentMember });
      if (client?.connected) {
        try {
          client.publish(
            `${ONLINE_QUEUE_TOPIC_PREFIX}/${currentMember.id}`,
            JSON.stringify(currentMember),
            { retain: true, qos: 0 }
          );
        } catch {
          // ignore
        }
      }
    },
    broadcastStart: (payload) => {
      bc?.postMessage({ type: 'START', payload });
      if (client?.connected) {
        try {
          client.publish(ONLINE_QUEUE_START_TOPIC, JSON.stringify(payload), { qos: 0 });
        } catch {
          // ignore
        }
      }
    },
    leave,
  };
}
