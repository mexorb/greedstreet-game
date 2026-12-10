import mqtt, { type MqttClient } from 'mqtt';
import type { GameState } from '@monopoly/shared';

export interface FriendLobbyMember {
  id: string;
  name: string;
  color: string;
  avatarUrl?: string;
  isHost: boolean;
  isReady?: boolean;
  joinedAt: number;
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

function isRoomExpired(meta: RoomMeta): boolean {
  const last = meta.lastActivityAt ?? meta.createdAt ?? 0;
  return last > 0 && Date.now() - last > ROOM_INACTIVITY_TTL_MS;
}

export function saveRoomMeta(meta: RoomMeta): void {
  try {
    const stamped: RoomMeta = { ...meta, lastActivityAt: Date.now() };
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
    const active = parsed.filter((r) => !isRoomExpired(r));
    if (active.length !== parsed.length) {
      localStorage.setItem('greedstreet_rooms_dir', JSON.stringify(active));
      for (const expired of parsed) {
        if (isRoomExpired(expired)) {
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
  | { type: 'JOIN_REQUEST'; member: FriendLobbyMember; password?: string }
  | { type: 'JOIN_REJECTED'; targetId: string; reason: string }
  | { type: 'READY_TOGGLE'; memberId: string; isReady: boolean }
  | {
      type: 'MEMBER_UPDATE';
      memberId: string;
      patch: Partial<Pick<FriendLobbyMember, 'name' | 'color' | 'avatarUrl'>>;
    }
  | { type: 'EMOTE'; senderId: string; playerId: string; playerName: string; emoji: string; ts: number }
  | { type: 'SYNC_REQUEST'; senderId: string }
  | { type: 'START_GAME'; gameId: string; gameState: GameState }
  | { type: 'STATE_SYNC'; gameState: GameState; senderTabId: string }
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

const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

const seenEnvelopeIds = new Set<string>();
const pendingOutgoing = new Map<string, RoomSyncMessage[]>();

interface RoomSnapshot {
  meta?: RoomMeta;
  members?: FriendLobbyMember[];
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

export function subscribePublicRooms(onRoomsChange: (rooms: RoomMeta[]) => void): () => void {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
    return () => {};
  }
  const byCode = new Map<string, RoomMeta>();
  for (const local of listRooms().filter((r) => r.visibility === 'public')) {
    byCode.set(local.code, local);
  }
  onRoomsChange(Array.from(byCode.values()));

  const client = mqtt.connect(MQTT_BROKERS[0], {
    clientId: `gs-dir-${TAB_CLIENT_ID.slice(0, 8)}-${Math.random().toString(36).slice(2, 6)}`,
    clean: true,
    connectTimeout: 5000,
    reconnectPeriod: 4000,
  });

  client.on('connect', () => {
    client.subscribe('greedstreet/v1/public-rooms/+', { qos: 0 });
  });

  client.on('message', (topic, rawPayload) => {
    const code = topic.split('/').pop() || '';
    const text = rawPayload.toString().trim();
    if (!text) {
      byCode.delete(code);
      onRoomsChange(
        Array.from(byCode.values()).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
      );
      return;
    }
    try {
      const meta = JSON.parse(text) as RoomMeta;
      if (!meta?.code || meta.visibility !== 'public') return;
      // Ignore stale directory entries older than 30 minutes of inactivity
      if (isRoomExpired(meta)) {
        byCode.delete(meta.code);
        onRoomsChange(
          Array.from(byCode.values()).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
        );
        return;
      }
      byCode.set(meta.code, meta);
      onRoomsChange(
        Array.from(byCode.values()).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
      );
    } catch {
      // ignore malformed directory entry
    }
  });

  return () => {
    try {
      client.end(true);
    } catch {
      // ignore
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
  if (!meta && roster.length === 0) return;
  const safeMeta: RoomMeta | undefined = meta
    ? {
        ...meta,
        password: meta.visibility === 'private' ? '***' : undefined,
        playerCount: roster.length || 1,
      }
    : undefined;
  const snap: RoomSnapshot = { meta: safeMeta, members: roster };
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

      // Failover to secondary public WSS broker if primary doesn't connect in 6s
      session.failoverTimer = setTimeout(() => {
        if (activeRoomSession === session && !client.connected && brokerIdx < MQTT_BROKERS.length - 1) {
          try {
            client.end(true);
          } catch {
            // ignore
          }
          connectBroker(brokerIdx + 1);
        }
      }, 6000);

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
            if (hostMode) return; // host owns local canonical meta/roster
            const snap = JSON.parse(text) as RoomSnapshot;
            if (snap.meta) emitMessage({ type: 'ROOM_META', meta: snap.meta });
            if (snap.members && snap.members.length > 0) {
              emitMessage({ type: 'LOBBY_ROSTER', members: snap.members });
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
  markRoomHost(roomCode, false);
  // Wipe retained snapshot & public directory entry on broker before sending ROOM_CLOSED
  if (activeRoomSession?.roomCode === roomCode && activeRoomSession.client?.connected) {
    try {
      activeRoomSession.client.publish(snapshotTopic(roomCode), '', { retain: true, qos: 0 });
      activeRoomSession.client.publish(publicRoomTopic(roomCode), '', { retain: true, qos: 0 });
    } catch {
      // ignore
    }
  }
  broadcastRoomMessage(roomCode, { type: 'ROOM_CLOSED', roomCode });
  try {
    localStorage.removeItem(`greedstreet_room_meta_${roomCode}`);
    localStorage.removeItem(`greedstreet_room_${roomCode}`);
    const nextDir = listRooms().filter((r) => r.code !== roomCode);
    localStorage.setItem('greedstreet_rooms_dir', JSON.stringify(nextDir));
  } catch {
    // ignore storage errors
  }
  setTimeout(() => closeRoomChannel(roomCode), 180);
}

export function broadcastRoomMessage(roomCode: string, msg: RoomSyncMessage): void {
  const env = { id: nextEnvelopeId(), sender: TAB_CLIENT_ID, payload: msg };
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
      if (session.isHost && (msg.type === 'LOBBY_ROSTER' || msg.type === 'ROOM_META')) {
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
