// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { GameState } from '@monopoly/shared';
import { GamePhase } from '@monopoly/shared';
import {
  MAX_AVATAR_DATA_CHARS,
  MAX_CHAT_LENGTH,
  MAX_ROOM_PAYLOAD_BYTES,
  SlidingRateLimiter,
  parseAndValidateRoomEnvelope,
  validateHostActionEnvelope,
} from './roomProtocol';
import {
  cachePlayerAvatar,
  getCachedPlayerAvatar,
  hydrateAvatarsFromCache,
  isAvatarClearedAtVersion,
} from './avatar';

function makeMinimalGameState(): GameState {
  return {
    id: 'game-proto-test',
    phase: GamePhase.PLAYING,
    board: [],
    players: [
      {
        id: 'p1',
        name: 'Host',
        clientId: 'client-host',
        money: 1500,
        position: 0,
        properties: [],
        getOutOfJailFreeCards: 0,
        inJail: false,
        jailTurns: 0,
        isBankrupt: false,
        isAI: false,
        color: '#ef4444',
        token: 'car',
      },
      {
        id: 'p2',
        name: 'Guest',
        clientId: 'client-guest',
        money: 1500,
        position: 0,
        properties: [],
        getOutOfJailFreeCards: 0,
        inJail: false,
        jailTurns: 0,
        isBankrupt: false,
        isAI: false,
        color: '#3b82f6',
        token: 'hat',
      },
      {
        id: 'ai-1',
        name: 'Bot',
        money: 1500,
        position: 0,
        properties: [],
        getOutOfJailFreeCards: 0,
        inJail: false,
        jailTurns: 0,
        isBankrupt: false,
        isAI: true,
        color: '#10b981',
        token: 'dog',
      },
    ],
    spectators: [
      {
        id: 'spec-1',
        name: 'Watcher',
        clientId: 'client-spec',
        joinedAt: 1000,
      },
    ],
    currentPlayerIndex: 0,
    turn: 1,
    stateVersion: 5,
    consecutiveDoubles: 0,
    chanceDeck: [],
    communityChestDeck: [],
    moveLog: [],
    rulesConfig: {
      startingMoney: 1500,
      goSalary: 200,
      bailAmount: 50,
      maxJailTurns: 3,
      freeParkingJackpot: false,
      freeParkingCollectsTaxes: false,
      freeParkingJackpotAmount: 0,
      auctionOnDecline: true,
      incomeTaxMode: 'flat',
      allowTrading: true,
      allowTradingWhileInJail: true,
    },
    createdAt: 1000,
    updatedAt: 1000,
  } as unknown as GameState;
}

