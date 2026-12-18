import { create } from 'zustand';
import type {
  GameState,
  Player,
  Move,
  MoveActionResult,
  SpectatorMember,
  UUID,
  TradeOffer,
  Auction,
  RulesConfig,
} from '@greedstreet/shared';
import {
  AIDifficulty,
  GamePhase,
  PlayerAction,
  DEFAULT_RULES_CONFIG,
  cloneGameState,
  createInitialGameState,
  generateUUID,
  recordTradeHistory,
} from '@greedstreet/shared';
import { GameEngine, createRollDiceMove } from '@greedstreet/game-engine';
import { saveGameOffline, getGameOffline } from '../services/storage';
import { useAuthStore } from './authStore';
import {
  TAB_CLIENT_ID,
  broadcastRoomMessage,
  getRoomTransportStatus,
  isLocalRoomHost,
  loadRoomMeta,
  sendRoomActionRequest,
  type ConnectionLifecycleState,
} from '../services/friendLobby';
import {
  cachePlayerAvatar,
  hydrateAvatarsFromCache,
} from '../services/avatar';
import {
  decideAIMove,
  evaluateAIAuctionBid,
  evaluateAIRentCollection,
  evaluateAITradeOffer,
  pickFunnyPlayerName,
  pickRandomAIName,
} from '../services/localAI';

export interface PlayerColorOption {
  name: string;
  hex: string;
}

export const PLAYER_COLOR_CATALOG: PlayerColorOption[] = [
  { name: 'Emerald', hex: '#10B981' },
  { name: 'Crimson', hex: '#EF4444' },
  { name: 'Royal Blue', hex: '#2563EB' },
  { name: 'Amber Gold', hex: '#F59E0B' },
  { name: 'Violet', hex: '#8B5CF6' },
  { name: 'Hot Pink', hex: '#EC4899' },
  { name: 'Cyan', hex: '#06B6D4' },
  { name: 'Tangerine', hex: '#F97316' },
  { name: 'Lime', hex: '#84CC16' },
  { name: 'Indigo', hex: '#4F46E5' },
  { name: 'Steel Slate', hex: '#64748B' },
  { name: 'Rosewood', hex: '#BE123C' },
];

export const DEFAULT_PLAYER_COLORS = PLAYER_COLOR_CATALOG.map((c) => c.hex);

export interface GameStateExtended extends GameState {
  optimisticState: GameState | null;
}

export interface LocalPlayerConfig {
  name: string;
  isAI: boolean;
  aiDifficulty?: AIDifficulty;
  color?: string;
  clientId?: string;
  avatarUrl?: string | null;
  avatarVersion?: number;
  avatarCleared?: boolean;
}

interface GameStore {
  // Local engine state
  engine: GameEngine | null;
  isConnected: boolean;
  connectionError: string | null;

  // Current game
  currentGameId: UUID | null;
  gameState: GameStateExtended | null;
  currentPlayerId: UUID | null;
  isMyTurn: boolean;
  possibleActions: string[];

  // UI State
  selectedPropertyId: UUID | null;
  showPropertyDetail: boolean;
  showTradeModal: boolean;
  activeTrade: TradeOffer | null;
  focusedTradeId: UUID | null;
  dismissedTradePopupIds: UUID[];
  showAuctionModal: boolean;
  activeAuction: Auction | null;
  minimizedAuctionKey: string | null;
  auctionOpenBidding: boolean;
  auctionPassedPlayerIds: UUID[];
  aiTradeStatusMsg: string | null;
  activeRoomCode: string | null;
  viewerRole: 'player' | 'spectator';
  isSpectator: boolean;
  roomTransportStatus: ConnectionLifecycleState;
  actionLockReason: string | null;
  diceRolling: boolean;
  isMovePending: boolean;
  lastDiceRoll: { die1: number; die2: number; total: number } | null;

  // Local Game Lifecycle
  setActiveRoomCode: (code: string | null) => void;
  setSpectatorMode: (spectator: boolean) => void;
  setRoomTransportStatus: (status: ConnectionLifecycleState) => void;
  applyRemoteGameState: (state: GameState, senderClientId?: string) => void;
  registerSpectator: (spectator: SpectatorMember) => void;
  removeSpectator: (spectatorId: string) => void;
  applyAvatarSync: (
    playerId: UUID,
    avatarVersion: number,
    avatarUrl: string | null,
    senderClientId?: string,
    avatarCleared?: boolean
  ) => void;
  updatePlayerProfile: (
    playerId: UUID,
    patch: {
      name?: string;
      avatarUrl?: string | null;
      avatarVersion?: number;
      avatarCleared?: boolean;
    },
    fromRemote?: boolean,
    senderClientId?: string
  ) => void;
  startLocalGame: (
    players: LocalPlayerConfig[],
    rulesConfig?: Partial<RulesConfig>
  ) => Promise<UUID>;
  adoptOnlineMatch: (state: GameState) => void;
  joinGame: (gameId: UUID, online?: boolean) => Promise<void>;
  leaveGame: () => void;

  // Moves (return explicit MoveActionResult contract instead of void)
  makeMove: (
    move: Omit<Move, 'id' | 'timestamp'> & { id?: UUID; actionId?: string; timestamp?: number }
  ) => Promise<MoveActionResult>;
  rollDice: (useBonusRoll?: boolean) => Promise<MoveActionResult>;
  buyProperty: (propertyId: UUID) => Promise<MoveActionResult>;
  startOpenAuction: () => Promise<MoveActionResult>;
  passAuction: (forceFinalize?: boolean, passerId?: UUID) => Promise<MoveActionResult>;
  auctionBid: (auctionId: UUID, amount: number, bidderId?: UUID) => Promise<MoveActionResult>;
  payJailBail: () => Promise<MoveActionResult>;
  useGetOutOfJailFree: () => Promise<MoveActionResult>;
  buildHouse: (propertyId: UUID) => Promise<MoveActionResult>;
  sellHouse: (propertyId: UUID) => Promise<MoveActionResult>;
  mortgageProperty: (propertyId: UUID) => Promise<MoveActionResult>;
  unmortgageProperty: (propertyId: UUID) => Promise<MoveActionResult>;
  proposeTrade: (
    trade: Omit<TradeOffer, 'id' | 'status' | 'createdAt' | 'expiresAt'>,
    proposerId?: UUID
  ) => Promise<MoveActionResult>;
  acceptTrade: (tradeId: UUID, responderId?: UUID) => Promise<MoveActionResult>;
  rejectTrade: (tradeId: UUID, responderId?: UUID) => Promise<MoveActionResult>;
  expireTrade: (tradeId?: UUID) => Promise<MoveActionResult>;
  clearTradeStatus: () => void;
  endTurn: () => Promise<MoveActionResult>;
  collectRent: (rentId?: string) => Promise<MoveActionResult>;
  expireRent: (rentId?: string) => Promise<MoveActionResult>;
  declareBankruptcy: (
    targetPlayerId?: UUID,
    allowRemoteAFKKick?: boolean
  ) => Promise<MoveActionResult>;

  // UI Actions
  selectProperty: (propertyId: UUID | null) => void;
  setShowPropertyDetail: (show: boolean) => void;
  setShowTradeModal: (show: boolean, trade?: TradeOffer | null) => void;
  setFocusedTradeId: (tradeId: UUID | null) => void;
  dismissTradePopup: (tradeId: UUID) => void;
  setShowAuctionModal: (show: boolean, auction?: Auction | null) => void;
  setDiceRolling: (rolling: boolean) => void;
  setLastDiceRoll: (
    roll: { die1: number; die2: number; isDouble: boolean; total: number } | null
  ) => void;
  clearError: () => void;
}

let aiTimer: ReturnType<typeof setTimeout> | null = null;
let aiTradeTimer: ReturnType<typeof setTimeout> | null = null;
let saveOfflineTimer: ReturnType<typeof setTimeout> | null = null;
let stateSyncTimer: ReturnType<typeof setTimeout> | null = null;
let pendingStateSync: { roomCode: string; state: GameState } | null = null;

export function cancelPendingGameAutosave(): void {
  if (saveOfflineTimer) clearTimeout(saveOfflineTimer);
  saveOfflineTimer = null;
  if (stateSyncTimer) clearTimeout(stateSyncTimer);
  stateSyncTimer = null;
  pendingStateSync = null;
}
let diceRollTimer: ReturnType<typeof setTimeout> | null = null;
const aiRentTimers = new Map<string, ReturnType<typeof setTimeout>>();
const aiSkippedRents = new Set<string>();

function clearAIRentTimers() {
  for (const t of aiRentTimers.values()) {
    clearTimeout(t);
  }
  aiRentTimers.clear();
  aiSkippedRents.clear();
}

function clearDiceRollTimer() {
  if (diceRollTimer) {
    clearTimeout(diceRollTimer);
    diceRollTimer = null;
  }
}

export function pickAvailablePlayerColor(usedColors: Array<string | undefined>): string {
  const taken = new Set(
    usedColors.filter((c): c is string => Boolean(c)).map((c) => c.toLowerCase())
  );
  const found = PLAYER_COLOR_CATALOG.find((c) => !taken.has(c.hex.toLowerCase()));
  return found ? found.hex : DEFAULT_PLAYER_COLORS[taken.size % DEFAULT_PLAYER_COLORS.length];
}

