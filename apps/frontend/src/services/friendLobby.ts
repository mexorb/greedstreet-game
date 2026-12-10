import Peer, { type DataConnection } from 'peerjs';
import type { GameState } from '@monopoly/shared';

export interface FriendLobbyMember {
  id: string;
  name: string;
  color: string;
  isHost: boolean;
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
  | { type: 'START_GAME'; gameId: string; gameState: GameState }
  | { type: 'STATE_SYNC'; gameState: GameState; senderTabId: string }
  | { type: 'ROOM_CLOSED'; roomCode: string };

export const TAB_CLIENT_ID =
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `tab-${Math.random().toString(36).slice(2, 10)}`;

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
  return loadRoomRoster(roomCode).some((m) => m.id === TAB_CLIENT_ID && m.isHost);
}

const roomConnections = new Map<string, Set<DataConnection>>();
const pendingOutgoing = new Map<string, RoomSyncMessage[]>();

function hostPeerId(roomCode: string): string {
  return `greedstreet-p2p-${roomCode.replace(/[^A-Z0-9]/gi, '').toUpperCase()}`;
}

export function openRoomChannel(
  roomCode: string,
  onMessage: (msg: RoomSyncMessage) => void,
  opts?: { isHost?: boolean; onPeerStatus?: (status: 'connecting' | 'ready' | 'error') => void }
): () => void {
  const hostMode = opts?.isHost ?? isLocalRoomHost(roomCode);
  let closed = false;

  // 1. Same-browser BroadcastChannel (fast local tab sync)
  const channel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(`greedstreet-room-${roomCode}`)
      : null;
  if (channel) {
    channel.onmessage = (ev: MessageEvent<RoomSyncMessage>) => {
      if (ev.data && !closed) onMessage(ev.data);
    };
  }

  // 2. Global WebRTC PeerJS P2P channel (works across devices & internet)
  let peer: Peer | null = null;
  if (typeof window !== 'undefined' && typeof RTCPeerConnection !== 'undefined') {
    try {
      opts?.onPeerStatus?.('connecting');
      peer = hostMode ? new Peer(hostPeerId(roomCode)) : new Peer();
      if (!roomConnections.has(roomCode)) {
        roomConnections.set(roomCode, new Set());
      }
      const connSet = roomConnections.get(roomCode)!;

      const attachConnection = (conn: DataConnection) => {
        connSet.add(conn);
        conn.on('open', () => {
          opts?.onPeerStatus?.('ready');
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
              const safeMeta: RoomMeta = { ...meta, password: meta.visibility === 'private' ? '***' : undefined };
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
          if (closed || !raw || typeof raw !== 'object') return;
          const msg = raw as RoomSyncMessage;
          onMessage(msg);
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
        if (closed) return;
        if (hostMode) {
          opts?.onPeerStatus?.('ready');
          peer!.on('connection', (incoming) => {
            attachConnection(incoming);
          });
        } else {
          const outgoing = peer!.connect(hostPeerId(roomCode), { reliable: true });
          attachConnection(outgoing);
        }
      });

      peer.on('error', () => {
        if (!closed) opts?.onPeerStatus?.('error');
      });
    } catch {
      opts?.onPeerStatus?.('error');
    }
  }

  return () => {
    closed = true;
    channel?.close();
    const conns = roomConnections.get(roomCode);
    conns?.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    roomConnections.delete(roomCode);
    pendingOutgoing.delete(roomCode);
    try {
      peer?.destroy();
    } catch {
      // ignore
    }
  };
}

export function deleteRoom(roomCode: string): void {
  broadcastRoomMessage(roomCode, { type: 'ROOM_CLOSED', roomCode });
  try {
    localStorage.removeItem(`greedstreet_room_meta_${roomCode}`);
    localStorage.removeItem(`greedstreet_room_${roomCode}`);
    const nextDir = listRooms().filter((r) => r.code !== roomCode);
    localStorage.setItem('greedstreet_rooms_dir', JSON.stringify(nextDir));
  } catch {
    // ignore storage errors
  }
  const conns = roomConnections.get(roomCode);
  conns?.forEach((c) => {
    try {
      c.close();
    } catch {
      // ignore
    }
  });
  roomConnections.delete(roomCode);
  pendingOutgoing.delete(roomCode);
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
