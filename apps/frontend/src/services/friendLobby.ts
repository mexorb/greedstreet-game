import Peer, { type DataConnection } from 'peerjs';
import type { GameState } from '@monopoly/shared';

export interface FriendLobbyMember {
  id: string;
  name: string;
  color: string;
  isHost: boolean;
  isReady?: boolean;
  joinedAt: number;
}

export interface RoomMeta {
  code: string;
  name: string;
  visibility: 'public' | 'private';
  password?: string;
  hostName: string;
  createdAt: number;
}

export function saveRoomMeta(meta: RoomMeta): void {
  try {
    localStorage.setItem(`greedstreet_room_meta_${meta.code}`, JSON.stringify(meta));
    const list = listRooms().filter((r) => r.code !== meta.code);
    list.unshift(meta);
    localStorage.setItem('greedstreet_rooms_dir', JSON.stringify(list.slice(0, 15)));
  } catch {
    // ignore storage errors
  }
}

export function loadRoomMeta(roomCode: string): RoomMeta | null {
  try {
    const raw = localStorage.getItem(`greedstreet_room_meta_${roomCode}`);
    return raw ? (JSON.parse(raw) as RoomMeta) : null;
  } catch {
    return null;
  }
}

export function listRooms(): RoomMeta[] {
  try {
    const raw = localStorage.getItem('greedstreet_rooms_dir');
    return raw ? (JSON.parse(raw) as RoomMeta[]) : [];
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
    const existing = window.sessionStorage.getItem('greedstreet_client_id');
    if (existing) return existing;
    window.sessionStorage.setItem('greedstreet_client_id', fallback);
    return fallback;
  } catch {
    return fallback;
  }
}

export const TAB_CLIENT_ID = getOrCreateTabClientId();

export function markRoomHost(roomCode: string, host: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.sessionStorage.getItem('greedstreet_host_rooms');
    const set = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
    if (host) set.add(roomCode);
    else set.delete(roomCode);
    window.sessionStorage.setItem('greedstreet_host_rooms', JSON.stringify(Array.from(set)));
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

export function isLocalRoomHost(roomCode: string): boolean {
  if (activePeerSession && activePeerSession.roomCode === roomCode) {
    return activePeerSession.isHost;
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem('greedstreet_host_rooms');
      if (raw && (JSON.parse(raw) as string[]).includes(roomCode)) {
        return true;
      }
    } catch {
      // ignore
    }
  }
  return loadRoomRoster(roomCode).some((m) => m.id === TAB_CLIENT_ID && m.isHost);
}

const roomConnections = new Map<string, Set<DataConnection>>();
const pendingOutgoing = new Map<string, RoomSyncMessage[]>();

interface ActivePeerSession {
  roomCode: string;
  isHost: boolean;
  peer: Peer | null;
  channel: BroadcastChannel | null;
  listeners: Set<(msg: RoomSyncMessage) => void>;
  statusListeners: Set<(status: 'connecting' | 'ready' | 'error') => void>;
  status: 'connecting' | 'ready' | 'error';
}

let activePeerSession: ActivePeerSession | null = null;

function hostPeerId(roomCode: string): string {
  return `greedstreet-p2p-${roomCode.replace(/[^A-Z0-9]/gi, '').toUpperCase()}`;
}

