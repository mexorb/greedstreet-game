import { create } from 'zustand';
import type {
  GameState,
  Player,
  Move,
  UUID,
  TradeOffer,
  Auction,
  RulesConfig,
} from '@monopoly/shared';
import {
  AIDifficulty,
  GamePhase,
  PlayerAction,
  DEFAULT_RULES_CONFIG,
  createInitialGameState,
  generateUUID,
} from '@monopoly/shared';
import { GameEngine, createRollDiceMove } from '@monopoly/game-engine';
import { saveGameOffline, getGameOffline } from '../services/storage';
import { useAuthStore } from './authStore';
import {
  TAB_CLIENT_ID,
  broadcastRoomMessage,
  isLocalRoomHost,
} from '../services/friendLobby';
import {
  decideAIMove,
  evaluateAIAuctionBid,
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
  pendingMoves: Move[];
  optimisticState: GameState | null;
}

export interface LocalPlayerConfig {
  name: string;
  isAI: boolean;
  aiDifficulty?: AIDifficulty;
  color?: string;
  clientId?: string;
  avatarUrl?: string;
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
  showAuctionModal: boolean;
  activeAuction: Auction | null;
  minimizedAuctionKey: string | null;
  auctionOpenBidding: boolean;
  auctionPassedPlayerIds: UUID[];
  aiTradeStatusMsg: string | null;
  activeRoomCode: string | null;
  diceRolling: boolean;
  lastDiceRoll: { die1: number; die2: number; total: number } | null;

  // Local Game Lifecycle
  setActiveRoomCode: (code: string | null) => void;
  applyRemoteGameState: (state: GameState) => void;
  startLocalGame: (
    players: LocalPlayerConfig[],
    rulesConfig?: Partial<RulesConfig>
  ) => Promise<UUID>;
  joinGame: (gameId: UUID) => Promise<void>;
  leaveGame: () => void;

  // Moves
  makeMove: (move: Omit<Move, 'id' | 'timestamp'>) => Promise<void>;
  rollDice: () => Promise<void>;
  buyProperty: (propertyId: UUID) => Promise<void>;
  startOpenAuction: () => void;
  passAuction: (forceFinalize?: boolean, passerId?: UUID) => Promise<void>;
  auctionBid: (auctionId: UUID, amount: number, bidderId?: UUID) => Promise<void>;
  payJailBail: () => Promise<void>;
  useGetOutOfJailFree: () => Promise<void>;
  buildHouse: (propertyId: UUID) => Promise<void>;
  sellHouse: (propertyId: UUID) => Promise<void>;
  mortgageProperty: (propertyId: UUID) => Promise<void>;
  unmortgageProperty: (propertyId: UUID) => Promise<void>;
  proposeTrade: (
    trade: Omit<TradeOffer, 'id' | 'status' | 'createdAt' | 'expiresAt'>,
    proposerId?: UUID
  ) => Promise<void>;
  acceptTrade: (tradeId: UUID, responderId?: UUID) => Promise<void>;
  rejectTrade: (tradeId: UUID, responderId?: UUID) => Promise<void>;
  clearTradeStatus: () => void;
  endTurn: () => Promise<void>;
  collectRent: (rentId?: string) => Promise<void>;
  expireRent: (rentId?: string) => Promise<void>;
  declareBankruptcy: (targetPlayerId?: UUID, allowRemoteAFKKick?: boolean) => Promise<void>;

  // UI Actions
  selectProperty: (propertyId: UUID | null) => void;
  setShowPropertyDetail: (show: boolean) => void;
  setShowTradeModal: (show: boolean, trade?: TradeOffer | null) => void;
  setShowAuctionModal: (show: boolean, auction?: Auction | null) => void;
  setDiceRolling: (rolling: boolean) => void;
  setLastDiceRoll: (
    roll: { die1: number; die2: number; isDouble: boolean; total: number } | null
  ) => void;
  clearError: () => void;
}

let aiTimer: ReturnType<typeof setTimeout> | null = null;
let saveOfflineTimer: ReturnType<typeof setTimeout> | null = null;
let diceRollTimer: ReturnType<typeof setTimeout> | null = null;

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
}