function clearAITimer() {
  if (aiTimer) {
    clearTimeout(aiTimer);
    aiTimer = null;
  }
  if (aiTradeTimer) {
    clearTimeout(aiTradeTimer);
    aiTradeTimer = null;
  }
}

function toExtendedState(state: GameState): GameStateExtended {
  return {
    ...state,
    optimisticState: null,
  };
}

function formatFriendlyMoveError(rawMessage: string | undefined, state: GameState): string {
  let msg = rawMessage?.trim() || 'Action cannot be completed right now.';
  for (const p of state.players) {
    if (p.id && msg.includes(p.id)) {
      msg = msg.split(p.id).join(p.name);
    }
  }
  for (const prop of state.board) {
    if (prop.id && msg.includes(prop.id)) {
      msg = msg.split(prop.id).join(prop.name);
    }
  }
  return msg.replace(/\bPlayer\s+([A-Z])/g, '$1');
}

function getAISpeedConfig(): { turnMult: number; auctionMs: number; tradeMs: number } {
  const speed =
    typeof localStorage !== 'undefined' ? localStorage.getItem('greedstreet_ai_speed') || 'slowest' : 'slowest';
  if (speed === 'fast') {
    return { turnMult: 0.45, auctionMs: 320, tradeMs: 420 };
  }
  if (speed === 'medium') {
    return { turnMult: 1.15, auctionMs: 750, tradeMs: 950 };
  }
  if (speed === 'slow') {
    return { turnMult: 2.0, auctionMs: 1250, tradeMs: 1450 };
  }
  // Default: 'slowest' — comfortable relaxed pace so every AI move & bid is easy to follow
  return { turnMult: 2.9, auctionMs: 1850, tradeMs: 2100 };
}

function getPossibleActions(state: GameState, player: Player): string[] {
  const actions: string[] = [];
  const inDebt = Boolean(
    state.activeDebt &&
    state.activeDebt.debtorId === player.id &&
    state.activeDebt.status === 'active' &&
    state.activeDebt.remainingAmount > 0
  );

  switch (state.phase) {
    case GamePhase.PLAYING:
      if (!state.diceRoll && !inDebt) {
        actions.push('rollDice');
      }
      if (player.inJail && !inDebt) {
        if (player.getOutOfJailFreeCards > 0) actions.push('useGOOJF');
        if (player.money >= state.rulesConfig.bailAmount) actions.push('payBail');
      }
      actions.push('manageProperties');
      if (state.rulesConfig.allowTrading && (!player.inJail || state.rulesConfig.allowTradingWhileInJail)) {
        actions.push('proposeTrade');
      }
      if (state.diceRoll && !inDebt) {
        actions.push('endTurn');
      }
      break;
    case GamePhase.TURN_END:
      if (!inDebt) {
        actions.push('endTurn');
      }
      actions.push('manageProperties');
      if (state.rulesConfig.allowTrading && (!player.inJail || state.rulesConfig.allowTradingWhileInJail)) {
        actions.push('proposeTrade');
      }
      break;
    case GamePhase.AUCTION:
      actions.push('bid');
      actions.push('pass');
      break;
    case GamePhase.TRADING:
      if (!state.diceRoll && !inDebt) {
        actions.push('rollDice');
      }
      if (state.diceRoll && !inDebt) {
        actions.push('endTurn');
      }
      actions.push('manageProperties');
      if (state.rulesConfig.allowTrading && (!player.inJail || state.rulesConfig.allowTradingWhileInJail)) {
        actions.push('proposeTrade');
      }
      actions.push('acceptTrade');
      actions.push('rejectTrade');
      break;
    case GamePhase.JAIL_DECISION:
      if (player.getOutOfJailFreeCards > 0) actions.push('useGOOJF');
      if (player.money >= state.rulesConfig.bailAmount) actions.push('payBail');
      actions.push('manageProperties');
      if (state.rulesConfig.allowTrading && (!player.inJail || state.rulesConfig.allowTradingWhileInJail)) {
        actions.push('proposeTrade');
      }
      break;
  }

  return actions;
}

function buildPlayers(
  configs: LocalPlayerConfig[],
  startingMoney: number
): Player[] {
  return configs.map((cfg, index) => ({
    id: generateUUID(),
    name: cfg.name.trim() || `Player ${index + 1}`,
    color: cfg.color || DEFAULT_PLAYER_COLORS[index % DEFAULT_PLAYER_COLORS.length],
    money: startingMoney,
    netWorth: startingMoney,
    properties: [],
    position: 0,
    inJail: false,
    jailTurns: 0,
    getOutOfJailFreeCards: 0,
    isAI: cfg.isAI,
    aiDifficulty: cfg.aiDifficulty,
    clientId: cfg.clientId,
    avatarUrl: cfg.avatarUrl,
    avatarVersion: cfg.avatarVersion ?? (cfg.avatarUrl ? 1 : 0),
    avatarCleared: cfg.avatarCleared,
    isBankrupt: false,
    isConnected: true,
    playerIndex: index,
  }));
}

export function createLocalMatchState(
  playerConfigs: LocalPlayerConfig[],
  rulesOverrides?: Partial<RulesConfig>,
): GameState {
  const rulesConfig = { ...DEFAULT_RULES_CONFIG, ...rulesOverrides };
  const players = buildPlayers(playerConfigs, rulesConfig.startingMoney);
  const state = createInitialGameState(generateUUID(), undefined, players, rulesConfig);
  state.phase = GamePhase.PLAYING;
  state.turn = 1;
  state.hostClientId = TAB_CLIENT_ID;
  state.hostPlayerId = (players.find((p) => p.clientId === TAB_CLIENT_ID) ??
    players.find((p) => !p.isAI) ?? players[0])?.id;
  return state;
}

