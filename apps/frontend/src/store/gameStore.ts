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
import { decideAIMove } from '../services/localAI';

export const DEFAULT_PLAYER_COLORS = [
  '#EF4444',
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
];

export interface GameStateExtended extends GameState {
  pendingMoves: Move[];
  optimisticState: GameState | null;
}

export interface LocalPlayerConfig {
  name: string;
  isAI: boolean;
  aiDifficulty?: AIDifficulty;
  color?: string;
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
  diceRolling: boolean;
  lastDiceRoll: { die1: number; die2: number; isDouble: boolean; total: number } | null;

  // Local Game Lifecycle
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
  passAuction: () => Promise<void>;
  auctionBid: (auctionId: UUID, amount: number) => Promise<void>;
  payJailBail: () => Promise<void>;
  useGetOutOfJailFree: () => Promise<void>;
  buildHouse: (propertyId: UUID) => Promise<void>;
  sellHouse: (propertyId: UUID) => Promise<void>;
  mortgageProperty: (propertyId: UUID) => Promise<void>;
  unmortgageProperty: (propertyId: UUID) => Promise<void>;
  proposeTrade: (
    trade: Omit<TradeOffer, 'id' | 'status' | 'createdAt' | 'expiresAt'>
  ) => Promise<void>;
  acceptTrade: (tradeId: UUID) => Promise<void>;
  rejectTrade: (tradeId: UUID) => Promise<void>;
  endTurn: () => Promise<void>;
  declareBankruptcy: () => Promise<void>;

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

function getPossibleActions(state: GameState, player: Player): string[] {
  const actions: string[] = [];

  switch (state.phase) {
    case GamePhase.PLAYING:
      if (!state.diceRoll && !player.inJail) {
        actions.push('rollDice');
      }
      if (player.inJail) {
        if (player.getOutOfJailFreeCards > 0) actions.push('useGOOJF');
        if (player.money >= state.rulesConfig.bailAmount) actions.push('payBail');
      }
      if (state.diceRoll && !player.inJail) {
        actions.push('endTurn');
        actions.push('manageProperties');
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
    isBankrupt: false,
    isConnected: true,
    playerIndex: index,
  }));
}