function toExtendedState(state: GameState): GameStateExtended {
  return {
    ...state,
    pendingMoves: [],
    optimisticState: null,
  };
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

  switch (state.phase) {
    case GamePhase.PLAYING:
      if (!state.diceRoll) {
        actions.push('rollDice');
      }
      if (player.inJail) {
        if (player.getOutOfJailFreeCards > 0) actions.push('useGOOJF');
        if (player.money >= state.rulesConfig.bailAmount) actions.push('payBail');
      }
      actions.push('manageProperties');
      if (state.rulesConfig.allowTrading && (!player.inJail || state.rulesConfig.allowTradingWhileInJail)) {
        actions.push('proposeTrade');
      }
      if (state.diceRoll) {
        actions.push('endTurn');
      }
      break;
    case GamePhase.TURN_END:
      actions.push('endTurn');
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
      actions.push('acceptTrade');
      actions.push('rejectTrade');
      break;
    case GamePhase.JAIL_DECISION:
      if (player.getOutOfJailFreeCards > 0) actions.push('useGOOJF');
      if (player.money >= state.rulesConfig.bailAmount) actions.push('payBail');
      actions.push('manageProperties');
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
    isBankrupt: false,
    isConnected: true,
    playerIndex: index,
  }));
}

export const useGameStore = create<GameStore>((set, get) => {
  const syncFromEngine = (engine: GameEngine, broadcast = true) => {
    const state = engine.getState() as GameState;
    const activePlayer = state.players[state.currentPlayerIndex] || state.players[0];
    const activePlayerId = activePlayer?.id ?? null;

    // In local pass-and-play + AI mode, the active human player controls the UI.
    // In a cross-device P2P friend room, only the device matching activePlayer.clientId controls the turn.
    const activeRoomCode = get().activeRoomCode;
    const isHumanTurn = Boolean(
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

    set({
      engine,
      gameState: toExtendedState(state),
      currentPlayerId: activePlayerId,
      isMyTurn: isHumanTurn,
      possibleActions: activePlayer ? getPossibleActions(state, activePlayer) : [],
      lastDiceRoll: state.diceRoll ?? null,
      showAuctionModal: inAuction && !isMinimizedByUser ? (openBidding ? true : isHumanTurn) : false,
      activeAuction: state.activeAuction ?? null,
      minimizedAuctionKey: inAuction ? get().minimizedAuctionKey : null,
      auctionOpenBidding: openBidding,
      auctionPassedPlayerIds: mergedPassed,
      showTradeModal: state.phase === GamePhase.TRADING && Boolean(state.activeTrade),
      activeTrade: state.activeTrade ?? null,
      connectionError: null,
    });

    // Debounce IndexedDB writes so rapid multiplayer/auction actions stay fluid
    if (saveOfflineTimer) clearTimeout(saveOfflineTimer);
    saveOfflineTimer = setTimeout(() => {
      saveGameOffline(state.id, state).catch(() => {});
    }, 650);

    // Sync state to friend lobby room tabs if active
    const roomCode = get().activeRoomCode;
    if (broadcast && roomCode) {
      broadcastRoomMessage(roomCode, {
        type: 'STATE_SYNC',
        gameState: state,
        senderTabId: TAB_CLIENT_ID,
      });
    }

    // Schedule AI turn / auction bidding / trade response if needed
    scheduleAIIfNeeded();
  };

  const scheduleAIIfNeeded = () => {
    clearAITimer();
    const { engine, activeRoomCode } = get();
    if (!engine) return;
    // In a cross-device multiplayer room, only the host executes AI turns
    if (activeRoomCode && !isLocalRoomHost(activeRoomCode)) return;

    const state = engine.getState() as GameState;
    if (state.phase === GamePhase.GAME_OVER) return;

    // 1. Handle AI responding to a pending TradeOffer (even during a Human's turn!)
    if (state.phase === GamePhase.TRADING && state.activeTrade) {
      const recipient = state.players.find((p) => p.id === state.activeTrade!.toPlayerId);
      if (!recipient || !recipient.isAI) return;

      aiTimer = setTimeout(async () => {
        const latestState = get().engine?.getState() as GameState | undefined;
        if (!latestState || latestState.phase !== GamePhase.TRADING || !latestState.activeTrade) return;
        const trade = latestState.activeTrade;
        const aiRecip = latestState.players.find((p) => p.id === trade.toPlayerId);
        if (!aiRecip || !aiRecip.isAI) return;

        const evalRes = evaluateAITradeOffer(latestState, aiRecip, trade);
        set({ aiTradeStatusMsg: evalRes.reason });

        if (evalRes.decision === 'accept') {
          await get().acceptTrade(trade.id, aiRecip.id);
        } else if (evalRes.decision === 'counter') {
          await get().proposeTrade(evalRes.counterOffer, aiRecip.id);
        } else {
          await get().rejectTrade(trade.id, aiRecip.id);
        }
      }, getAISpeedConfig().tradeMs);
      return;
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
          const nextPassed = [...latestPassed, chosenAI.id];
          set({ auctionPassedPlayerIds: nextPassed });
          const remaining = latestState.players.filter(
            (p) =>
              !p.isBankrupt &&
              p.id !== latestAuction.currentBidderId &&
              !nextPassed.includes(p.id) &&
              latestAuction.bidders.includes(p.id)
          );
          if (remaining.length === 0) {
            await get().passAuction(true);
          } else {
            scheduleAIIfNeeded();
          }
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
    showAuctionModal: false,
    activeAuction: null,
    minimizedAuctionKey: null,
    auctionOpenBidding: false,
    auctionPassedPlayerIds: [],
    aiTradeStatusMsg: null,
    activeRoomCode: null,
    diceRolling: false,
    lastDiceRoll: null,

    setActiveRoomCode: (code: string | null) => set({ activeRoomCode: code }),

    applyRemoteGameState: (remoteState: GameState) => {
      const localState = get().gameState;
      if (localState && localState.id === remoteState.id) {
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
          remoteState.turn === localState.turn &&
          (remoteState.moveLog?.length ?? 0) < (localState.moveLog?.length ?? 0) &&
          !(remoteAuction?.isOpenBidding && !localAuction?.isOpenBidding)
        ) {
          return;
        }
      }
      const updatedEngine = new GameEngine(remoteState);
      set({ currentGameId: remoteState.id });
      syncFromEngine(updatedEngine, false);
    },

    startLocalGame: async (playerConfigs, rulesOverrides) => {
      clearAITimer();
      clearDiceRollTimer();
      const rulesConfig: RulesConfig = {
        ...DEFAULT_RULES_CONFIG,
        ...rulesOverrides,
      };
      const gameId = generateUUID();
      const players = buildPlayers(playerConfigs, rulesConfig.startingMoney);
      const initialState = createInitialGameState(gameId, undefined, players, rulesConfig);
      initialState.phase = GamePhase.PLAYING;
      initialState.turn = 1;

      const engine = new GameEngine(initialState);
      set({
        currentGameId: gameId,
        diceRolling: false,
        lastDiceRoll: null,
        minimizedAuctionKey: null,
        auctionOpenBidding: false,
        auctionPassedPlayerIds: [],
        aiTradeStatusMsg: null,
      });
      syncFromEngine(engine);
      return gameId;
    },

    joinGame: async (gameId: UUID) => {
      const { engine, currentGameId } = get();
      if (engine && currentGameId === gameId) {
        syncFromEngine(engine);
        return;
      }

      // Try restoring from IndexedDB
      const saved = await getGameOffline(gameId).catch(() => null);
      if (saved?.gameState) {
        const restoredEngine = new GameEngine(saved.gameState as GameState);
        set({ currentGameId: gameId });
        syncFromEngine(restoredEngine);
        return;
      }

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
        showAuctionModal: false,
        activeAuction: null,
        minimizedAuctionKey: null,
        auctionOpenBidding: false,
        auctionPassedPlayerIds: [],
        aiTradeStatusMsg: null,
        diceRolling: false,
        lastDiceRoll: null,
      });
    },

    makeMove: async (move) => {
      const { engine } = get();
      if (!engine) throw new Error('Game not initialized');
      try {
        engine.applyMove(move);
        syncFromEngine(engine);
      } catch (err: any) {
        const state = engine.getState() as GameState;
        const actor = state.players.find((p) => p.id === move.playerId);
        // Never leave an AI turn frozen if a move is rejected
        if (actor?.isAI && move.action !== PlayerAction.DECLARE_BANKRUPTCY) {
          try {
            if (state.phase === GamePhase.AUCTION) {
              await get().passAuction(true, actor.id);
              return;
            }
            if (state.phase === GamePhase.TRADING && state.activeTrade) {
              await get().rejectTrade(state.activeTrade.id, actor.id);
              return;
            }
            const fallbackAction =
              actor.money < 0 ? PlayerAction.DECLARE_BANKRUPTCY : PlayerAction.END_TURN;
            engine.applyMove({
              playerId: actor.id,
              turn: state.turn,
              phase: state.phase,
              action: fallbackAction,
              data: {},
            });
            syncFromEngine(engine);
            return;
          } catch {
            // Last-resort recovery so AI never stalls
            try {
              engine.applyMove({
                playerId: actor.id,
                turn: state.turn,
                phase: GamePhase.PLAYING,
                action: PlayerAction.DECLARE_BANKRUPTCY,
                data: {},
              });
              syncFromEngine(engine);
              return;
            } catch {
              // ignore
            }
          }
        }
        set({
          diceRolling: false,
          connectionError: err?.message || 'Invalid move',
        });
      }
    },

    rollDice: async () => {
      const { currentPlayerId, gameState, engine, diceRolling, makeMove } = get();
      if (!currentPlayerId || !gameState || diceRolling || engine?.getState().diceRoll) return;
      clearDiceRollTimer();
      set({ diceRolling: true });
      const move = createRollDiceMove(currentPlayerId);
      move.turn = gameState.turn;
      await makeMove(move);
      diceRollTimer = setTimeout(() => {
        diceRollTimer = null;
        set({ diceRolling: false });
      }, 380);
    },

    buyProperty: async (propertyId: UUID) => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.AUCTION,
        action: PlayerAction.BUY_PROPERTY,
        data: { propertyId },
      });
    },

    startOpenAuction: () => {
      const { engine } = get();
      if (!engine) return;
      const state = engine.getState() as GameState;
      if (state.phase !== GamePhase.AUCTION || !state.activeAuction) return;
      const nextState: GameState = structuredClone(state);
      // Include all non-bankrupt players (even the player who declined to buy at printed price!)
      nextState.activeAuction!.isOpenBidding = true;
      nextState.activeAuction!.passedPlayerIds = [];
      nextState.activeAuction!.bidders = nextState.players
        .filter((p) => !p.isBankrupt)
        .map((p) => p.id);
      const updatedEngine = new GameEngine(nextState);
      set({ auctionOpenBidding: true, auctionPassedPlayerIds: [] });
      syncFromEngine(updatedEngine);
    },

    passAuction: async (forceFinalize = false, passerId?: UUID) => {
      const { engine, currentPlayerId, auctionOpenBidding, auctionPassedPlayerIds } = get();
      if (!engine) return;
      const currentState = engine.getState() as GameState;
      if (currentState.phase !== GamePhase.AUCTION || !currentState.activeAuction) return;

      // If in the middle of open bidding and one bidder passes -> persist pass on activeAuction so reopening cannot re-bid
      if (!forceFinalize && (auctionOpenBidding || currentState.activeAuction.isOpenBidding)) {
        const pid = passerId || currentPlayerId;
        if (pid && currentState.activeAuction.currentBidderId === pid) {
          return;
        }
        const existingPassed = currentState.activeAuction.passedPlayerIds ?? [];
        const nextPassed = pid
          ? Array.from(new Set([...auctionPassedPlayerIds, ...existingPassed, pid]))
          : Array.from(new Set([...auctionPassedPlayerIds, ...existingPassed]));
        const nextState: GameState = structuredClone(currentState);
        nextState.activeAuction!.passedPlayerIds = nextPassed;
        set({ auctionPassedPlayerIds: nextPassed });
        const remaining = nextState.players.filter(
          (p) =>
            !p.isBankrupt &&
            p.id !== nextState.activeAuction!.currentBidderId &&
            !nextPassed.includes(p.id) &&
            nextState.activeAuction!.bidders.includes(p.id)
        );
        if (remaining.length > 0) {
          const updatedEngine = new GameEngine(nextState);
          syncFromEngine(updatedEngine);
          return;
        }
      }

      const auction = currentState.activeAuction;
      const nextState: GameState = structuredClone(currentState);
      const prop = nextState.board.find((p) => p.id === auction.propertyId);
      let awardedWinner: Player | null = null;
      if (auction.currentBidderId && auction.currentBid > 0) {
        const winner = nextState.players.find((p) => p.id === auction.currentBidderId);
        if (winner && prop && winner.money >= auction.currentBid) {
          winner.money -= auction.currentBid;
          prop.ownerId = winner.id;
          winner.properties.push(prop.id);
          awardedWinner = winner;
        }
      }
      nextState.lastAuctionResult = {
        id: generateUUID(),
        propertyId: auction.propertyId,
        propertyName: prop?.name ?? 'Property',
        winnerId: awardedWinner?.id ?? null,
        winnerName: awardedWinner?.name ?? null,
        amount: awardedWinner ? auction.currentBid : 0,
        timestamp: Date.now(),
      };
      nextState.moveLog.push({
        id: generateUUID(),
        playerId: awardedWinner?.id ?? currentState.players[currentState.currentPlayerIndex]?.id ?? 'bank',
        turn: nextState.turn,
        phase: GamePhase.AUCTION,
        action: PlayerAction.AUCTION_BID,
        timestamp: Date.now(),
        data: {
          propertyId: auction.propertyId,
          summary: awardedWinner
            ? `Won Live Auction for ${prop?.name ?? 'property'} at $${auction.currentBid}`
            : `No bids on ${prop?.name ?? 'property'} — remains unowned`,
        },
      });
      nextState.phase = GamePhase.PLAYING;
      nextState.activeAuction = undefined;

      set({ auctionOpenBidding: false, auctionPassedPlayerIds: [] });
      const updatedEngine = new GameEngine(nextState);
      syncFromEngine(updatedEngine);
    },

    auctionBid: async (auctionId: UUID, amount: number, bidderId?: UUID) => {
      const { currentPlayerId, gameState, auctionPassedPlayerIds, makeMove } = get();
      const actorId = bidderId || currentPlayerId;
      if (!actorId || !gameState) return;
      const auc = gameState.activeAuction;
      if (
        auc &&
        auc.id === auctionId &&
        (auctionPassedPlayerIds.includes(actorId) ||
          auc.passedPlayerIds?.includes(actorId) ||
          auc.currentBidderId === actorId)
      ) {
        return;
      }
      set({ auctionOpenBidding: true });
      await makeMove({
        playerId: actorId,
        turn: gameState.turn,
        phase: GamePhase.AUCTION,
        action: PlayerAction.AUCTION_BID,
        data: { auctionId, amount },
      });
    },

    payJailBail: async () => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.JAIL_DECISION,
        action: PlayerAction.PAY_JAIL_BAIL,
        data: {},
      });
    },

    useGetOutOfJailFree: async () => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.JAIL_DECISION,
        action: PlayerAction.USE_GET_OUT_OF_JAIL_FREE,
        data: {},
      });
    },

    buildHouse: async (propertyId: UUID) => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.BUILD_HOUSE,
        data: { propertyId },
      });
    },

    sellHouse: async (propertyId: UUID) => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.SELL_HOUSE,
        data: { propertyId },
      });
    },

    mortgageProperty: async (propertyId: UUID) => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.MORTGAGE_PROPERTY,
        data: { propertyId },
      });
    },

    unmortgageProperty: async (propertyId: UUID) => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.UNMORTGAGE_PROPERTY,
        data: { propertyId },
      });
    },

    proposeTrade: async (trade, proposerId) => {
      const { currentPlayerId, gameState, makeMove } = get();
      const actorId = proposerId || currentPlayerId;
      if (!actorId || !gameState || actorId === trade.toPlayerId) return;
      await makeMove({
        playerId: actorId,
        turn: gameState.turn,
        phase: GamePhase.TRADING,
        action: PlayerAction.PROPOSE_TRADE,
        data: trade,
      });
    },

    acceptTrade: async (tradeId: UUID, responderId?: UUID) => {
      const { currentPlayerId, gameState, makeMove } = get();
      const actorId =
        responderId || gameState?.activeTrade?.toPlayerId || currentPlayerId;
      if (!actorId || !gameState) return;
      await makeMove({
        playerId: actorId,
        turn: gameState.turn,
        phase: GamePhase.TRADING,
        action: PlayerAction.ACCEPT_TRADE,
        data: { tradeId },
      });
    },

    rejectTrade: async (tradeId: UUID, responderId?: UUID) => {
      const { currentPlayerId, gameState, makeMove } = get();
      const actorId =
        responderId || gameState?.activeTrade?.toPlayerId || currentPlayerId;
      if (!actorId || !gameState) return;
      await makeMove({
        playerId: actorId,
        turn: gameState.turn,
        phase: GamePhase.TRADING,
        action: PlayerAction.REJECT_TRADE,
        data: { tradeId },
      });
    },

    clearTradeStatus: () => set({ aiTradeStatusMsg: null }),

    endTurn: async () => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.END_TURN,
        data: {},
      });
    },

    collectRent: async (rentId?: string) => {
      const { engine, activeRoomCode, makeMove } = get();
      if (!engine) return;
      const state = engine.getState() as GameState;
      const rentEv = state.lastRentEvent;
      if (!rentEv || rentEv.collected || rentEv.expired) return;
      if (rentId && rentEv.id !== rentId) return;
      const owner = state.players.find((p) => p.id === rentEv.ownerId);
      if (!owner || owner.isBankrupt) return;
      if (
        activeRoomCode &&
        !owner.isAI &&
        owner.clientId &&
        owner.clientId !== TAB_CLIENT_ID
      ) {
        return;
      }
      await makeMove({
        playerId: owner.id,
        turn: state.turn,
        phase: state.phase,
        action: PlayerAction.COLLECT_RENT,
        data: { rentId: rentEv.id },
      });
    },

    expireRent: async (rentId?: string) => {
      const { engine, makeMove } = get();
      if (!engine) return;
      const state = engine.getState() as GameState;
      const rentEv = state.lastRentEvent;
      if (!rentEv || rentEv.collected || rentEv.expired) return;
      if (rentId && rentEv.id !== rentId) return;
      await makeMove({
        playerId: rentEv.ownerId,
        turn: state.turn,
        phase: state.phase,
        action: PlayerAction.EXPIRE_RENT,
        data: { rentId: rentEv.id },
      });
    },

    declareBankruptcy: async (targetPlayerId?: UUID, allowRemoteAFKKick = false) => {
      const { engine, currentPlayerId, gameState, activeRoomCode, makeMove } = get();
      if (!engine || !currentPlayerId || !gameState) return;
      const targetId = targetPlayerId || currentPlayerId;
      const actor = gameState.players.find((p) => p.id === targetId);
      if (!actor || actor.isBankrupt) return;

      // Only the owning human device (or host for AI / 3-round AFK kick) can bankrupt a player
      if (
        activeRoomCode &&
        !actor.isAI &&
        actor.clientId &&
        actor.clientId !== TAB_CLIENT_ID &&
        !allowRemoteAFKKick
      ) {
        return;
      }

      if (targetId === currentPlayerId) {
        await makeMove({
          playerId: currentPlayerId,
          turn: gameState.turn,
          phase: GamePhase.PLAYING,
          action: PlayerAction.DECLARE_BANKRUPTCY,
          data: {},
        });
        return;
      }

      // Off-turn self-bankruptcy: return properties to bank, clean active auction/trade, and keep match going
      const nextState: GameState = structuredClone(engine.getState() as GameState);
      const target = nextState.players.find((p) => p.id === targetId);
      if (!target || target.isBankrupt) return;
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

      // Clean up any active auction or trade involving the newly bankrupt player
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
    },

    selectProperty: (propertyId) => set({ selectedPropertyId: propertyId }),
    setShowPropertyDetail: (show) => set({ showPropertyDetail: show }),
    setShowTradeModal: (show, trade = null) => set({ showTradeModal: show, activeTrade: trade }),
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