export const useGameStore = create<GameStore>((set, get) => {
  const syncFromEngine = (engine: GameEngine, broadcast = true) => {
    const state = engine.getState() as GameState;
    const activePlayer = state.players[state.currentPlayerIndex] || state.players[0];
    const activePlayerId = activePlayer?.id ?? null;

    // In local pass-and-play + AI mode, the active human player controls the UI.
    // In a cross-device P2P friend room, only the device matching activePlayer.clientId controls the turn,
    // and clients outside the seated roster become read-only Spectators.
    const activeRoomCode = get().activeRoomCode;
    const seatedWithClientIds = state.players.some((p) => !p.isAI && Boolean(p.clientId));
    const localPlayerMatch = state.players.find(
      (p) => !p.isAI && p.clientId === TAB_CLIENT_ID
    );
    const isExplicitSpectator =
      get().isSpectator ||
      Boolean(state.spectators?.some((s) => s.clientId === TAB_CLIENT_ID)) ||
      Boolean(
        activeRoomCode &&
        seatedWithClientIds &&
        !localPlayerMatch
      );
    const viewerRole: 'player' | 'spectator' = isExplicitSpectator ? 'spectator' : 'player';

    const isHumanTurn = Boolean(
      !isExplicitSpectator &&
      activePlayer &&
      !activePlayer.isAI &&
      state.phase !== GamePhase.GAME_OVER &&
      (!activeRoomCode || !activePlayer.clientId || activePlayer.clientId === TAB_CLIENT_ID)
    );
    const inAuction = state.phase === GamePhase.AUCTION && Boolean(state.activeAuction);
    const prevAuctionId = get().activeAuction?.id ?? get().gameState?.activeAuction?.id;
    const isSameAuction = inAuction && prevAuctionId === state.activeAuction?.id;
    const enginePassed = state.activeAuction?.passedPlayerIds ?? [];
    const mergedPassed = inAuction
      ? Array.from(
        new Set([
          ...enginePassed,
          ...(isSameAuction ? get().auctionPassedPlayerIds : []),
        ])
      )
      : [];
    const auctionProp = inAuction
      ? state.board.find((p) => p.id === state.activeAuction!.propertyId)
      : undefined;
    const cannotAffordOutright =
      Boolean(inAuction && auctionProp && activePlayer && activePlayer.money < auctionProp.price);
    const openBidding = Boolean(
      inAuction &&
      (state.activeAuction?.isOpenBidding ||
        (state.activeAuction?.currentBid ?? 0) > 0 ||
        (isSameAuction && get().auctionOpenBidding) ||
        cannotAffordOutright)
    );

    const auctionKey =
      inAuction && state.activeAuction
        ? `${state.activeAuction.id}:${openBidding ? 'open' : 'buy'}`
        : null;
    const isMinimizedByUser = Boolean(auctionKey && get().minimizedAuctionKey === auctionKey);

    if (!state.diceRoll) {
      clearDiceRollTimer();
    }

    const pendingTrades =
      state.pendingTrades && state.pendingTrades.length > 0
        ? state.pendingTrades
        : state.activeTrade && state.activeTrade.status === 'pending'
          ? [state.activeTrade]
          : [];
    const dismissedTradeIds = new Set(get().dismissedTradePopupIds);
    const relevantIncomingTrade =
      pendingTrades.find((t) => {
        if (t.status !== 'pending' || dismissedTradeIds.has(t.id)) return false;
        const target = state.players.find((p) => p.id === t.toPlayerId);
        if (!target || target.isAI || target.isBankrupt) return false;
        if (activeRoomCode && target.clientId !== TAB_CLIENT_ID) return false;
        return !isExplicitSpectator;
      }) ?? null;
    const resolvedFocusedTrade = relevantIncomingTrade ??
      (get().focusedTradeId
        ? pendingTrades.find((t) => t.id === get().focusedTradeId)
        : undefined) ??
      state.activeTrade ??
      pendingTrades[0] ??
      null;

    const curTransport = get().roomTransportStatus;
    const derivedTransport = getRoomTransportStatus(activeRoomCode);
    const preservedTransport =
      activeRoomCode &&
        (curTransport === 'host_offline' ||
          curTransport === 'recovering' ||
          curTransport === 'room_ended') &&
        derivedTransport === 'connected'
        ? curTransport
        : derivedTransport;

    set({
      engine,
      gameState: toExtendedState(state),
      currentPlayerId: activePlayerId,
      isMyTurn: isHumanTurn,
      viewerRole,
      isSpectator: isExplicitSpectator,
      roomTransportStatus: preservedTransport,
      possibleActions:
        !isExplicitSpectator && activePlayer ? getPossibleActions(state, activePlayer) : [],
      lastDiceRoll: state.diceRoll ?? null,
      diceRolling: !state.diceRoll ? false : get().diceRolling,
      showAuctionModal: inAuction && !isMinimizedByUser ? (openBidding ? true : isHumanTurn) : false,
      activeAuction: state.activeAuction ?? null,
      minimizedAuctionKey: inAuction ? get().minimizedAuctionKey : null,
      auctionOpenBidding: openBidding,
      auctionPassedPlayerIds: mergedPassed,
      showTradeModal: Boolean(relevantIncomingTrade),
      activeTrade: resolvedFocusedTrade,
      connectionError: null,
    });

    // Debounce IndexedDB writes so rapid multiplayer/auction actions stay fluid
    cancelPendingGameAutosave();
    saveOfflineTimer = setTimeout(() => {
      saveOfflineTimer = null;
      saveGameOffline(state.id, state).catch(() => { });
    }, 650);

    // Host-only coalesced state broadcast in room mode (collapses rapid bursts into latest snapshot)
    const roomCode = get().activeRoomCode;
    if (broadcast && roomCode && isLocalRoomHost(roomCode)) {
      pendingStateSync = { roomCode, state };
      if (!stateSyncTimer) {
        stateSyncTimer = setTimeout(() => {
          stateSyncTimer = null;
          const pending = pendingStateSync;
          pendingStateSync = null;
          if (!pending || get().activeRoomCode !== pending.roomCode) return;
          broadcastRoomMessage(pending.roomCode, {
            type: 'STATE_SYNC',
            gameState: pending.state,
            senderTabId: TAB_CLIENT_ID,
          });
        }, 40);
      }
    }

    // Schedule AI turn / auction bidding / trade response if needed
    scheduleAIIfNeeded();
    scheduleAIRentCollectionIfNeeded();
  };

  const scheduleAIRentCollectionIfNeeded = () => {
    const { engine, activeRoomCode } = get();
    if (!engine) return;
    if (activeRoomCode && !isLocalRoomHost(activeRoomCode)) return;
    const state = engine.getState() as GameState;
    if (state.phase === GamePhase.GAME_OVER) {
      clearAIRentTimers();
      return;
    }

    const candidates = [
      ...(state.rentEvents ?? []),
      ...(state.lastRentEvent &&
        !(state.rentEvents ?? []).some((r) => r.id === state.lastRentEvent!.id)
        ? [state.lastRentEvent]
        : []),
    ];
    for (const r of candidates) {
      if (r.collected || r.expired) {
        const existing = aiRentTimers.get(r.id);
        if (existing) {
          clearTimeout(existing);
          aiRentTimers.delete(r.id);
        }
        continue;
      }
      if (aiRentTimers.has(r.id) || aiSkippedRents.has(r.id)) continue;
      const aiOwner = state.players.find((p) => p.id === r.ownerId);
      if (!aiOwner || !aiOwner.isAI || aiOwner.isBankrupt) continue;

      const decision = evaluateAIRentCollection(
        state,
        aiOwner,
        r,
        getAISpeedConfig().turnMult * 0.55
      );
      if (!decision.collect) {
        aiSkippedRents.add(r.id);
        continue;
      }

      const attemptCollect = () => {
        const store = get();
        const latestState = store.engine?.getState() as GameState | undefined;
        if (!latestState || latestState.phase === GamePhase.GAME_OVER) {
          aiRentTimers.delete(r.id);
          return;
        }
        const liveEv =
          latestState.rentEvents?.find((ev) => ev.id === r.id) ?? latestState.lastRentEvent;
        if (!liveEv || liveEv.id !== r.id || liveEv.collected || liveEv.expired) {
          aiRentTimers.delete(r.id);
          return;
        }
        if (store.isMovePending) {
          const retryT = setTimeout(attemptCollect, 160);
          aiRentTimers.set(r.id, retryT);
          return;
        }
        aiRentTimers.delete(r.id);
        void store.collectRent(r.id);
      };

      const timer = setTimeout(attemptCollect, decision.delayMs);
      aiRentTimers.set(r.id, timer);
    }
  };

  const scheduleAIIfNeeded = () => {
    clearAITimer();
    const { engine, activeRoomCode } = get();
    if (!engine) return;
    // In a cross-device multiplayer room, only the host executes AI turns
    if (activeRoomCode && !isLocalRoomHost(activeRoomCode)) return;

    const state = engine.getState() as GameState;
    if (state.phase === GamePhase.GAME_OVER) return;

    // 1. Handle AI responding asynchronously to any pending TradeOffer targeting an AI player
    const aiTargetTrade = (
      state.pendingTrades && state.pendingTrades.length > 0
        ? state.pendingTrades
        : state.activeTrade
          ? [state.activeTrade]
          : []
    ).find((t) => {
      if (t.status !== 'pending') return false;
      const recip = state.players.find((p) => p.id === t.toPlayerId);
      return Boolean(recip && recip.isAI && !recip.isBankrupt);
    });

    if (aiTargetTrade) {
      aiTradeTimer = setTimeout(async () => {
        const latestState = get().engine?.getState() as GameState | undefined;
        if (!latestState) return;
        const liveTrade =
          latestState.pendingTrades?.find((t) => t.id === aiTargetTrade.id && t.status === 'pending') ??
          (latestState.activeTrade?.id === aiTargetTrade.id ? latestState.activeTrade : undefined);
        if (!liveTrade || liveTrade.status !== 'pending') return;
        const aiRecip = latestState.players.find((p) => p.id === liveTrade.toPlayerId);
        if (!aiRecip || !aiRecip.isAI || aiRecip.isBankrupt) return;

        const evalRes = evaluateAITradeOffer(latestState, aiRecip, liveTrade);
        set({ aiTradeStatusMsg: evalRes.reason });

        if (evalRes.decision === 'accept') {
          await get().acceptTrade(liveTrade.id, aiRecip.id);
        } else if (evalRes.decision === 'counter') {
          await get().proposeTrade(evalRes.counterOffer, aiRecip.id);
        } else {
          await get().rejectTrade(liveTrade.id, aiRecip.id);
        }
      }, getAISpeedConfig().tradeMs);
    }

    // 2. Handle Open Live Auction Bidding (Human vs AI & AI vs AI fights!)
    if (
      state.phase === GamePhase.AUCTION &&
      state.activeAuction &&
      (get().auctionOpenBidding || state.activeAuction.currentBid > 0)
    ) {
      const passed = get().auctionPassedPlayerIds;
      const auction = state.activeAuction;
      const prop = state.board.find((p) => p.id === auction.propertyId);
      if (!prop) return;

      const eligibleAIs = state.players.filter(
        (p) =>
          p.isAI &&
          !p.isBankrupt &&
          p.id !== auction.currentBidderId &&
          !passed.includes(p.id) &&
          auction.bidders.includes(p.id)
      );

      if (eligibleAIs.length === 0) {
        // Check if any human bidder other than leader is still in
        const activeHumans = state.players.filter(
          (p) =>
            !p.isAI &&
            !p.isBankrupt &&
            p.id !== auction.currentBidderId &&
            !passed.includes(p.id) &&
            auction.bidders.includes(p.id)
        );
        if (activeHumans.length === 0) {
          aiTimer = setTimeout(() => get().passAuction(true), 500);
        }
        return;
      }

      const speedCfg = getAISpeedConfig();
      const randomDelay = speedCfg.auctionMs + Math.floor(Math.random() * 280);
      aiTimer = setTimeout(async () => {
        const latestState = get().engine?.getState() as GameState | undefined;
        if (!latestState || latestState.phase !== GamePhase.AUCTION || !latestState.activeAuction) return;
        const latestAuction = latestState.activeAuction;
        const latestPassed = get().auctionPassedPlayerIds;
        const candidates = latestState.players.filter(
          (p) =>
            p.isAI &&
            !p.isBankrupt &&
            p.id !== latestAuction.currentBidderId &&
            !latestPassed.includes(p.id) &&
            latestAuction.bidders.includes(p.id)
        );
        if (candidates.length === 0) return;

        // Pick a random eligible AI bidder for unpredictable bidding fights
        const chosenAI = candidates[Math.floor(Math.random() * candidates.length)];
        const bidDecision = evaluateAIAuctionBid(latestState, chosenAI, prop, latestAuction);

        if (bidDecision.action === 'bid') {
          await get().auctionBid(latestAuction.id, bidDecision.amount, chosenAI.id);
        } else {
          await get().passAuction(false, chosenAI.id);
        }
      }, randomDelay);
      return;
    }

    const activePlayer = state.players[state.currentPlayerIndex];
    if (!activePlayer || !activePlayer.isAI) return;

    // Wait until pawn hop animation finishes (~total * 85ms), scaled by AI Speed setting
    const speedCfg = getAISpeedConfig();
    const baseDelayMs = state.diceRoll
      ? Math.max(480, state.diceRoll.total * 85 + 220)
      : 520;
    const aiDelayMs = Math.round(baseDelayMs * speedCfg.turnMult);

    aiTimer = setTimeout(async () => {
      const latestEngine = get().engine;
      if (!latestEngine) return;
      const latestState = latestEngine.getState() as GameState;
      const latestAI = latestState.players[latestState.currentPlayerIndex];
      if (!latestAI || !latestAI.isAI) return;

      const decision = decideAIMove(latestState, latestAI);
      if (!decision) return;

      switch (decision.type) {
        case 'rollDice':
          await get().rollDice();
          break;
        case 'buyProperty':
          if (decision.propertyId) await get().buyProperty(decision.propertyId);
          break;
        case 'startAuction':
          get().startOpenAuction();
          break;
        case 'passAuction':
          await get().passAuction(true);
          break;
        case 'buildHouse':
          if (decision.propertyId) await get().buildHouse(decision.propertyId);
          break;
        case 'sellHouse':
          if (decision.propertyId) await get().sellHouse(decision.propertyId);
          break;
        case 'mortgageProperty':
          if (decision.propertyId) await get().mortgageProperty(decision.propertyId);
          break;
        case 'unmortgageProperty':
          if (decision.propertyId) await get().unmortgageProperty(decision.propertyId);
          break;
        case 'payJailBail':
          await get().payJailBail();
          break;
        case 'useGOOJF':
          await get().useGetOutOfJailFree();
          break;
        case 'acceptTrade':
          if (decision.tradeId) await get().acceptTrade(decision.tradeId, latestAI.id);
          break;
        case 'rejectTrade':
          if (decision.tradeId) await get().rejectTrade(decision.tradeId, latestAI.id);
          break;
        case 'proposeTrade':
        case 'counterTrade':
          if (decision.tradeData) await get().proposeTrade(decision.tradeData, latestAI.id);
          break;
        case 'endTurn':
          await get().endTurn();
          break;
        case 'declareBankruptcy':
          await get().declareBankruptcy();
          break;
      }
    }, aiDelayMs);
  };

  return {
    engine: null,
    isConnected: true,
    connectionError: null,

    currentGameId: null,
    gameState: null,
    currentPlayerId: null,
    isMyTurn: false,
    possibleActions: [],

    selectedPropertyId: null,
    showPropertyDetail: false,
    showTradeModal: false,
    activeTrade: null,
    focusedTradeId: null,
    dismissedTradePopupIds: [],
    showAuctionModal: false,
    activeAuction: null,
    minimizedAuctionKey: null,
    auctionOpenBidding: false,
    auctionPassedPlayerIds: [],
    aiTradeStatusMsg: null,
    activeRoomCode: null,
    viewerRole: 'player',
    isSpectator: false,
    roomTransportStatus: 'local',
    actionLockReason: null,
    diceRolling: false,
    isMovePending: false,
    lastDiceRoll: null,

    setActiveRoomCode: (code: string | null) => {
      const { engine } = get();
      if (!engine) {
        set({
          activeRoomCode: code,
          roomTransportStatus: getRoomTransportStatus(code),
        });
        return;
      }
      const state = engine.getState() as GameState;
      const activePlayer = state.players[state.currentPlayerIndex] || state.players[0];
      const seatedWithClientIds = state.players.some((p) => !p.isAI && Boolean(p.clientId));
      const localPlayerMatch = state.players.find(
        (p) => !p.isAI && p.clientId === TAB_CLIENT_ID
      );
      const isExplicitSpectator =
        get().isSpectator ||
        Boolean(state.spectators?.some((s) => s.clientId === TAB_CLIENT_ID)) ||
        Boolean(
          code &&
          seatedWithClientIds &&
          !localPlayerMatch
        );
      const isHumanTurn = Boolean(
        !isExplicitSpectator &&
        activePlayer &&
        !activePlayer.isAI &&
        state.phase !== GamePhase.GAME_OVER &&
        (!code || !activePlayer.clientId || activePlayer.clientId === TAB_CLIENT_ID)
      );
      set({
        activeRoomCode: code,
        isMyTurn: isHumanTurn,
        viewerRole: isExplicitSpectator ? 'spectator' : 'player',
        isSpectator: isExplicitSpectator,
        roomTransportStatus: getRoomTransportStatus(code),
      });
    },

    setSpectatorMode: (spectator: boolean) => {
      const { engine } = get();
      set({
        isSpectator: spectator,
        viewerRole: spectator ? 'spectator' : 'player',
      });
      if (engine) {
        syncFromEngine(engine, false);
      }
    },

    setRoomTransportStatus: (status) => {
      if (get().roomTransportStatus !== status) set({ roomTransportStatus: status });
    },

    registerSpectator: (spectator: SpectatorMember) => {
      const { engine, activeRoomCode } = get();
      if (!engine) return;
      if (activeRoomCode && !isLocalRoomHost(activeRoomCode)) return;
      const curState = engine.getState() as GameState;
      if (curState.players.some((p) => !p.isAI && p.clientId && p.clientId === spectator.clientId)) {
        return;
      }
      if (
        curState.spectators?.some(
          (s) => s.id === spectator.id || (spectator.clientId && s.clientId === spectator.clientId)
        )
      ) {
        return;
      }
      const nextState: GameState = cloneGameState(curState);
      if (!nextState.spectators) nextState.spectators = [];
      nextState.spectators.push(spectator);
      nextState.stateVersion = (nextState.stateVersion ?? 0) + 1;
      syncFromEngine(new GameEngine(nextState));
    },

    removeSpectator: (spectatorId: string) => {
      const { engine, activeRoomCode } = get();
      if (!engine) return;
      if (activeRoomCode && !isLocalRoomHost(activeRoomCode)) return;
      const curState = engine.getState() as GameState;
      if (!curState.spectators?.some((s) => s.id === spectatorId || s.clientId === spectatorId)) {
        return;
      }
      const nextState: GameState = cloneGameState(curState);
      nextState.spectators = (nextState.spectators ?? []).filter(
        (s) => s.id !== spectatorId && s.clientId !== spectatorId
      );
      nextState.stateVersion = (nextState.stateVersion ?? 0) + 1;
      syncFromEngine(new GameEngine(nextState));
    },

    applyAvatarSync: (playerId, avatarVersion, avatarUrl, senderClientId, avatarCleared) => {
      const { engine, activeRoomCode } = get();
      if (!engine) return;
      const state = engine.getState() as GameState;
      const target = state.players.find((p) => p.id === playerId);
      if (!target) return;
      const trustedHost =
        state.hostClientId ||
        (activeRoomCode ? loadRoomMeta(activeRoomCode)?.hostClientId : undefined);
      if (senderClientId) {
        const isOwner = Boolean(target.clientId && target.clientId === senderClientId);
        const isHostSender = Boolean(trustedHost && trustedHost === senderClientId);
        if (!isOwner && !isHostSender) return;
      }
      // Reject duplicate or stale avatar revisions monotonically
      if ((target.avatarVersion ?? 0) >= avatarVersion) return;

      const isCleared = Boolean(avatarCleared || !avatarUrl);
      cachePlayerAvatar(playerId, avatarVersion, isCleared ? null : avatarUrl);
      // Lightweight shallow copy preserves turn/board/financial state without cloning 40 tiles
      const nextState: GameState = {
        ...state,
        players: state.players.map((p) =>
          p.id === playerId
            ? {
              ...p,
              avatarVersion,
              avatarUrl: isCleared ? null : avatarUrl || null,
              avatarCleared: isCleared,
            }
            : p
        ),
      };
      syncFromEngine(new GameEngine(nextState), false);
    },

    updatePlayerProfile: (playerId, patch, fromRemote = false, senderClientId) => {
      const { engine, activeRoomCode } = get();
      if (!engine) return;
      const state = engine.getState() as GameState;
      const target = state.players.find((p) => p.id === playerId);
      if (!target) return;
      if (!fromRemote) {
        if (get().isSpectator) return;
        if (
          target.clientId &&
          target.clientId !== TAB_CLIENT_ID &&
          !isLocalRoomHost(activeRoomCode || '')
        ) {
          return;
        }
      } else if (senderClientId) {
        const trustedHost =
          state.hostClientId ||
          (activeRoomCode ? loadRoomMeta(activeRoomCode)?.hostClientId : undefined);
        const isOwner = Boolean(target.clientId && target.clientId === senderClientId);
        const isHostSender = Boolean(trustedHost && trustedHost === senderClientId);
        if (!isOwner && !isHostSender) return;
      }

      const currentVer = target.avatarVersion ?? 0;
      const staleAvatar = fromRemote && typeof patch.avatarVersion === 'number' && patch.avatarVersion <= currentVer;
      const hasAvatarMutation = !staleAvatar && (patch.avatarCleared === true || patch.avatarUrl !== undefined);
      if (!hasAvatarMutation && !patch.name?.trim()) return;

      const isCleared = Boolean(
        patch.avatarCleared || patch.avatarUrl === null || patch.avatarUrl === ''
      );
      let nextVersion = currentVer;
      let nextAvatarUrl = target.avatarUrl;

      if (hasAvatarMutation) {
        nextVersion =
          typeof patch.avatarVersion === 'number' && patch.avatarVersion > currentVer
            ? patch.avatarVersion
            : currentVer + 1;
        nextAvatarUrl = isCleared ? null : patch.avatarUrl || null;
        cachePlayerAvatar(playerId, nextVersion, nextAvatarUrl);
      }

      const cleanName =
        typeof patch.name === 'string' && patch.name.trim()
          ? patch.name.trim().slice(0, 28)
          : target.name;

      const nextState: GameState = {
        ...state,
        players: state.players.map((p) =>
          p.id === playerId
            ? {
              ...p,
              name: cleanName,
              avatarVersion: nextVersion,
              avatarUrl: nextAvatarUrl,
              avatarCleared: hasAvatarMutation ? isCleared : p.avatarCleared,
            }
            : p
        ),
      };
      syncFromEngine(new GameEngine(nextState), false);
      if (!fromRemote && activeRoomCode) {
        if (patch.name?.trim()) {
          broadcastRoomMessage(activeRoomCode, {
            type: 'PROFILE_UPDATE',
            senderClientId: TAB_CLIENT_ID,
            playerId,
            name: cleanName,
          });
        }
        if (hasAvatarMutation) {
          broadcastRoomMessage(activeRoomCode, {
            type: 'AVATAR_SYNC',
            senderClientId: TAB_CLIENT_ID,
            playerId,
            avatarVersion: nextVersion,
            avatarUrl: isCleared ? null : patch.avatarUrl ?? null,
            avatarCleared: isCleared,
          });
        }
      }
    },

    applyRemoteGameState: (remoteState: GameState, senderClientId?: string) => {
      const localState = get().gameState;
      const activeRoomCode = get().activeRoomCode;
      if (get().roomTransportStatus === 'room_ended') {
        return;
      }
      const trustedHostId =
        localState?.hostClientId ||
        (activeRoomCode ? loadRoomMeta(activeRoomCode)?.hostClientId : undefined);
      if (senderClientId && trustedHostId && senderClientId !== trustedHostId) {
        set({
          connectionError: 'Ignored unauthorized state snapshot from non-host peer.',
        });
        return;
      }
      if (
        localState?.hostClientId &&
        remoteState.hostClientId &&
        remoteState.hostClientId !== localState.hostClientId
      ) {
        set({
          connectionError: 'Conflicting host snapshot ignored.',
        });
        return;
      }
      if (localState && localState.id === remoteState.id) {
        const localVer = localState.stateVersion;
        const remoteVer = remoteState.stateVersion;
        // Strictly reject older monotonic versions
        if (typeof remoteVer === 'number' && typeof localVer === 'number') {
          if (remoteVer < localVer) return;
          if (
            remoteVer === localVer &&
            remoteState.phase === localState.phase &&
            (remoteState.moveLog?.length ?? 0) <= (localState.moveLog?.length ?? 0) &&
            (remoteState.activeAuction?.currentBid ?? 0) <= (localState.activeAuction?.currentBid ?? 0) &&
            Boolean(remoteState.activeAuction?.isOpenBidding) ===
            Boolean(localState.activeAuction?.isOpenBidding) &&
            (remoteState.activeAuction?.passedPlayerIds?.length ?? 0) <=
            (localState.activeAuction?.passedPlayerIds?.length ?? 0) &&
            Boolean(remoteState.activeAuction) === Boolean(localState.activeAuction) &&
            Boolean(remoteState.activeTrade) === Boolean(localState.activeTrade)
          ) {
            return;
          }
        }
        if (remoteState.turn < localState.turn) return;
        const localAuction = localState.activeAuction;
        const remoteAuction = remoteState.activeAuction;
        if (
          localAuction &&
          remoteAuction &&
          localAuction.id === remoteAuction.id &&
          remoteAuction.currentBid < localAuction.currentBid
        ) {
          return;
        }
        if (
          typeof remoteVer !== 'number' &&
          remoteState.turn === localState.turn &&
          (remoteState.moveLog?.length ?? 0) < (localState.moveLog?.length ?? 0) &&
          !(remoteAuction?.isOpenBidding && !localAuction?.isOpenBidding)
        ) {
          return;
        }
      }
      const localPlayers = localState?.players ?? [];
      const mergedRemote: GameState = hydrateAvatarsFromCache(
        cloneGameState(remoteState),
        localPlayers
      );
      const updatedEngine = new GameEngine(mergedRemote);
      if (
        !localState ||
        remoteState.currentPlayerIndex !== localState.currentPlayerIndex ||
        remoteState.turn !== localState.turn ||
        !remoteState.diceRoll
      ) {
        clearDiceRollTimer();
        set({
          currentGameId: remoteState.id,
          diceRolling: false,
          isMovePending: false,
          actionLockReason: null,
        });
      } else {
        set({
          currentGameId: remoteState.id,
          isMovePending: false,
          actionLockReason: null,
        });
      }
      syncFromEngine(updatedEngine, false);
    },

    startLocalGame: async (playerConfigs, rulesOverrides) => {
      const state = createLocalMatchState(playerConfigs, rulesOverrides);
      get().adoptOnlineMatch(state);
      return state.id;
    },

    adoptOnlineMatch: (initialState) => {
      clearAITimer();
      clearAIRentTimers();
      clearDiceRollTimer();
      const engine = new GameEngine(initialState);
      set({
        currentGameId: initialState.id,
        diceRolling: false,
        lastDiceRoll: null,
        minimizedAuctionKey: null,
        auctionOpenBidding: false,
        auctionPassedPlayerIds: [],
        dismissedTradePopupIds: [],
        focusedTradeId: null,
        viewerRole: 'player',
        isSpectator: false,
        aiTradeStatusMsg: null,
      });
      syncFromEngine(engine);
      void saveGameOffline(initialState.id, initialState).catch((error) =>
        console.warn('Unable to write the initial game save', error)
      );
    },

    joinGame: async (gameId: UUID, online = false) => {
      const { engine, currentGameId } = get();
      if (engine && currentGameId === gameId) {
        syncFromEngine(engine);
        return;
      }

      // Try restoring from IndexedDB
      const saved = await getGameOffline(gameId).catch(() => null);
      if (get().currentGameId === gameId && get().engine) return;
      if (saved?.gameState) {
        const restoredEngine = new GameEngine(saved.gameState as GameState);
        set({ currentGameId: gameId });
        syncFromEngine(restoredEngine);
        return;
      }

      if (online) return;

      // Fallback: start a quick 2-player local game (You vs AI)
      const fallbackHuman =
        useAuthStore.getState().user?.username?.trim() ||
        (typeof localStorage !== 'undefined' && localStorage.getItem('greedstreet_player_name')?.trim()) ||
        pickFunnyPlayerName();
      const players = buildPlayers(
        [
          { name: fallbackHuman, isAI: false },
          { name: pickRandomAIName([fallbackHuman]), isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
        ],
        DEFAULT_RULES_CONFIG.startingMoney
      );
      const initialState = createInitialGameState(gameId, undefined, players, DEFAULT_RULES_CONFIG);
      initialState.phase = GamePhase.PLAYING;
      initialState.turn = 1;
      const newEngine = new GameEngine(initialState);
      set({ currentGameId: gameId });
      syncFromEngine(newEngine);
    },

    leaveGame: () => {
      clearAITimer();
      clearAIRentTimers();
      clearDiceRollTimer();
      set({
        engine: null,
        currentGameId: null,
        gameState: null,
        currentPlayerId: null,
        isMyTurn: false,
        possibleActions: [],
        selectedPropertyId: null,
        showPropertyDetail: false,
        showTradeModal: false,
        activeTrade: null,
        focusedTradeId: null,
        dismissedTradePopupIds: [],
        showAuctionModal: false,
        activeAuction: null,
        minimizedAuctionKey: null,
        auctionOpenBidding: false,
        auctionPassedPlayerIds: [],
        aiTradeStatusMsg: null,
        activeRoomCode: null,
        viewerRole: 'player',
        isSpectator: false,
        roomTransportStatus: 'local',
        actionLockReason: null,
        diceRolling: false,
        isMovePending: false,
        lastDiceRoll: null,
      });
    },

    makeMove: async (move): Promise<MoveActionResult> => {
      const { engine, isMovePending, isSpectator, activeRoomCode } = get();
      if (!engine) {
        return {
          status: 'rejected',
          error: 'Game not initialized',
          reasonCode: 'GAME_NOT_INITIALIZED',
        };
      }
      const curState = engine.getState() as GameState;
      if (isSpectator || curState.spectators?.some((s) => s.id === move.playerId)) {
        const spectatorError = 'Spectators have read-only access and cannot perform game actions.';
        set({ connectionError: spectatorError });
        return {
          status: 'rejected',
          error: spectatorError,
          reasonCode: 'SPECTATOR_FORBIDDEN',
        };
      }
      if (isMovePending) {
        return {
          status: 'busy',
          error: 'Another action is currently processing. Please wait a moment.',
          reasonCode: 'MOVE_PENDING',
        };
      }

      const requestId = move.actionId || move.id || generateUUID();
      set({ isMovePending: true, actionLockReason: move.action });
      try {
        const rawData =
          move.data && typeof move.data === 'object' ? (move.data as Record<string, unknown>) : {};
        const enrichedMove = {
          ...move,
          id: requestId,
          actionId: requestId,
          timestamp: Date.now(),
          data: {
            ...rawData,
            idempotencyKey:
              typeof rawData.idempotencyKey === 'string'
                ? rawData.idempotencyKey
                : `${move.action}:${move.playerId}:${curState.stateVersion ?? 0}`,
          },
        };

        // A disconnected guest must never fall back to mutating a local copy of the match.
        const isRemotePeer = Boolean(
          activeRoomCode && !isLocalRoomHost(activeRoomCode)
        );
        if (isRemotePeer) {
          const transportState = get().roomTransportStatus;
          if (
            transportState === 'host_offline' ||
            transportState === 'recovering' ||
            transportState === 'room_ended' ||
            transportState === 'connecting' ||
            transportState === 'reconnecting'
          ) {
            const errMsg =
              transportState === 'room_ended'
                ? 'Room was closed by host. Start or join another room.'
                : 'Host connection unavailable/recovering. Waiting for confirmed host state.';
            set({ diceRolling: false, connectionError: errMsg });
            return {
              status: 'rejected',
              error: errMsg,
              reasonCode:
                transportState === 'room_ended'
                  ? 'ROOM_ENDED'
                  : transportState === 'recovering' || transportState === 'connecting' || transportState === 'reconnecting'
                    ? 'HOST_RECOVERING'
                    : 'HOST_OFFLINE',
              requestId,
            };
          }
          const { result, gameState: confirmedState } = await sendRoomActionRequest(
            activeRoomCode!,
            enrichedMove,
            TAB_CLIENT_ID,
            6500,
            curState.stateVersion
          );
          if (result.status === 'committed' && confirmedState) {
            set({ roomTransportStatus: 'connected' });
            get().applyRemoteGameState(
              confirmedState,
              confirmedState.hostClientId || loadRoomMeta(activeRoomCode!)?.hostClientId
            );
            return {
              ...result,
              requestId,
              stateVersion: confirmedState.stateVersion,
            };
          }
          if (confirmedState) {
            get().applyRemoteGameState(
              confirmedState,
              confirmedState.hostClientId || loadRoomMeta(activeRoomCode!)?.hostClientId
            );
          }
          const errMsg = result.error || 'Action rejected by room host.';
          set({
            diceRolling: false,
            connectionError: errMsg,
            roomTransportStatus:
              result.reasonCode === 'HOST_TIMEOUT' ? 'host_offline' : get().roomTransportStatus,
          });
          return {
            status: 'rejected',
            error: errMsg,
            reasonCode: result.reasonCode || 'HOST_REJECTED',
            requestId,
          };
        }

        const nextState = engine.applyMove(enrichedMove);
        syncFromEngine(engine);
        return {
          status: 'committed',
          requestId,
          stateVersion: nextState.stateVersion,
        };
      } catch (err: any) {
        const state = engine.getState() as GameState;
        const actor = state.players.find((p) => p.id === move.playerId);
        // Never leave an AI turn frozen if a move is rejected
        if (actor?.isAI && move.action !== PlayerAction.DECLARE_BANKRUPTCY) {
          try {
            if (state.phase === GamePhase.AUCTION && state.activeAuction) {
              set({ isMovePending: false });
              return await get().passAuction(true, actor.id);
            }
            if (state.phase === GamePhase.TRADING && state.activeTrade) {
              set({ isMovePending: false });
              return await get().rejectTrade(state.activeTrade.id, actor.id);
            }
            const hasDebt = Boolean(
              state.activeDebt?.debtorId === actor.id &&
              state.activeDebt.status === 'active' &&
              state.activeDebt.remainingAmount > 0
            );
            const fallbackAction = hasDebt
              ? PlayerAction.DECLARE_BANKRUPTCY
              : PlayerAction.END_TURN;
            const recovered = engine.applyMove({
              playerId: actor.id,
              turn: state.turn,
              phase: state.phase,
              action: fallbackAction,
              data: {},
            });
            syncFromEngine(engine);
            return {
              status: 'committed',
              requestId,
              stateVersion: recovered.stateVersion,
            };
          } catch {
            // Last-resort recovery so AI never stalls
            try {
              const bankruptState = engine.applyMove({
                playerId: actor.id,
                turn: state.turn,
                phase: GamePhase.PLAYING,
                action: PlayerAction.DECLARE_BANKRUPTCY,
                data: {},
              });
              syncFromEngine(engine);
              return {
                status: 'committed',
                requestId,
                stateVersion: bankruptState.stateVersion,
              };
            } catch {
              // ignore
            }
          }
        }
        const stateAfterError = engine.getState() as GameState;
        if ((stateAfterError.stateVersion ?? 0) > (curState.stateVersion ?? 0)) {
          // e.g. TradeExpiredError archived expired trade(s) on engine state before throwing
          syncFromEngine(engine);
        }
        const friendlyErr = formatFriendlyMoveError(err?.message, stateAfterError);
        set({
          diceRolling: false,
          connectionError: friendlyErr,
        });
        return {
          status: 'rejected',
          error: friendlyErr,
          reasonCode: err?.code || 'MOVE_ERROR',
          requestId,
        };
      } finally {
        set({ isMovePending: false, actionLockReason: null });
      }
    },

    rollDice: async (useBonusRoll = false): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, engine, diceRolling, isMovePending, isSpectator, makeMove } = get();
      if (isSpectator) {
        return { status: 'rejected', error: 'Spectators cannot roll dice.', reasonCode: 'SPECTATOR_FORBIDDEN' };
      }
      if (!currentPlayerId || !gameState) {
        return { status: 'rejected', error: 'No active turn.', reasonCode: 'NO_ACTIVE_TURN' };
      }
      if (diceRolling || isMovePending) {
        return { status: 'busy', error: 'Roll already in progress.', reasonCode: 'MOVE_PENDING' };
      }
      const engineState = engine?.getState() as GameState | undefined;
      if (engineState?.diceRoll && !useBonusRoll) {
        return { status: 'rejected', error: 'Already rolled this turn.', reasonCode: 'ALREADY_ROLLED' };
      }
      clearDiceRollTimer();
      set({ diceRolling: true });
      const move = createRollDiceMove(currentPlayerId);
      move.turn = gameState.turn;
      move.data = {
        ...(move.data && typeof move.data === 'object' ? (move.data as Record<string, unknown>) : {}),
        ...(useBonusRoll ? { useBonusRoll: true } : {}),
        ...(engineState?.rollOpportunityId ? { rollOpportunityId: engineState.rollOpportunityId } : {}),
      };
      const result = await makeMove(move);
      diceRollTimer = setTimeout(() => {
        diceRollTimer = null;
        set({ diceRolling: false });
      }, 380);
      return result;
    },

    buyProperty: async (propertyId: UUID): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, isMovePending, makeMove } = get();
      if (!currentPlayerId || !gameState) {
        return { status: 'rejected', error: 'No active game.', reasonCode: 'NO_ACTIVE_GAME' };
      }
      if (isMovePending) {
        return { status: 'busy', error: 'Action in progress.', reasonCode: 'MOVE_PENDING' };
      }
      return makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.AUCTION,
        action: PlayerAction.BUY_PROPERTY,
        data: { propertyId },
      });
    },

    startOpenAuction: async (): Promise<MoveActionResult> => {
      const { engine, currentPlayerId, gameState, isMovePending, isSpectator, makeMove } = get();
      if (isSpectator) {
        return { status: 'rejected', error: 'Spectators cannot start auctions.', reasonCode: 'SPECTATOR_FORBIDDEN' };
      }
      if (!engine || !currentPlayerId || !gameState) {
        return { status: 'rejected', error: 'No active game.', reasonCode: 'NO_ACTIVE_GAME' };
      }
      if (isMovePending) {
        return { status: 'busy', error: 'Action in progress.', reasonCode: 'MOVE_PENDING' };
      }
      const state = engine.getState() as GameState;
      const activePlayer = state.players[state.currentPlayerIndex];
      const landedProp = activePlayer
        ? state.board.find((p) => p.boardPosition === activePlayer.position)
        : undefined;
      const canStartFromPlaying =
        state.phase === GamePhase.PLAYING &&
        Boolean(
          landedProp &&
          landedProp.ownerId === null &&
          landedProp.price > 0 &&
          state.declinedPropertyIdThisTurn !== landedProp.id
        );
      if (state.phase !== GamePhase.AUCTION && !canStartFromPlaying) {
        return { status: 'rejected', error: 'Property not eligible for auction.', reasonCode: 'INVALID_AUCTION' };
      }
      if (state.phase === GamePhase.AUCTION && !state.activeAuction) {
        return { status: 'rejected', error: 'No active auction.', reasonCode: 'INVALID_AUCTION' };
      }
      set({ auctionOpenBidding: true, auctionPassedPlayerIds: [], minimizedAuctionKey: null });
      return makeMove({
        playerId: currentPlayerId,
        turn: state.turn,
        phase: state.phase,
        action: PlayerAction.START_AUCTION,
        data: state.activeAuction ? { auctionId: state.activeAuction.id } : {},
      });
    },

    passAuction: async (forceFinalize = false, passerId?: UUID): Promise<MoveActionResult> => {
      const { engine, currentPlayerId, isMovePending, makeMove } = get();
      if (!engine) {
        return { status: 'rejected', error: 'Game not initialized.', reasonCode: 'NOT_INITIALIZED' };
      }
      if (isMovePending) {
        return { status: 'busy', error: 'Action in progress.', reasonCode: 'MOVE_PENDING' };
      }
      const currentState = engine.getState() as GameState;
      if (currentState.phase !== GamePhase.AUCTION || !currentState.activeAuction) {
        return { status: 'rejected', error: 'No active auction.', reasonCode: 'NO_AUCTION' };
      }

      const actorId = passerId || currentPlayerId;
      if (!actorId) {
        return { status: 'rejected', error: 'No player specified.', reasonCode: 'NO_PLAYER' };
      }

      return makeMove({
        playerId: actorId,
        turn: currentState.turn,
        phase: GamePhase.AUCTION,
        action: PlayerAction.PASS_AUCTION,
        data: {
          forceFinalize,
          auctionId: currentState.activeAuction.id,
        },
      });
    },

    auctionBid: async (auctionId: UUID, amount: number, bidderId?: UUID): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, auctionPassedPlayerIds, makeMove } = get();
      const actorId = bidderId || currentPlayerId;
      if (!actorId || !gameState) {
        return { status: 'rejected', error: 'No active auction.', reasonCode: 'NO_AUCTION' };
      }
      const auc = gameState.activeAuction;
      if (
        auc &&
        auc.id === auctionId &&
        (auctionPassedPlayerIds.includes(actorId) ||
          auc.passedPlayerIds?.includes(actorId) ||
          auc.currentBidderId === actorId)
      ) {
        return { status: 'rejected', error: 'Cannot bid on this auction right now.', reasonCode: 'INVALID_BID' };
      }
      set({ auctionOpenBidding: true });
      return makeMove({
        playerId: actorId,
        turn: gameState.turn,
        phase: GamePhase.AUCTION,
        action: PlayerAction.AUCTION_BID,
        data: { auctionId, amount },
      });
    },

    payJailBail: async (): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) {
        return { status: 'rejected', error: 'No active turn.', reasonCode: 'NO_ACTIVE_TURN' };
      }
      return makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.JAIL_DECISION,
        action: PlayerAction.PAY_JAIL_BAIL,
        data: {},
      });
    },

    useGetOutOfJailFree: async (): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) {
        return { status: 'rejected', error: 'No active turn.', reasonCode: 'NO_ACTIVE_TURN' };
      }
      return makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.JAIL_DECISION,
        action: PlayerAction.USE_GET_OUT_OF_JAIL_FREE,
        data: {},
      });
    },

    buildHouse: async (propertyId: UUID): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) {
        return { status: 'rejected', error: 'No active turn.', reasonCode: 'NO_ACTIVE_TURN' };
      }
      return makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.BUILD_HOUSE,
        data: { propertyId },
      });
    },

    sellHouse: async (propertyId: UUID): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) {
        return { status: 'rejected', error: 'No active turn.', reasonCode: 'NO_ACTIVE_TURN' };
      }
      return makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.SELL_HOUSE,
        data: { propertyId },
      });
    },

    mortgageProperty: async (propertyId: UUID): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) {
        return { status: 'rejected', error: 'No active turn.', reasonCode: 'NO_ACTIVE_TURN' };
      }
      return makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.MORTGAGE_PROPERTY,
        data: { propertyId },
      });
    },

    unmortgageProperty: async (propertyId: UUID): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) {
        return { status: 'rejected', error: 'No active turn.', reasonCode: 'NO_ACTIVE_TURN' };
      }
      return makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.UNMORTGAGE_PROPERTY,
        data: { propertyId },
      });
    },

    proposeTrade: async (trade, proposerId): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, makeMove } = get();
      const actorId = proposerId || currentPlayerId;
      if (!actorId || !gameState || actorId === trade.toPlayerId) {
        return { status: 'rejected', error: 'Invalid trade participant.', reasonCode: 'INVALID_TRADE' };
      }
      return makeMove({
        playerId: actorId,
        turn: gameState.turn,
        phase: GamePhase.TRADING,
        action: PlayerAction.PROPOSE_TRADE,
        data: trade,
      });
    },

    acceptTrade: async (tradeId: UUID, responderId?: UUID): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, makeMove } = get();
      const targetTrade =
        gameState?.pendingTrades?.find((t) => t.id === tradeId) ??
        (gameState?.activeTrade?.id === tradeId ? gameState.activeTrade : undefined);
      const actorId = responderId || targetTrade?.toPlayerId || currentPlayerId;
      if (!actorId || !gameState) {
        return { status: 'rejected', error: 'Trade not found.', reasonCode: 'TRADE_NOT_FOUND' };
      }
      return makeMove({
        playerId: actorId,
        turn: gameState.turn,
        phase: GamePhase.TRADING,
        action: PlayerAction.ACCEPT_TRADE,
        data: { tradeId },
      });
    },

    rejectTrade: async (tradeId: UUID, responderId?: UUID): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, activeRoomCode, makeMove } = get();
      const targetTrade =
        gameState?.pendingTrades?.find((t) => t.id === tradeId) ??
        (gameState?.activeTrade?.id === tradeId ? gameState.activeTrade : undefined);
      const localSeatId = activeRoomCode
        ? gameState?.players.find((p) => !p.isAI && p.clientId === TAB_CLIENT_ID)?.id
        : undefined;
      const actorId =
        responderId ||
        (localSeatId &&
          targetTrade &&
          (localSeatId === targetTrade.toPlayerId || localSeatId === targetTrade.fromPlayerId)
          ? localSeatId
          : undefined) ||
        targetTrade?.toPlayerId ||
        currentPlayerId;
      if (!actorId || !gameState) {
        return { status: 'rejected', error: 'Trade not found.', reasonCode: 'TRADE_NOT_FOUND' };
      }
      return makeMove({
        playerId: actorId,
        turn: gameState.turn,
        phase: GamePhase.TRADING,
        action: PlayerAction.REJECT_TRADE,
        data: { tradeId },
      });
    },

    expireTrade: async (tradeId?: UUID): Promise<MoveActionResult> => {
      const { engine, activeRoomCode, gameState, currentPlayerId, isSpectator, makeMove } = get();
      if (isSpectator) {
        return { status: 'rejected', error: 'Spectators cannot expire trades.', reasonCode: 'SPECTATOR_FORBIDDEN' };
      }
      if (!engine || !gameState) {
        return { status: 'rejected', error: 'Game not initialized.', reasonCode: 'NOT_INITIALIZED' };
      }
      const target = tradeId
        ? gameState.pendingTrades?.find((t) => t.id === tradeId)
        : gameState.pendingTrades?.find((t) => t.status === 'pending' && Date.now() > t.expiresAt);
      const actorId =
        (activeRoomCode && isLocalRoomHost(activeRoomCode) && gameState.hostPlayerId
          ? gameState.hostPlayerId
          : undefined) ||
        target?.fromPlayerId ||
        target?.toPlayerId ||
        currentPlayerId;
      if (!actorId) {
        return { status: 'rejected', error: 'No player available to expire trade.', reasonCode: 'NO_PLAYER' };
      }
      return makeMove({
        playerId: actorId,
        turn: gameState.turn,
        phase: gameState.phase,
        action: PlayerAction.EXPIRE_TRADE,
        data: tradeId ? { tradeId } : {},
      });
    },

    clearTradeStatus: () => set({ aiTradeStatusMsg: null }),

    endTurn: async (): Promise<MoveActionResult> => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) {
        return { status: 'rejected', error: 'No active turn.', reasonCode: 'NO_ACTIVE_TURN' };
      }
      return makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.END_TURN,
        data: {},
      });
    },

    collectRent: async (rentId?: string): Promise<MoveActionResult> => {
      const { engine, activeRoomCode, isSpectator, makeMove } = get();
      if (!engine) {
        return { status: 'rejected', error: 'Game not initialized.', reasonCode: 'NOT_INITIALIZED' };
      }
      if (isSpectator) {
        return { status: 'rejected', error: 'Spectators cannot collect rent.', reasonCode: 'SPECTATOR_FORBIDDEN' };
      }
      const state = engine.getState() as GameState;
      const rentEv =
        (rentId ? state.rentEvents?.find((r) => r.id === rentId) : undefined) ??
        state.lastRentEvent;
      if (!rentEv) {
        return { status: 'rejected', error: 'Rent claim not found.', reasonCode: 'RENT_NOT_FOUND' };
      }
      if (rentId && rentEv.id !== rentId) {
        return { status: 'rejected', error: 'Rent claim mismatch.', reasonCode: 'RENT_MISMATCH' };
      }
      if (rentEv.collected) {
        return { status: 'rejected', error: 'Rent has already been collected.', reasonCode: 'ALREADY_COLLECTED' };
      }
      if (rentEv.expired) {
        return { status: 'rejected', error: 'Rent collection window has expired.', reasonCode: 'RENT_EXPIRED' };
      }
      const owner = state.players.find((p) => p.id === rentEv.ownerId);
      if (!owner || owner.isBankrupt) {
        return { status: 'rejected', error: 'Property owner unavailable.', reasonCode: 'OWNER_UNAVAILABLE' };
      }
      if (
        activeRoomCode &&
        !owner.isAI &&
        owner.clientId &&
        owner.clientId !== TAB_CLIENT_ID
      ) {
        return {
          status: 'rejected',
          error: `Only ${owner.name} can collect this rent.`,
          reasonCode: 'UNAUTHORIZED_RENT_COLLECTOR',
        };
      }
      return makeMove({
        playerId: owner.id,
        turn: state.turn,
        phase: state.phase,
        action: PlayerAction.COLLECT_RENT,
        data: { rentId: rentEv.id },
      });
    },

    expireRent: async (rentId?: string): Promise<MoveActionResult> => {
      const { engine, activeRoomCode, makeMove } = get();
      if (!engine) {
        return { status: 'rejected', error: 'Game not initialized.', reasonCode: 'NOT_INITIALIZED' };
      }
      const state = engine.getState() as GameState;
      const rentEv =
        (rentId ? state.rentEvents?.find((r) => r.id === rentId) : undefined) ??
        state.lastRentEvent;
      if (!rentEv) {
        return { status: 'rejected', error: 'Rent claim not found.', reasonCode: 'RENT_NOT_FOUND' };
      }
      if (rentId && rentEv.id !== rentId) {
        return { status: 'rejected', error: 'Rent claim mismatch.', reasonCode: 'RENT_MISMATCH' };
      }
      if (rentEv.collected || rentEv.expired) {
        return { status: 'rejected', error: 'Rent already settled.', reasonCode: 'ALREADY_SETTLED' };
      }
      // In P2P room, only owner or host authority should submit EXPIRE_RENT
      const actorId =
        activeRoomCode && isLocalRoomHost(activeRoomCode) && state.hostPlayerId
          ? state.hostPlayerId
          : rentEv.ownerId;
      return makeMove({
        playerId: actorId,
        turn: state.turn,
        phase: state.phase,
        action: PlayerAction.EXPIRE_RENT,
        data: { rentId: rentEv.id },
      });
    },

    declareBankruptcy: async (
      targetPlayerId?: UUID,
      allowRemoteAFKKick = false
    ): Promise<MoveActionResult> => {
      const { engine, currentPlayerId, gameState, activeRoomCode, isSpectator, makeMove } = get();
      if (isSpectator && !allowRemoteAFKKick) {
        return { status: 'rejected', error: 'Spectators cannot declare bankruptcy.', reasonCode: 'SPECTATOR_FORBIDDEN' };
      }
      if (!engine || !currentPlayerId || !gameState) {
        return { status: 'rejected', error: 'No active game.', reasonCode: 'NO_ACTIVE_GAME' };
      }
      const targetId = targetPlayerId || currentPlayerId;
      const actor = gameState.players.find((p) => p.id === targetId);
      if (!actor || actor.isBankrupt) {
        return { status: 'rejected', error: 'Target player unavailable.', reasonCode: 'PLAYER_UNAVAILABLE' };
      }

      // Only the owning human device (or host for AI / AFK kick) can bankrupt a player
      if (
        activeRoomCode &&
        !actor.isAI &&
        actor.clientId &&
        actor.clientId !== TAB_CLIENT_ID &&
        !allowRemoteAFKKick
      ) {
        return {
          status: 'rejected',
          error: `Only ${actor.name} can declare their own bankruptcy.`,
          reasonCode: 'UNAUTHORIZED',
        };
      }

      if (targetId === currentPlayerId) {
        return makeMove({
          playerId: currentPlayerId,
          turn: gameState.turn,
          phase: GamePhase.PLAYING,
          action: PlayerAction.DECLARE_BANKRUPTCY,
          data: {},
        });
      }

      if (activeRoomCode && !isLocalRoomHost(activeRoomCode)) {
        return {
          status: 'rejected',
          error: 'Only host can execute off-turn/AFK bankruptcy recovery.',
          reasonCode: 'HOST_REQUIRED',
        };
      }

      // Off-turn self-bankruptcy or host AFK kick: archive invalidated trades, clean active auction, and advance
      const nextState: GameState = cloneGameState(engine.getState() as GameState);
      const target = nextState.players.find((p) => p.id === targetId);
      if (!target || target.isBankrupt) {
        return { status: 'rejected', error: 'Target player unavailable.', reasonCode: 'PLAYER_UNAVAILABLE' };
      }
      target.isBankrupt = true;
      for (const propId of target.properties) {
        const prop = nextState.board.find((p) => p.id === propId);
        if (prop) {
          prop.ownerId = null;
          prop.houses = 0;
          prop.isMortgaged = false;
        }
      }
      target.properties = [];
      target.money = 0;
      target.getOutOfJailFreeCards = 0;
      if (nextState.activeDebt?.debtorId === targetId) {
        nextState.activeDebt.status = 'bankrupt';
        nextState.activeDebt = undefined;
      }
      if (nextState.pendingDebts?.length) {
        nextState.pendingDebts = nextState.pendingDebts.filter((d) => d.debtorId !== targetId);
      }
      if (nextState.pendingTrades?.length) {
        const remaining: TradeOffer[] = [];
        for (const t of nextState.pendingTrades) {
          if (t.fromPlayerId === targetId || t.toPlayerId === targetId) {
            recordTradeHistory(nextState, {
              ...t,
              status: 'invalid',
              invalidReason: `${target.name} declared bankruptcy`,
              respondedAt: Date.now(),
            });
          } else {
            remaining.push(t);
          }
        }
        nextState.pendingTrades = remaining;
        nextState.activeTrade = remaining[0];
      }
      nextState.stateVersion = (nextState.stateVersion ?? 0) + 1;

      if (nextState.phase === GamePhase.AUCTION && nextState.activeAuction) {
        nextState.activeAuction.bidders = nextState.activeAuction.bidders.filter((id) => id !== targetId);
        if (nextState.activeAuction.currentBidderId === targetId) {
          nextState.activeAuction.currentBidderId = null;
          nextState.activeAuction.currentBid = 0;
        }
        if (nextState.activeAuction.bidders.length === 0) {
          nextState.activeAuction = undefined;
          nextState.phase = GamePhase.PLAYING;
        }
      }
      if (
        nextState.phase === GamePhase.TRADING &&
        nextState.activeTrade &&
        (nextState.activeTrade.fromPlayerId === targetId || nextState.activeTrade.toPlayerId === targetId)
      ) {
        nextState.activeTrade = undefined;
        nextState.phase = GamePhase.PLAYING;
      }

      const solvent = nextState.players.filter((p) => !p.isBankrupt);
      if (solvent.length <= 1) {
        nextState.phase = GamePhase.GAME_OVER;
        nextState.winnerId = solvent[0]?.id;
        nextState.endedAt = Date.now();
      } else if (nextState.players[nextState.currentPlayerIndex]?.isBankrupt) {
        let nextIdx = (nextState.currentPlayerIndex + 1) % nextState.players.length;
        while (nextState.players[nextIdx]?.isBankrupt) {
          nextIdx = (nextIdx + 1) % nextState.players.length;
        }
        nextState.currentPlayerIndex = nextIdx;
        nextState.phase = GamePhase.PLAYING;
        nextState.diceRoll = undefined;
      }
      const updatedEngine = new GameEngine(nextState);
      syncFromEngine(updatedEngine);
      return { status: 'committed', stateVersion: nextState.stateVersion };
    },

    selectProperty: (propertyId) => set({ selectedPropertyId: propertyId }),
    setShowPropertyDetail: (show) => set({ showPropertyDetail: show }),
    setShowTradeModal: (show, trade = null) =>
      set((state) => {
        if (!show) {
          const dismissedId = trade?.id ?? (state.showTradeModal ? state.activeTrade?.id : null);
          const nextDismissed = dismissedId
            ? Array.from(new Set([...state.dismissedTradePopupIds, dismissedId])).slice(-30)
            : state.dismissedTradePopupIds;
          return {
            showTradeModal: false,
            focusedTradeId: null,
            dismissedTradePopupIds: nextDismissed,
          };
        }
        const pendingList =
          state.gameState?.pendingTrades ?? (state.gameState?.activeTrade ? [state.gameState.activeTrade] : []);
        const nextTrade = trade ?? pendingList[0] ?? state.activeTrade ?? null;
        return {
          showTradeModal: true,
          focusedTradeId: nextTrade?.id ?? null,
          activeTrade: nextTrade,
        };
      }),
    setFocusedTradeId: (tradeId) =>
      set((state) => {
        const list = state.gameState?.pendingTrades ?? [];
        const found = tradeId ? list.find((t) => t.id === tradeId) ?? null : null;
        return {
          focusedTradeId: tradeId,
          activeTrade: found ?? state.activeTrade,
        };
      }),
    dismissTradePopup: (tradeId) =>
      set((state) => ({
        showTradeModal: false,
        focusedTradeId: state.focusedTradeId === tradeId ? null : state.focusedTradeId,
        dismissedTradePopupIds: Array.from(
          new Set([...state.dismissedTradePopupIds, tradeId])
        ).slice(-30),
      })),
    setShowAuctionModal: (show, auction = null) =>
      set((state) => {
        if (!show) {
          const curAuction = state.activeAuction ?? state.gameState?.activeAuction ?? null;
          const isOpen = Boolean(
            state.auctionOpenBidding || curAuction?.isOpenBidding || (curAuction?.currentBid ?? 0) > 0
          );
          return {
            showAuctionModal: false,
            activeAuction: curAuction,
            minimizedAuctionKey: curAuction ? `${curAuction.id}:${isOpen ? 'open' : 'buy'}` : state.minimizedAuctionKey,
          };
        }
        return {
          showAuctionModal: true,
          activeAuction: auction ?? state.activeAuction ?? state.gameState?.activeAuction ?? null,
          minimizedAuctionKey: null,
        };
      }),
    setDiceRolling: (rolling) => set({ diceRolling: rolling }),
    setLastDiceRoll: (roll) => set({ lastDiceRoll: roll }),
    clearError: () => set({ connectionError: null }),
  };
});
