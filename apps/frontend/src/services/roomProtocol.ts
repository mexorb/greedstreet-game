import type { GameState, Move, MoveActionResult, SpectatorMember } from '@monopoly/shared';

/**
 * Security boundary note:
 * Public MQTT relays do not cryptographically authenticate client IDs or envelope senders.
 * Comparing the transport-layer `sender` against claimed payload IDs plus roster/host checks
 * eliminates accidental spoofing and malformed/stale packets, NOT a malicious publisher
 * with raw access to the public room topic. Real adversarial integrity requires a trusted
 * authoritative backend/broker.
 */

export const MAX_ROOM_PAYLOAD_BYTES = 1024 * 1024;
export const MAX_AVATAR_DATA_CHARS = 720_000;
export const MAX_CHAT_LENGTH = 160;
export const MAX_EMOTE_LENGTH = 16;

export interface FriendLobbyMember {
  id: string;
  name: string;
  color: string;
  avatarUrl?: string | null;
  avatarVersion?: number;
  avatarCleared?: boolean;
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

export type ConnectionLifecycleState =
  | 'local'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'host_offline'
  | 'recovering'
  | 'room_ended';

export type RoomSyncMessage =
  | { type: 'ROOM_META'; meta: RoomMeta }
  | { type: 'LOBBY_ROSTER'; members: FriendLobbyMember[] }
  | { type: 'ROOM_CONFIG'; config: RoomLobbyConfig }
  | { type: 'JOIN_REQUEST'; member: FriendLobbyMember; password?: string }
  | { type: 'JOIN_REJECTED'; targetId: string; reason: string }
  | { type: 'MEMBER_LEAVE'; memberId: string }
  | { type: 'READY_TOGGLE'; memberId: string; isReady: boolean; readyAt?: number }
  | {
      type: 'MEMBER_UPDATE';
      memberId: string;
      patch: Partial<Pick<FriendLobbyMember, 'name' | 'color' | 'avatarUrl' | 'avatarVersion' | 'avatarCleared'>>;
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
      avatarUrl?: string | null;
      avatarCleared?: boolean;
    }
  | {
      type: 'AVATAR_SYNC';
      senderClientId: string;
      playerId: string;
      avatarVersion: number;
      avatarUrl: string | null;
      avatarCleared?: boolean;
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
  | { type: 'ROOM_CLOSED'; roomCode: string; senderClientId?: string };

export interface InboundRoomMessage<T extends RoomSyncMessage = RoomSyncMessage> {
  envelopeId: string;
  transportSender: string;
  receivedAt: number;
  payload: T;
}

const ALLOWED_TYPES = new Set<RoomSyncMessage['type']>([
  'ROOM_META',
  'LOBBY_ROSTER',
  'ROOM_CONFIG',
  'JOIN_REQUEST',
  'JOIN_REJECTED',
  'MEMBER_LEAVE',
  'READY_TOGGLE',
  'MEMBER_UPDATE',
  'EMOTE',
  'CHAT',
  'SYNC_REQUEST',
  'START_GAME',
  'STATE_SYNC',
  'ACTION_REQUEST',
  'ACTION_ACK',
  'PROFILE_UPDATE',
  'AVATAR_SYNC',
  'AVATAR_REQUEST',
  'SPECTATOR_JOIN',
  'SPECTATOR_LEAVE',
  'PEER_HEARTBEAT',
  'ROOM_CLOSED',
]);

function isNonEmptyStr(v: unknown, maxLen = 256): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= maxLen;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function isRoomMember(v: unknown): v is FriendLobbyMember {
  return isPlainObject(v) &&
    isNonEmptyStr(v.id, 128) && isNonEmptyStr(v.name, 40) && isNonEmptyStr(v.color, 32) &&
    typeof v.isHost === 'boolean' && Number.isFinite(v.joinedAt) &&
    (v.isReady === undefined || typeof v.isReady === 'boolean') &&
    (v.avatarUrl == null || typeof v.avatarUrl === 'string');
}

function isValidGameStateShape(v: unknown): v is GameState {
  if (!isPlainObject(v)) return false;
  return isNonEmptyStr(v.id, 128) && Array.isArray(v.players) && Array.isArray(v.board);
}

/**
 * Returns true only when payload sender fields are mutually consistent with
 * the envelope's `transportSender`. Rejects forged mismatched envelopes.
 */
export function doesSenderMatchClaimedIdentity(env: InboundRoomMessage): boolean {
  const { transportSender, payload } = env;
  switch (payload.type) {
    case 'STATE_SYNC':
      return payload.senderTabId === transportSender;
    case 'START_GAME':
      return payload.senderClientId ? payload.senderClientId === transportSender : true;
    case 'ACTION_REQUEST':
      return payload.senderClientId === transportSender;
    case 'PROFILE_UPDATE':
      return payload.senderClientId === transportSender;
    case 'AVATAR_SYNC':
      return payload.senderClientId === transportSender;
    case 'AVATAR_REQUEST':
      return payload.requesterClientId === transportSender;
    case 'PEER_HEARTBEAT':
      return payload.senderClientId === transportSender;
    case 'SPECTATOR_JOIN':
      return payload.spectator.clientId ? payload.spectator.clientId === transportSender : false;
    case 'SPECTATOR_LEAVE':
      return payload.clientId === transportSender;
    case 'SYNC_REQUEST':
      return payload.senderId === transportSender;
    case 'READY_TOGGLE':
      return payload.memberId === transportSender;
    case 'MEMBER_UPDATE':
    case 'MEMBER_LEAVE':
      return payload.memberId === transportSender;
    case 'JOIN_REQUEST':
      return payload.member.id === transportSender;
    case 'CHAT':
    case 'EMOTE':
      return payload.senderId === transportSender;
    case 'ROOM_CLOSED':
      return payload.senderClientId ? payload.senderClientId === transportSender : true;
    default:
      return true;
  }
}

function validatePayloadShape(p: unknown): p is RoomSyncMessage {
  if (!isPlainObject(p) || typeof p.type !== 'string' || !ALLOWED_TYPES.has(p.type as RoomSyncMessage['type'])) {
    return false;
  }
  switch (p.type) {
    case 'ROOM_META':
      return isPlainObject(p.meta) && isNonEmptyStr(p.meta.code, 16) && isNonEmptyStr(p.meta.name, 64) &&
        (p.meta.visibility === 'public' || p.meta.visibility === 'private') &&
        isNonEmptyStr(p.meta.hostClientId, 128) && isNonEmptyStr(p.meta.hostName, 40) &&
        Number.isFinite(p.meta.createdAt) && (p.meta.lastActivityAt === undefined || Number.isFinite(p.meta.lastActivityAt)) &&
        (p.meta.playerCount === undefined || (typeof p.meta.playerCount === 'number' && p.meta.playerCount >= 1 && p.meta.playerCount <= 6));
    case 'LOBBY_ROSTER':
      return Array.isArray(p.members) && p.members.length <= 6 && p.members.every(isRoomMember);
    case 'ROOM_CONFIG':
      return isPlainObject(p.config) && Array.isArray(p.config.aiBots) && p.config.aiBots.length <= 5 &&
        p.config.aiBots.every((bot) => isPlainObject(bot) && isNonEmptyStr(bot.name, 40) && isNonEmptyStr(bot.color, 32));
    case 'JOIN_REQUEST':
      return isRoomMember(p.member) && (p.password === undefined || (typeof p.password === 'string' && p.password.length <= 128));
    case 'JOIN_REJECTED':
      return isNonEmptyStr(p.targetId, 128) && isNonEmptyStr(p.reason, 200);
    case 'MEMBER_LEAVE':
      return isNonEmptyStr(p.memberId, 128);
    case 'READY_TOGGLE':
      return isNonEmptyStr(p.memberId, 128) && typeof p.isReady === 'boolean';
    case 'MEMBER_UPDATE':
      if (!isNonEmptyStr(p.memberId, 128) || !isPlainObject(p.patch)) return false;
      if (typeof p.patch.avatarUrl === 'string') {
        if (
          p.patch.avatarUrl.startsWith('blob:') ||
          p.patch.avatarUrl.length > MAX_AVATAR_DATA_CHARS
        ) {
          return false;
        }
      }
      return (p.patch.name === undefined || isNonEmptyStr(p.patch.name, 40)) &&
        (p.patch.color === undefined || isNonEmptyStr(p.patch.color, 32));
    case 'EMOTE':
      return (
        isNonEmptyStr(p.senderId, 128) &&
        isNonEmptyStr(p.playerId, 128) &&
        isNonEmptyStr(p.playerName, 40) &&
        isNonEmptyStr(p.emoji, MAX_EMOTE_LENGTH) &&
        typeof p.ts === 'number' &&
        Number.isFinite(p.ts)
      );
    case 'CHAT':
      return (
        isNonEmptyStr(p.senderId, 128) &&
        isNonEmptyStr(p.playerId, 128) &&
        isNonEmptyStr(p.playerName, 40) &&
        isNonEmptyStr(p.color, 32) &&
        isNonEmptyStr(p.text, MAX_CHAT_LENGTH) &&
        typeof p.ts === 'number' &&
        Number.isFinite(p.ts)
      );
    case 'SYNC_REQUEST':
      return isNonEmptyStr(p.senderId, 128);
    case 'START_GAME':
      return isNonEmptyStr(p.gameId, 128) && isValidGameStateShape(p.gameState) && p.gameState.id === p.gameId;
    case 'STATE_SYNC':
      return isNonEmptyStr(p.senderTabId, 128) && isValidGameStateShape(p.gameState);
    case 'ACTION_REQUEST':
      return (
        isNonEmptyStr(p.requestId, 128) &&
        isNonEmptyStr(p.senderClientId, 128) &&
        isPlainObject(p.move) &&
        isNonEmptyStr(p.move.playerId, 128) &&
        isNonEmptyStr(p.move.action, 64) &&
        typeof p.move.turn === 'number' &&
        Number.isFinite(p.move.turn)
      );
    case 'ACTION_ACK':
      return (
        isNonEmptyStr(p.requestId, 128) &&
        isNonEmptyStr(p.targetClientId, 128) &&
        isPlainObject(p.result) &&
        isNonEmptyStr(p.result.status, 32) &&
        (p.gameState === undefined || isValidGameStateShape(p.gameState))
      );
    case 'PROFILE_UPDATE':
      return (
        isNonEmptyStr(p.senderClientId, 128) &&
        isNonEmptyStr(p.playerId, 128) &&
        (p.name === undefined || (typeof p.name === 'string' && p.name.length <= 40)) &&
        (p.avatarVersion === undefined || (typeof p.avatarVersion === 'number' && Number.isFinite(p.avatarVersion) && p.avatarVersion >= 0))
      );
    case 'AVATAR_SYNC':
      return (
        isNonEmptyStr(p.senderClientId, 128) &&
        isNonEmptyStr(p.playerId, 128) &&
        typeof p.avatarVersion === 'number' &&
        Number.isFinite(p.avatarVersion) &&
        p.avatarVersion >= 0 &&
        (p.avatarCleared === true ||
          p.avatarUrl === null ||
          (typeof p.avatarUrl === 'string' &&
            !p.avatarUrl.startsWith('blob:') &&
            p.avatarUrl.startsWith('data:image/') &&
            p.avatarUrl.length <= MAX_AVATAR_DATA_CHARS))
      );
    case 'AVATAR_REQUEST':
      return isNonEmptyStr(p.requesterClientId, 128) && isNonEmptyStr(p.playerId, 128);
    case 'SPECTATOR_JOIN':
      return (
        isPlainObject(p.spectator) &&
        isNonEmptyStr(p.spectator.id, 128) &&
        isNonEmptyStr(p.spectator.clientId, 128) &&
        isNonEmptyStr(p.spectator.name, 40)
      );
    case 'SPECTATOR_LEAVE':
      return isNonEmptyStr(p.spectatorId, 128) && isNonEmptyStr(p.clientId, 128);
    case 'PEER_HEARTBEAT':
      return (
        isNonEmptyStr(p.senderClientId, 128) &&
        typeof p.ts === 'number' &&
        Number.isFinite(p.ts)
      );
    case 'ROOM_CLOSED':
      return isNonEmptyStr(p.roomCode, 16);
    default:
      return false;
  }
}

/**
 * Parse and validate an inbound room transport envelope.
 * Rejects oversized strings, malformed fields, unknown message types,
 * and mismatched sender/payload claims.
 */
export function parseAndValidateRoomEnvelope(raw: unknown, now = Date.now()): InboundRoomMessage | null {
  try {
    let parsed: unknown = raw;
    if (typeof raw === 'string') {
      if (raw.length === 0 || raw.length > MAX_ROOM_PAYLOAD_BYTES) {
        return null;
      }
      parsed = JSON.parse(raw);
    } else if (isPlainObject(raw)) {
      const approxLen = JSON.stringify(raw).length;
      if (approxLen > MAX_ROOM_PAYLOAD_BYTES) {
        return null;
      }
    } else {
      return null;
    }

    if (!isPlainObject(parsed)) return null;
    if (!isNonEmptyStr(parsed.id, 160) || !isNonEmptyStr(parsed.sender, 128)) {
      return null;
    }
    if (!validatePayloadShape(parsed.payload)) {
      return null;
    }

    const inbound: InboundRoomMessage = {
      envelopeId: parsed.id,
      transportSender: parsed.sender,
      receivedAt: now,
      payload: parsed.payload,
    };

    if (!doesSenderMatchClaimedIdentity(inbound)) {
      return null;
    }
    return inbound;
  } catch {
    return null;
  }
}

export class SlidingRateLimiter {
  private readonly timestamps = new Map<string, number[]>();

  constructor(
    private readonly maxEvents: number,
    private readonly windowMs: number,
    private readonly minIntervalMs = 0
  ) {}

  allow(key: string, now = Date.now()): boolean {
    const arr = (this.timestamps.get(key) ?? []).filter((ts) => now - ts < this.windowMs);
    if (this.minIntervalMs > 0 && arr.length > 0 && now - arr[arr.length - 1] < this.minIntervalMs) {
      this.timestamps.set(key, arr);
      return false;
    }
    if (arr.length >= this.maxEvents) {
      this.timestamps.set(key, arr);
      return false;
    }
    arr.push(now);
    this.timestamps.set(key, arr);
    if (this.timestamps.size > 64) {
      for (const [k, list] of this.timestamps.entries()) {
        if (list.length === 0 || now - list[list.length - 1] >= this.windowMs) {
          this.timestamps.delete(k);
        }
      }
    }
    return true;
  }
}

export function validateHostActionEnvelope(
  curState: GameState | null | undefined,
  envelope: InboundRoomMessage<Extract<RoomSyncMessage, { type: 'ACTION_REQUEST' }>>
): { ok: true } | { ok: false; reasonCode: string; error: string; includeState?: boolean } {
  const { payload, transportSender } = envelope;
  if (!curState) {
    return { ok: false, reasonCode: 'GAME_NOT_READY', error: 'Match state not initialized.' };
  }
  if (payload.senderClientId !== transportSender) {
    return {
      ok: false,
      reasonCode: 'SENDER_MISMATCH',
      error: 'Envelope sender does not match request identity.',
    };
  }
  const isRemoteSpectator = Boolean(
    curState.spectators?.some((s) => s.clientId === transportSender || s.id === payload.move.playerId)
  );
  if (isRemoteSpectator) {
    return {
      ok: false,
      reasonCode: 'SPECTATOR_FORBIDDEN',
      error: 'Spectators cannot submit gameplay actions.',
    };
  }
  const actor = curState.players.find((p) => p.id === payload.move.playerId);
  const seatedWithClientIds = curState.players.some((p) => !p.isAI && Boolean(p.clientId));
  const seatAuthorized = Boolean(
    actor &&
      !actor.isAI &&
      (seatedWithClientIds ? actor.clientId === transportSender : !actor.clientId)
  );
  if (!seatAuthorized || !actor) {
    return {
      ok: false,
      reasonCode: 'UNAUTHORIZED',
      error: 'Unauthorized player action or seat mismatch.',
    };
  }

  const activeTurnPlayer = curState.players[curState.currentPlayerIndex];
  const outOfTurnAllowed = new Set<string>([
    'acceptTrade',
    'rejectTrade',
    'expireTrade',
    'auctionBid',
    'passAuction',
    'collectRent',
    'expireRent',
    'proposeTrade',
  ]);
  const actionStr = String(payload.move.action);
  if (activeTurnPlayer?.id !== actor.id && !outOfTurnAllowed.has(actionStr)) {
    return {
      ok: false,
      reasonCode: 'NOT_YOUR_TURN',
      error: `Not ${actor.name}'s turn right now.`,
      includeState: true,
    };
  }

  const turnCriticalActions = new Set<string>([
    'rollDice',
    'buyProperty',
    'endTurn',
    'payJailBail',
    'useGetOutOfJailFree',
    'startAuction',
    'declareBankruptcy',
  ]);
  if (
    turnCriticalActions.has(actionStr) &&
    typeof payload.expectedStateVersion === 'number' &&
    typeof curState.stateVersion === 'number' &&
    payload.expectedStateVersion < curState.stateVersion
  ) {
    return {
      ok: false,
      reasonCode: 'STALE_STATE',
      error: 'Game state updated — syncing latest turn state.',
      includeState: true,
    };
  }

  return { ok: true };
}