describe('roomProtocol envelope & host action validation', () => {
  it('accepts valid wrapped envelope and rejects sender identity mismatch', () => {
    const valid = parseAndValidateRoomEnvelope(
      JSON.stringify({
        id: 'env-1',
        sender: 'client-guest',
        payload: {
          type: 'CHAT',
          senderId: 'client-guest',
          playerId: 'p2',
          playerName: 'Guest',
          color: '#3b82f6',
          text: 'Good luck!',
          ts: 12345,
        },
      })
    );
    expect(valid).not.toBeNull();
    expect(valid?.transportSender).toBe('client-guest');
    expect(valid?.payload.type).toBe('CHAT');

    const forgedChat = parseAndValidateRoomEnvelope(
      JSON.stringify({
        id: 'env-2',
        sender: 'client-attacker',
        payload: {
          type: 'CHAT',
          senderId: 'client-host',
          playerId: 'p1',
          playerName: 'Host',
          color: '#ef4444',
          text: 'Spoofed',
          ts: 12346,
        },
      })
    );
    expect(forgedChat).toBeNull();

    const forgedAction = parseAndValidateRoomEnvelope(
      JSON.stringify({
        id: 'env-3',
        sender: 'client-guest',
        payload: {
          type: 'ACTION_REQUEST',
          requestId: 'req-1',
          senderClientId: 'client-host',
          move: { id: 'm1', playerId: 'p1', action: 'rollDice', timestamp: 1000 },
        },
      })
    );
    expect(forgedAction).toBeNull();
  });

  it('rejects malformed, oversized, unknown-type, and oversized avatar/chat payloads', () => {
    expect(parseAndValidateRoomEnvelope('{not json')).toBeNull();
    expect(parseAndValidateRoomEnvelope('null')).toBeNull();
    expect(
      parseAndValidateRoomEnvelope(
        JSON.stringify({ id: 'env-x', sender: 'a', payload: { type: 'UNKNOWN_CMD' } })
      )
    ).toBeNull();

    const oversizedText = 'a'.repeat(MAX_CHAT_LENGTH + 5);
    expect(
      parseAndValidateRoomEnvelope(
        JSON.stringify({
          id: 'env-big-chat',
          sender: 'c1',
          payload: {
            type: 'CHAT',
            senderId: 'c1',
            playerId: 'p1',
            playerName: 'A',
            color: '#fff',
            text: oversizedText,
            ts: 1,
          },
        })
      )
    ).toBeNull();

    const oversizedAvatar = 'data:image/jpeg;base64,' + 'x'.repeat(MAX_AVATAR_DATA_CHARS);
    expect(
      parseAndValidateRoomEnvelope(
        JSON.stringify({
          id: 'env-big-av',
          sender: 'c1',
          payload: {
            type: 'AVATAR_SYNC',
            senderClientId: 'c1',
            playerId: 'p1',
            avatarVersion: 2,
            avatarUrl: oversizedAvatar,
          },
        })
      )
    ).toBeNull();

    const oversizedRaw = JSON.stringify({
      id: 'env-raw',
      sender: 'c1',
      payload: { type: 'SYNC_REQUEST', senderId: 'c1', pad: 'z'.repeat(MAX_ROOM_PAYLOAD_BYTES) },
    });
    expect(parseAndValidateRoomEnvelope(oversizedRaw)).toBeNull();
  });

  it('enforces seat ownership, spectator blocks, turn rules, and stateVersion in validateHostActionEnvelope', () => {
    const state = makeMinimalGameState();

    const specCheck = validateHostActionEnvelope(state, {
      envelopeId: 'e-spec',
      transportSender: 'client-spec',
      receivedAt: Date.now(),
      payload: {
        type: 'ACTION_REQUEST',
        requestId: 'r-spec',
        senderClientId: 'client-spec',
        move: {
          id: 'm1',
          playerId: 'p1',
          action: 'rollDice' as any,
          turn: 1,
          phase: GamePhase.PLAYING,
          data: {},
          timestamp: 10,
        },
      },
    });
    expect(specCheck.ok).toBe(false);
    if (!specCheck.ok) expect(specCheck.reasonCode).toBe('SPECTATOR_FORBIDDEN');

    const hijackedSeat = validateHostActionEnvelope(state, {
      envelopeId: 'e-hijack',
      transportSender: 'client-guest',
      receivedAt: Date.now(),
      payload: {
        type: 'ACTION_REQUEST',
        requestId: 'r-hijack',
        senderClientId: 'client-guest',
        move: {
          id: 'm2',
          playerId: 'p1',
          action: 'rollDice' as any,
          turn: 1,
          phase: GamePhase.PLAYING,
          data: {},
          timestamp: 10,
        },
      },
    });
    expect(hijackedSeat.ok).toBe(false);
    if (!hijackedSeat.ok) expect(hijackedSeat.reasonCode).toBe('UNAUTHORIZED');

    const wrongTurn = validateHostActionEnvelope(state, {
      envelopeId: 'e-turn',
      transportSender: 'client-guest',
      receivedAt: Date.now(),
      payload: {
        type: 'ACTION_REQUEST',
        requestId: 'r-turn',
        senderClientId: 'client-guest',
        move: {
          id: 'm3',
          playerId: 'p2',
          action: 'rollDice' as any,
          turn: 1,
          phase: GamePhase.PLAYING,
          data: {},
          timestamp: 10,
        },
      },
    });
    expect(wrongTurn.ok).toBe(false);
    if (!wrongTurn.ok) expect(wrongTurn.reasonCode).toBe('NOT_YOUR_TURN');

    const outOfTurnBid = validateHostActionEnvelope(state, {
      envelopeId: 'e-bid',
      transportSender: 'client-guest',
      receivedAt: Date.now(),
      payload: {
        type: 'ACTION_REQUEST',
        requestId: 'r-bid',
        senderClientId: 'client-guest',
        move: {
          id: 'm4',
          playerId: 'p2',
          action: 'auctionBid' as any,
          turn: 1,
          phase: GamePhase.PLAYING,
          data: {},
          timestamp: 10,
        },
      },
    });
    expect(outOfTurnBid.ok).toBe(true);

    const staleTurn = validateHostActionEnvelope(state, {
      envelopeId: 'e-stale',
      transportSender: 'client-host',
      receivedAt: Date.now(),
      payload: {
        type: 'ACTION_REQUEST',
        requestId: 'r-stale',
        senderClientId: 'client-host',
        expectedStateVersion: 4,
        move: {
          id: 'm5',
          playerId: 'p1',
          action: 'rollDice' as any,
          turn: 1,
          phase: GamePhase.PLAYING,
          data: {},
          timestamp: 10,
        },
      },
    });
    expect(staleTurn.ok).toBe(false);
    if (!staleTurn.ok) expect(staleTurn.reasonCode).toBe('STALE_STATE');
  });

  it('rate-limits bursts with SlidingRateLimiter and recovers after window expires', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(10000);
      const limiter = new SlidingRateLimiter(3, 5000);
      expect(limiter.allow('peer-a')).toBe(true);
      expect(limiter.allow('peer-a')).toBe(true);
      expect(limiter.allow('peer-a')).toBe(true);
      expect(limiter.allow('peer-a')).toBe(false);
      expect(limiter.allow('peer-b')).toBe(true);

      vi.setSystemTime(16000);
      expect(limiter.allow('peer-a')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('avatar cache clear & monotonic versioning contract', () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => (k in store ? store[k] : null),
        setItem: (k: string, v: string) => {
          store[k] = String(v);
        },
        removeItem: (k: string) => {
          delete store[k];
        },
        clear: () => {
          for (const k of Object.keys(store)) delete store[k];
        },
      },
    });
  });

  it('honors explicit avatarCleared and prevents stale/duplicate re-hydration', () => {
    cachePlayerAvatar('player-a', 1, 'data:image/jpeg;base64,imgV1');
    expect(getCachedPlayerAvatar('player-a', 1)).toBe('data:image/jpeg;base64,imgV1');

    // Explicit clear at version 2 removes cached image and blocks v1 / duplicate v2
    cachePlayerAvatar('player-a', 2, null);
    expect(isAvatarClearedAtVersion('player-a', 2)).toBe(true);
    expect(getCachedPlayerAvatar('player-a')).toBeUndefined();

    // Stale upload at v1 or duplicate v2 must not resurrect image
    cachePlayerAvatar('player-a', 1, 'data:image/jpeg;base64,staleV1');
    cachePlayerAvatar('player-a', 2, 'data:image/jpeg;base64,dupV2');
    expect(getCachedPlayerAvatar('player-a')).toBeUndefined();

    const hydratedBlocked = hydrateAvatarsFromCache({
      players: [{ id: 'player-a', avatarVersion: 2, avatarUrl: undefined, avatarCleared: false }],
    });
    expect(hydratedBlocked.players[0].avatarUrl).toBeNull();
    expect(hydratedBlocked.players[0].avatarCleared).toBe(true);

    // Strictly newer version 3 re-enables avatar cleanly
    cachePlayerAvatar('player-a', 3, 'data:image/jpeg;base64,imgV3');
    expect(isAvatarClearedAtVersion('player-a', 3)).toBe(false);
    expect(getCachedPlayerAvatar('player-a', 3)).toBe('data:image/jpeg;base64,imgV3');
  });
});
