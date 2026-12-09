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
  | { type: 'LOBBY_ROSTER'; members: FriendLobbyMember[] }
  | { type: 'JOIN_REQUEST'; member: FriendLobbyMember }
  | { type: 'START_GAME'; gameId: string; gameState: GameState }
  | { type: 'STATE_SYNC'; gameState: GameState; senderTabId: string };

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
  return `${window.location.origin}/play?room=${encodeURIComponent(roomCode)}`;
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

export function openRoomChannel(
  roomCode: string,
  onMessage: (msg: RoomSyncMessage) => void
): () => void {
  if (typeof BroadcastChannel === 'undefined') {
    return () => {};
  }
  const channel = new BroadcastChannel(`greedstreet-room-${roomCode}`);
  channel.onmessage = (ev: MessageEvent<RoomSyncMessage>) => {
    if (ev.data) onMessage(ev.data);
  };
  return () => channel.close();
}

export function broadcastRoomMessage(roomCode: string, msg: RoomSyncMessage): void {
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(`greedstreet-room-${roomCode}`);
  channel.postMessage(msg);
  channel.close();
}