export function closeRoomChannel(roomCode?: string): void {
  if (!activePeerSession) return;
  if (roomCode && activePeerSession.roomCode !== roomCode) return;
  const session = activePeerSession;
  activePeerSession = null;
  session.channel?.close();
  const conns = roomConnections.get(session.roomCode);
  conns?.forEach((c) => {
    try {
      c.close();
    } catch {
      // ignore
    }
  });
  roomConnections.delete(session.roomCode);
  pendingOutgoing.delete(session.roomCode);
  try {
    session.peer?.destroy();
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
    (activePeerSession?.roomCode === roomCode
      ? activePeerSession.isHost
      : isLocalRoomHost(roomCode));

  // Reuse existing persistent session across /play -> /game/:id navigation!
  if (
    activePeerSession &&
    activePeerSession.roomCode === roomCode &&
    activePeerSession.isHost === hostMode
  ) {
    activePeerSession.listeners.add(onMessage);
    if (opts?.onPeerStatus) {
      activePeerSession.statusListeners.add(opts.onPeerStatus);
      opts.onPeerStatus(activePeerSession.status);
    }
    const existingSession = activePeerSession;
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
    if (activePeerSession && activePeerSession.roomCode === roomCode) {
      activePeerSession.status = status;
    }
    statusListeners.forEach((fn) => fn(status));
  };

  // 1. Same-browser BroadcastChannel (fast local tab sync)
  const channel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(`greedstreet-room-${roomCode}`)
      : null;
  if (channel) {
    channel.onmessage = (ev: MessageEvent<RoomSyncMessage>) => {
      if (ev.data) emitMessage(ev.data);
    };
  }

  // 2. Global WebRTC PeerJS P2P channel (works across devices & internet)
  let peer: Peer | null = null;
  const session: ActivePeerSession = {
    roomCode,
    isHost: hostMode,
    peer: null,
    channel,
    listeners,
    statusListeners,
    status: 'connecting',
  };
  activePeerSession = session;

  if (typeof window !== 'undefined' && typeof RTCPeerConnection !== 'undefined') {
    try {
      setStatus('connecting');
      peer = hostMode ? new Peer(hostPeerId(roomCode)) : new Peer();
      session.peer = peer;
      if (!roomConnections.has(roomCode)) {
        roomConnections.set(roomCode, new Set());
      }
      const connSet = roomConnections.get(roomCode)!;

      const attachConnection = (conn: DataConnection) => {
        connSet.add(conn);
        conn.on('open', () => {
          setStatus('ready');
          const queued = pendingOutgoing.get(roomCode);
          if (queued && queued.length > 0) {
            for (const qMsg of queued) {
              try {
                conn.send(qMsg);
              } catch {
                // ignore send error
              }
            }
            pendingOutgoing.delete(roomCode);
          }
          if (hostMode) {
            const meta = loadRoomMeta(roomCode);
            const roster = loadRoomRoster(roomCode);
            if (meta) {
              const safeMeta: RoomMeta = {
                ...meta,
                password: meta.visibility === 'private' ? '***' : undefined,
              };
              try {
                conn.send({ type: 'ROOM_META', meta: safeMeta } satisfies RoomSyncMessage);
              } catch {
                // ignore
              }
            }
            if (roster.length > 0) {
              try {
                conn.send({ type: 'LOBBY_ROSTER', members: roster } satisfies RoomSyncMessage);
              } catch {
                // ignore
              }
            }
          }
        });
        conn.on('data', (raw) => {
          if (activePeerSession !== session || !raw || typeof raw !== 'object') return;
          const msg = raw as RoomSyncMessage;
          emitMessage(msg);
          // Host relays state & roster updates to all other connected peers
          if (hostMode && (msg.type === 'STATE_SYNC' || msg.type === 'LOBBY_ROSTER')) {
            connSet.forEach((other) => {
              if (other !== conn && other.open) {
                try {
                  other.send(msg);
                } catch {
                  // ignore
                }
              }
            });
          }
        });
        conn.on('close', () => {
          connSet.delete(conn);
        });
      };

      peer.on('open', () => {
        if (activePeerSession !== session) return;
        if (hostMode) {
          setStatus('ready');
          peer!.on('connection', (incoming) => {
            attachConnection(incoming);
          });
        } else {
          const outgoing = peer!.connect(hostPeerId(roomCode), { reliable: true });
          attachConnection(outgoing);
        }
      });

      peer.on('error', (err) => {
        if (activePeerSession !== session) return;
        const errType = (err as { type?: string } | undefined)?.type;
        // If host refreshed and old Peer ID is still clearing on signaling server, retry once
        if (hostMode && errType === 'unavailable-id') {
          setStatus('connecting');
          setTimeout(() => {
            if (activePeerSession !== session) return;
            try {
              peer?.destroy();
              const retryPeer = new Peer(hostPeerId(roomCode));
              session.peer = retryPeer;
              retryPeer.on('open', () => {
                if (activePeerSession !== session) return;
                setStatus('ready');
                retryPeer.on('connection', (incoming) => attachConnection(incoming));
              });
              retryPeer.on('error', () => {
                if (activePeerSession === session) setStatus('error');
              });
            } catch {
              setStatus('error');
            }
          }, 1600);
          return;
        }
        setStatus('error');
      });
    } catch {
      setStatus('error');
    }
  }

  return () => {
    listeners.delete(onMessage);
    if (opts?.onPeerStatus) {
      statusListeners.delete(opts.onPeerStatus);
    }
  };
}

export function deleteRoom(roomCode: string): void {
  markRoomHost(roomCode, false);
  broadcastRoomMessage(roomCode, { type: 'ROOM_CLOSED', roomCode });
  try {
    localStorage.removeItem(`greedstreet_room_meta_${roomCode}`);
    localStorage.removeItem(`greedstreet_room_${roomCode}`);
    const nextDir = listRooms().filter((r) => r.code !== roomCode);
    localStorage.setItem('greedstreet_rooms_dir', JSON.stringify(nextDir));
  } catch {
    // ignore storage errors
  }
  closeRoomChannel(roomCode);
}

export function broadcastRoomMessage(roomCode: string, msg: RoomSyncMessage): void {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(`greedstreet-room-${roomCode}`);
    channel.postMessage(msg);
    channel.close();
  }
  const conns = roomConnections.get(roomCode);
  let sentOverPeer = false;
  if (conns && conns.size > 0) {
    conns.forEach((conn) => {
      if (conn.open) {
        try {
          conn.send(msg);
          sentOverPeer = true;
        } catch {
          // ignore
        }
      }
    });
  }
  if (!sentOverPeer && !isLocalRoomHost(roomCode)) {
    const q = pendingOutgoing.get(roomCode) ?? [];
    q.push(msg);
    pendingOutgoing.set(roomCode, q.slice(-10));
  }
}