export const useGameStore = create<GameStore>((set, get) => {
  const syncFromEngine = (engine: GameEngine) => {
    const state = engine.getState() as GameState;
    const activePlayer = state.players[state.currentPlayerIndex] || state.players[0];
    const activePlayerId = activePlayer?.id ?? null;

    // In local pass-and-play + AI mode, the active human player controls the UI
    const isHumanTurn = Boolean(activePlayer && !activePlayer.isAI && state.phase !== GamePhase.GAME_OVER);

    set({
      engine,
      gameState: toExtendedState(state),
      currentPlayerId: activePlayerId,
      isMyTurn: isHumanTurn,
      possibleActions: activePlayer ? getPossibleActions(state, activePlayer) : [],
      diceRolling: false,
      lastDiceRoll: state.diceRoll ?? null,
      showAuctionModal: state.phase === GamePhase.AUCTION && Boolean(state.activeAuction),
      activeAuction: state.activeAuction ?? null,
      showTradeModal: state.phase === GamePhase.TRADING && Boolean(state.activeTrade),
      activeTrade: state.activeTrade ?? null,
      connectionError: null,
    });

    // Persist asynchronously in IndexedDB
    saveGameOffline(state.id, state).catch(() => {});

    // Schedule AI turn if active player is AI
    scheduleAIIfNeeded();
  };

  const scheduleAIIfNeeded = () => {
    clearAITimer();
    const { engine } = get();
    if (!engine) return;

    const state = engine.getState() as GameState;
    if (state.phase === GamePhase.GAME_OVER) return;

    const activePlayer = state.players[state.currentPlayerIndex];
    if (!activePlayer || !activePlayer.isAI) return;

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
        case 'passAuction':
          await get().passAuction();
          break;
        case 'buildHouse':
          if (decision.propertyId) await get().buildHouse(decision.propertyId);
          break;
        case 'payJailBail':
          await get().payJailBail();
          break;
        case 'useGOOJF':
          await get().useGetOutOfJailFree();
          break;
        case 'acceptTrade':
          if (decision.tradeId) await get().acceptTrade(decision.tradeId);
          break;
        case 'rejectTrade':
          if (decision.tradeId) await get().rejectTrade(decision.tradeId);
          break;
        case 'endTurn':
          await get().endTurn();
          break;
        case 'declareBankruptcy':
          await get().declareBankruptcy();
          break;
      }
    }, 650);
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
    diceRolling: false,
    lastDiceRoll: null,

    startLocalGame: async (playerConfigs, rulesOverrides) => {
      clearAITimer();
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
      set({ currentGameId: gameId });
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
      const players = buildPlayers(
        [
          { name: 'Player 1', isAI: false },
          { name: 'AI Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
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
      set({
        engine: null,
        currentGameId: null,
        gameState: null,
        currentPlayerId: null,
        isMyTurn: false,
        possibleActions: [],
        showPropertyDetail: false,
        showTradeModal: false,
        activeTrade: null,
        showAuctionModal: false,
        activeAuction: null,
      });
    },

    makeMove: async (move) => {
      const { engine } = get();
      if (!engine) throw new Error('Game not initialized');
      try {
        engine.applyMove(move);
        syncFromEngine(engine);
      } catch (err: any) {
        set({
          diceRolling: false,
          connectionError: err?.message || 'Invalid move',
        });
      }
    },

    rollDice: async () => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      set({ diceRolling: true });
      const move = createRollDiceMove(currentPlayerId);
      move.turn = gameState.turn;
      await makeMove(move);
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

    passAuction: async () => {
      const { engine } = get();
      if (!engine) return;
      const currentState = engine.getState() as GameState;
      if (currentState.phase !== GamePhase.AUCTION || !currentState.activeAuction) return;

      const auction = currentState.activeAuction;
      const nextState: GameState = structuredClone(currentState);
      if (auction.currentBidderId && auction.currentBid > 0) {
        const winner = nextState.players.find((p) => p.id === auction.currentBidderId);
        const prop = nextState.board.find((p) => p.id === auction.propertyId);
        if (winner && prop && winner.money >= auction.currentBid) {
          winner.money -= auction.currentBid;
          prop.ownerId = winner.id;
          winner.properties.push(prop.id);
        }
      }
      nextState.phase = GamePhase.PLAYING;
      nextState.activeAuction = undefined;

      const updatedEngine = new GameEngine(nextState);
      syncFromEngine(updatedEngine);
    },

    auctionBid: async (auctionId: UUID, amount: number) => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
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

    proposeTrade: async (trade) => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.TRADING,
        action: PlayerAction.PROPOSE_TRADE,
        data: trade,
      });
    },

    acceptTrade: async (tradeId: UUID) => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.TRADING,
        action: PlayerAction.ACCEPT_TRADE,
        data: { tradeId },
      });
    },

    rejectTrade: async (tradeId: UUID) => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.TRADING,
        action: PlayerAction.REJECT_TRADE,
        data: { tradeId },
      });
    },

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

    declareBankruptcy: async () => {
      const { currentPlayerId, gameState, makeMove } = get();
      if (!currentPlayerId || !gameState) return;
      await makeMove({
        playerId: currentPlayerId,
        turn: gameState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.DECLARE_BANKRUPTCY,
        data: {},
      });
    },

    selectProperty: (propertyId) => set({ selectedPropertyId: propertyId }),
    setShowPropertyDetail: (show) => set({ showPropertyDetail: show }),
    setShowTradeModal: (show, trade = null) => set({ showTradeModal: show, activeTrade: trade }),
    setShowAuctionModal: (show, auction = null) =>
      set({ showAuctionModal: show, activeAuction: auction }),
    setDiceRolling: (rolling) => set({ diceRolling: rolling }),
    setLastDiceRoll: (roll) => set({ lastDiceRoll: roll }),
    clearError: () => set({ connectionError: null }),
  };
});
