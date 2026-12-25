import React from 'react';
import mqtt from 'mqtt';
import { EventEmitter } from 'node:events';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AIDifficulty, GamePhase, PlayerAction, PropertyGroup, WORLD_EDITIONS, calculateRent } from '@greedstreet/shared';
import { GameEngine, createRollDiceMove, createEndTurnMove, serializeGameState, deserializeGameState } from '@greedstreet/game-engine';
import { Board, Modal, PropertyDetail } from '@greedstreet/ui-components';
import { AuctionModal } from '../components/game/AuctionModal';
import { TradeCenterModal } from '../components/game/TradeModals';
import { createLocalMatchState, useGameStore } from './gameStore';
import { useAuthStore } from './authStore';
import {
  cachePlayerAvatar,
  getCachedPlayerAvatar,
  hydrateAvatarsFromCache,
  isAvatarClearedAtVersion,
  stripLocalAvatarsForSync,
} from '../services/avatar';
import {
  saveRoomMeta,
  loadRoomMeta,
  verifyRoomPassword,
  markRoomHost,
  openRoomChannel,
  closeRoomChannel,
  joinOnlineQueue,
  ONLINE_MATCH_START_TIMEOUT_MS,
  TAB_CLIENT_ID,
} from '../services/friendLobby';
import {
  decideAIMove,
  evaluateAIAuctionBid,
  evaluateAIRentCollection,
  evaluateAITradeOffer,
  findBestLiquidationMove,
} from '../services/localAI';

// Use real lucide-react icons instead of partial test setup mock
vi.unmock('lucide-react');

// Mock IndexedDB storage calls in jsdom
vi.mock('../services/storage', () => ({
  saveGameOffline: vi.fn().mockResolvedValue(undefined),
  getGameOffline: vi.fn().mockResolvedValue(null),
}));

describe('Local GREEDSTREET GameStore & Board', () => {
  beforeEach(() => {
    useGameStore.getState().leaveGame();
  });

  it('starts a local game with 40 spaces and transitions through roll, buy/pass, and endTurn', async () => {
    const store = useGameStore.getState();
    const gameId = await store.startLocalGame([
      { name: 'Alice', isAI: false },
      { name: 'Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);

    expect(gameId).toBeTruthy();
    let state = useGameStore.getState().gameState!;
    expect(state.board).toHaveLength(40);
    expect(state.players).toHaveLength(2);
    expect(state.phase).toBe(GamePhase.PLAYING);
    expect(state.turn).toBe(1);

    // Roll dice
    await useGameStore.getState().rollDice();
    state = useGameStore.getState().gameState!;
    expect(state.diceRoll).toBeDefined();

    // If landed on unowned property, buy or pass
    if (state.phase === GamePhase.AUCTION && state.activeAuction) {
      await useGameStore.getState().passAuction();
      state = useGameStore.getState().gameState!;
      expect(state.phase).toBe(GamePhase.PLAYING);
    }

    // End turn (if not in jail decision / game over)
    if (state.phase === GamePhase.PLAYING || state.phase === GamePhase.TURN_END) {
      await useGameStore.getState().endTurn();
      state = useGameStore.getState().gameState!;
      // Unless doubles gave another roll, currentPlayerIndex advances or stays valid
      expect(state.currentPlayerIndex).toBeGreaterThanOrEqual(0);
    }
  });

  it('computes valid AI decisions via decideAIMove', async () => {
    const gameId = await useGameStore.getState().startLocalGame([
      { name: 'Bot 1', isAI: true, aiDifficulty: AIDifficulty.EASY },
      { name: 'Bot 2', isAI: true, aiDifficulty: AIDifficulty.HARD },
    ]);
    expect(gameId).toBeTruthy();

    const state = useGameStore.getState().gameState!;
    const aiPlayer = state.players[0];
    const decision = decideAIMove(state, aiPlayer);
    expect(decision).toEqual({ type: 'rollDice' });
  });

  it('renders the GREEDSTREET 40-space Board and flips Community Chest / Chance cards', async () => {
    await useGameStore.getState().startLocalGame(
      [
        { name: 'Player 1', isAI: false },
        { name: 'Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
      ],
      { boardEdition: 'classic' }
    );
    const state = useGameStore.getState().gameState!;
    const currentPlayer = state.players[0];

    const { container, rerender } = render(
      React.createElement(Board, {
        gameState: state,
        currentPlayer,
        canRollDice: true,
        canEndTurn: false,
        isMyTurn: true,
      })
    );

    expect(screen.getAllByText('GREEDSTREET').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('SUNSET AVE')).toBeInTheDocument();
    expect(screen.getByText('HARBOR RAIL')).toBeInTheDocument();
    expect(screen.getByText('GOLD TOWER')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ROLL DICE' })).toBeInTheDocument();
    expect(container.querySelectorAll('.gs-tile')).toHaveLength(40);
    expect(container.querySelector('.board-tokens-overlay')).toBeInTheDocument();
    expect(container.querySelectorAll('.board-pawn-marker')).toHaveLength(2);
    expect(container.querySelectorAll('.gs-tile.is-standing').length).toBeGreaterThanOrEqual(1);

    rerender(
      React.createElement(Board, {
        gameState: state,
        currentPlayer,
        canRollDice: false,
        canEndTurn: true,
        isMyTurn: true,
      })
    );
    expect(screen.getByRole('button', { name: 'END TURN' })).toBeInTheDocument();
  });

  it('renders the TITLE DEED: GREEDSTREET card with rent tiers and BUY/MORTGAGE buttons', async () => {
    await useGameStore.getState().startLocalGame(
      [
        { name: 'Player 1', isAI: false },
        { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
      ],
      { boardEdition: 'classic' }
    );
    const state = useGameStore.getState().gameState!;
    const currentPlayer = state.players[0];
    const greedStreetProp = state.board.find((p) => p.boardPosition === 39)!;

    render(
      React.createElement(PropertyDetail, {
        property: greedStreetProp,
        gameState: state,
        currentPlayer,
        onClose: vi.fn(),
        onAction: vi.fn(),
      })
    );

    expect(screen.getByText('TITLE DEED:')).toBeInTheDocument();
    expect(screen.getByText('GREEDSTREET')).toBeInTheDocument();
    expect(screen.getByText('$50')).toBeInTheDocument();
    expect(screen.getAllByText('$200')).toHaveLength(3);
    expect(screen.getByText('$600')).toBeInTheDocument();
    expect(screen.getByText('$1,200')).toBeInTheDocument();
    expect(screen.getByText('$2,000')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'BUY' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MORTGAGE' })).toBeInTheDocument();
  });

  it('only lets the owner unmortgage a property and updates the deed from snapshots', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Owner', isAI: false },
      { name: 'Guest', isAI: false },
    ]);
    const state = useGameStore.getState().gameState!;
    const [owner, guest] = state.players;
    const property = { ...state.board[1], ownerId: owner.id, isMortgaged: true };
    const onAction = vi.fn();
    const deed = (viewer: typeof owner, isMortgaged: boolean) => React.createElement(PropertyDetail, {
      property: { ...property, isMortgaged },
      gameState: state,
      currentPlayer: owner,
      viewer,
      onClose: vi.fn(),
      onAction,
    });
    const { rerender } = render(deed(guest, true));
    const mortgage = screen.getByRole('button', { name: 'MORTGAGE' });
    expect(mortgage).toBeDisabled();
    fireEvent.click(mortgage);
    expect(onAction).not.toHaveBeenCalled();

    rerender(deed(owner, true));
    const unmortgage = screen.getByRole('button', { name: 'UNMORTGAGE' });
    expect(unmortgage).toBeEnabled();
    fireEvent.click(unmortgage);
    expect(onAction).toHaveBeenCalledWith('unmortgageProperty', { propertyId: property.id });
    rerender(deed(owner, false));
    expect(screen.getByRole('button', { name: 'MORTGAGE' })).toBeEnabled();
  });

  it('opens trade prompts only for the room client responding, including counteroffers', async () => {
    const store = useGameStore.getState();
    await store.startLocalGame([
      { name: 'Local', isAI: false, clientId: TAB_CLIENT_ID },
      { name: 'Remote sender', isAI: false, clientId: 'remote-a' },
      { name: 'Other guest', isAI: false, clientId: 'remote-b' },
    ]);
    store.setActiveRoomCode('TRDTEST');
    const base = useGameStore.getState().gameState!;
    const [local, sender, bystander] = base.players;
    const offer = (id: string, fromPlayerId: string, toPlayerId: string) => ({
      id, fromPlayerId, toPlayerId, status: 'pending' as const,
      offeredMoney: 1, requestedMoney: 0, offeredProperties: [], requestedProperties: [],
      offeredGetOutOfJailFree: 0, requestedGetOutOfJailFree: 0, createdAt: Date.now(),
      expiresAt: Date.now() + 60_000,
    });
    const snapshot = (trade: ReturnType<typeof offer>, version: number) => store.applyRemoteGameState({
      ...base, phase: GamePhase.TRADING, pendingTrades: [trade], activeTrade: trade,
      stateVersion: (base.stateVersion ?? 0) + version,
    });
    snapshot(offer('unrelated', sender.id, bystander.id), 1);
    expect(useGameStore.getState().showTradeModal).toBe(false);
    snapshot(offer('outgoing', local.id, sender.id), 2);
    expect(useGameStore.getState().showTradeModal).toBe(false);
    const counter = offer('counter', sender.id, local.id);
    snapshot(counter, 3);
    expect(useGameStore.getState().showTradeModal).toBe(true);
    expect(useGameStore.getState().activeTrade?.id).toBe(counter.id);
    store.setShowTradeModal(false);
    snapshot(counter, 4);
    expect(useGameStore.getState().showTradeModal).toBe(false);
    expect(useGameStore.getState().gameState?.pendingTrades).toHaveLength(1);
  });

  it('supports switching to all 7 World Editions', async () => {
    for (const ed of WORLD_EDITIONS) {
      await useGameStore.getState().startLocalGame(
        [
          { name: 'Player 1', isAI: false },
          { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
        ],
        { boardEdition: ed.id }
      );
      const state = useGameStore.getState().gameState!;
      expect(state.board).toHaveLength(40);
      expect(state.rulesConfig.boardEdition).toBe(ed.id);
    }
    // Spot check London & Tokyo iconic properties
    await useGameStore.getState().startLocalGame(
      [
        { name: 'Player 1', isAI: false },
        { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
      ],
      { boardEdition: 'london' }
    );
    expect(useGameStore.getState().gameState!.board.some((p) => p.name === 'MAYFAIR')).toBe(true);
  });

  it('automatically deducts Income Tax & Luxury Tax and resolves Chance / Community Chest cards', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);
    const baseState = useGameStore.getState().gameState!;
    const playerId = baseState.players[0].id;

    // Roll 1 + 2 = 3 using Math.random mock
    const rngSpy = vi.spyOn(Math, 'random');

    // 1. Official Flat Income Tax at position 4 ($200 to Bank)
    rngSpy.mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const engineTax = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 1, money: 1500 } : p
      ),
    });
    const moveTax = createRollDiceMove(playerId);
    moveTax.turn = baseState.turn;
    const taxState = engineTax.applyMove(moveTax);
    expect(taxState.players[0].position).toBe(4);
    expect(taxState.players[0].money).toBe(1300);
    expect(taxState.lastTaxPaid?.amount).toBe(200);

    // 1b. Classic 10% Worth Income Tax ($1,500 worth -> $150)
    rngSpy.mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const engineClassicTax = new GameEngine({
      ...baseState,
      rulesConfig: { ...baseState.rulesConfig, incomeTaxMode: 'classic10Percent' },
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 1, money: 1500 } : p
      ),
    });
    const moveClassicTax = createRollDiceMove(playerId);
    moveClassicTax.turn = baseState.turn;
    const classicTaxState = engineClassicTax.applyMove(moveClassicTax);
    expect(classicTaxState.players[0].money).toBe(1350);

    // 2. Luxury Tax at position 38 ($100)
    rngSpy.mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const engineLux = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 35, money: 1500 } : p
      ),
    });
    const moveLux = createRollDiceMove(playerId);
    moveLux.turn = baseState.turn;
    const luxState = engineLux.applyMove(moveLux);
    expect(luxState.players[0].position).toBe(38);
    expect(luxState.players[0].money).toBe(1400);

    // 3. Chance at position 7 draws & resolves a card into chanceDiscard
    rngSpy.mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const engineChance = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 4, money: 1500 } : p
      ),
    });
    const moveChance = createRollDiceMove(playerId);
    moveChance.turn = baseState.turn;
    const chanceState = engineChance.applyMove(moveChance);
    expect(chanceState.chanceDiscard.length).toBe(1);

    rngSpy.mockRestore();
  });

  it('enforces official Go To Jail, 3-turn Jail exit, no extra roll on jail doubles, and unmortgaged set building', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);
    const baseState = useGameStore.getState().gameState!;
    const playerId = baseState.players[0].id;
    const rngSpy = vi.spyOn(Math, 'random');

    // A. Landing on Go To Jail (30) sends straight to Jail (10) with NO $200 GO salary & TURN_END
    rngSpy.mockReturnValueOnce(0).mockReturnValueOnce(0.2); // roll 1+2=3 from pos 27 -> 30
    const engineGoToJail = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 27, money: 1500 } : p
      ),
    });
    const gtjMove = createRollDiceMove(playerId);
    gtjMove.turn = baseState.turn;
    const gtjState = engineGoToJail.applyMove(gtjMove);
    expect(gtjState.players[0].inJail).toBe(true);
    expect(gtjState.players[0].position).toBe(10);
    expect(gtjState.players[0].money).toBe(1500); // NO $200 collected!
    expect(gtjState.phase).toBe(GamePhase.TURN_END);

    // B. Rolling doubles while in Jail frees player, moves forward, and does NOT grant extra turn
    rngSpy.mockReturnValueOnce(0.35).mockReturnValueOnce(0.35); // roll 3+3=6 double
    const engineJailDouble = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 10, inJail: true, jailTurns: 0, money: 1500 } : p
      ),
    });
    const jdMove = createRollDiceMove(playerId);
    jdMove.turn = baseState.turn;
    engineJailDouble.applyMove(jdMove);
    expect(engineJailDouble.getState().players[0].inJail).toBe(false);
    expect(engineJailDouble.getState().players[0].position).toBe(16);
    // Buy landed unowned property (space 16), then verify END_TURN passes to Player 2 (no extra roll!)
    const landed16 = engineJailDouble.getState().board.find((p) => p.boardPosition === 16)!;
    engineJailDouble.applyMove({
      playerId,
      turn: baseState.turn,
      phase: GamePhase.AUCTION,
      action: PlayerAction.BUY_PROPERTY,
      data: { propertyId: landed16.id },
    });
    const endMove = createEndTurnMove(playerId);
    endMove.turn = baseState.turn;
    const afterEnd = engineJailDouble.applyMove(endMove);
    expect(afterEnd.currentPlayerIndex).toBe(1); // Advances to Player 2 — no extra roll!

    // C. 3rd failed roll in Jail automatically pays $100 default bail and moves by that roll
    rngSpy.mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3 (non-double)
    const engineJail3 = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 10, inJail: true, jailTurns: 2, money: 1500 } : p
      ),
    });
    const j3Move = createRollDiceMove(playerId);
    j3Move.turn = baseState.turn;
    const j3State = engineJail3.applyMove(j3Move);
    expect(j3State.players[0].inJail).toBe(false);
    expect(j3State.players[0].money).toBe(1400); // $100 default bail paid
    expect(j3State.players[0].position).toBe(13); // Moved forward by 3

    // D. Paying $100 bail while inJail during PLAYING phase works cleanly
    const enginePayBail = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 10, inJail: true, jailTurns: 1, money: 1500 } : p
      ),
    });
    const bailState = enginePayBail.applyMove({
      playerId,
      turn: baseState.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.PAY_JAIL_BAIL,
      data: {},
    });
    expect(bailState.players[0].inJail).toBe(false);
    expect(bailState.players[0].money).toBe(1400);
    expect(enginePayBail.getPossibleActions()).toContain(PlayerAction.ROLL_DICE);

    // E. Cannot build houses on a color group if another property in that set is mortgaged
    const brownProps = baseState.board.filter((p) => p.group === 'brown');
    const engineBuild = new GameEngine({
      ...baseState,
      board: baseState.board.map((p) =>
        p.group === 'brown'
          ? {
              ...p,
              ownerId: playerId,
              isMortgaged: p.boardPosition === 3,
            }
          : p
      ),
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, properties: brownProps.map((bp) => bp.id), money: 1500 } : p
      ),
    });
    expect(() =>
      engineBuild.applyMove({
        playerId,
        turn: baseState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.BUILD_HOUSE,
        data: { propertyId: brownProps[0].id },
      })
    ).toThrow();

    rngSpy.mockRestore();
  });

  it('supports unpredictable AI auction bidding, AI trade counter-offers, and AI self-management', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false, color: '#10B981' },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
      { name: 'Bot 3', isAI: true, aiDifficulty: AIDifficulty.HARD, color: '#2563EB' },
    ]);
    const state = useGameStore.getState().gameState!;
    const p1 = state.players[0];
    const bot1 = state.players[1];
    const bot2 = state.players[2];
    const neonPlaza = state.board.find((p) => p.boardPosition === 11)!; // Pink $140

    // 1. AI Auction Bidding: returns a valid bid above currentBid or passes if unaffordable
    const mockAuction = {
      id: 'auc-1',
      propertyId: neonPlaza.id,
      currentBid: 50,
      currentBidderId: bot2.id,
      bidders: [p1.id, bot1.id, bot2.id],
      startedAt: Date.now(),
      endsAt: Date.now() + 30000,
      status: 'active' as const,
    };
    const bidRes = evaluateAIAuctionBid(state, bot1, neonPlaza, mockAuction, () => 0.5);
    expect(bidRes.action).toBe('bid');
    if (bidRes.action === 'bid') {
      expect(bidRes.amount).toBeGreaterThan(50);
    }
    const brokeBot = { ...bot1, money: 20 };
    expect(evaluateAIAuctionBid(state, brokeBot, neonPlaza, mockAuction).action).toBe('pass');

    // 2. AI Trade Evaluation & Counter-Offer executed inside GameEngine
    const sunset = state.board.find((p) => p.boardPosition === 1)!; // Brown $60 owned by bot1
    const oldHarbor = state.board.find((p) => p.boardPosition === 3)!; // Brown $60 owned by p1
    const boardWithOwners = state.board.map((p) =>
      p.id === sunset.id
        ? { ...p, ownerId: bot1.id }
        : p.id === oldHarbor.id
          ? { ...p, ownerId: p1.id }
          : p
    );
    const engine = new GameEngine({
      ...state,
      board: boardWithOwners,
      players: state.players.map((p) =>
        p.id === bot1.id
          ? { ...p, properties: [sunset.id] }
          : p.id === p1.id
            ? { ...p, properties: [oldHarbor.id] }
            : p
      ),
    });

    // Propose a realistic-but-low trade ($160 for Sunset when p1 needs it for monopoly) so AI counters
    const s1 = engine.applyMove({
      playerId: p1.id,
      turn: state.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.PROPOSE_TRADE,
      data: {
        fromPlayerId: p1.id,
        toPlayerId: bot1.id,
        offeredMoney: 160,
        requestedMoney: 0,
        offeredProperties: [],
        requestedProperties: [sunset.id],
        offeredGetOutOfJailFree: 0,
        requestedGetOutOfJailFree: 0,
      },
    });
    expect(s1.phase).toBe(GamePhase.TRADING);

    // Deterministic random -> triggers counter-offer in evaluateAITradeOffer
    const tradeEval = evaluateAITradeOffer(s1, s1.players[1], s1.activeTrade!, () => 0.25);
    expect(tradeEval.decision).toBe('counter');
    if (tradeEval.decision === 'counter') {
      const sCounter = engine.applyMove({
        playerId: bot1.id,
        turn: s1.turn,
        phase: GamePhase.TRADING,
        action: PlayerAction.PROPOSE_TRADE,
        data: tradeEval.counterOffer,
      });
      expect(sCounter.phase).toBe(GamePhase.TRADING);
      expect(sCounter.activeTrade!.fromPlayerId).toBe(bot1.id);
      expect(sCounter.activeTrade!.toPlayerId).toBe(p1.id);
    }

    // 3. Low-cash AI mortgages unimproved property automatically during its turn
    const lowCashState = {
      ...s1,
      phase: GamePhase.PLAYING,
      activeTrade: undefined,
      currentPlayerIndex: 1,
      diceRoll: { die1: 1, die2: 2, total: 3, isDouble: false },
      players: s1.players.map((p, idx) => (idx === 1 ? { ...p, money: 15 } : p)),
    };
    const lowCashDecision = decideAIMove(lowCashState, lowCashState.players[1]);
    expect(lowCashDecision?.type).toBe('mortgageProperty');
  });

  it('continues game seamlessly with remaining AI or Human players when a human declares bankruptcy', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false, color: '#10B981' },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
      { name: 'Bot 3', isAI: true, aiDifficulty: AIDifficulty.HARD, color: '#2563EB' },
    ]);
    const state = useGameStore.getState().gameState!;
    const p1 = state.players[0];

    // Human declares bankruptcy -> Bots take over cleanly without stopping the game
    const engine = new GameEngine(state);
    const afterBankrupt = engine.applyMove({
      playerId: p1.id,
      turn: state.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.DECLARE_BANKRUPTCY,
      data: {},
    });
    expect(afterBankrupt.players[0].isBankrupt).toBe(true);
    expect(afterBankrupt.phase).toBe(GamePhase.PLAYING);
    expect(afterBankrupt.currentPlayerIndex).toBe(1); // Mr. Bot's turn!

    // Second player declares bankruptcy -> only Bot 3 remains -> GAME_OVER
    const afterSecond = engine.applyMove({
      playerId: afterBankrupt.players[1].id,
      turn: afterBankrupt.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.DECLARE_BANKRUPTCY,
      data: {},
    });
    expect(afterSecond.phase).toBe(GamePhase.GAME_OVER);
    expect(afterSecond.winnerId).toBe(afterBankrupt.players[2].id);
  });

  it('records lastRentEvent on visitor landing, renders COLLECT RENT board popup, and supports Guest & Google login', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false, color: '#10B981' },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
    ]);
    const state = useGameStore.getState().gameState!;
    const p1 = state.players[0];
    const bot = state.players[1];
    const oldHarbor = state.board.find((p) => p.boardPosition === 3)!; // Rent $4

    // Bot owns Old Harbor; Player 1 rolls 1+2=3 from pos 0 -> lands on 3 and pays $4 rent
    const rngSpy = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const engine = new GameEngine({
      ...state,
      board: state.board.map((p) =>
        p.id === oldHarbor.id ? { ...p, ownerId: bot.id } : p
      ),
      players: state.players.map((p) =>
        p.id === bot.id ? { ...p, properties: [oldHarbor.id] } : p
      ),
    });
    const roll = createRollDiceMove(p1.id);
    roll.turn = state.turn;
    const nextState = engine.applyMove(roll);
    rngSpy.mockRestore();

    expect(nextState.lastRentEvent).toBeDefined();
    expect(nextState.lastRentEvent?.visitorName).toBe('Player 1');
    expect(nextState.lastRentEvent?.amount).toBe(4);
    expect(nextState.lastRentEvent?.collected).toBe(false);
    expect(nextState.players[1].money).toBe(1500);

    render(
      React.createElement(Board, {
        gameState: nextState,
        currentPlayer: nextState.players[0],
        activeRentAlert: {
          id: nextState.lastRentEvent!.id,
          propertyId: oldHarbor.id,
          boardPosition: 3,
          visitorName: 'Player 1',
          ownerName: 'Mr. Bot',
          amount: 4,
        },
      })
    );
    expect(screen.getByText('COLLECT RENT')).toBeInTheDocument();

    // Guest (Name Only) & Google Login in authStore
    await useAuthStore.getState().guestLogin('Aarav');
    expect(useAuthStore.getState().user?.username).toBe('Aarav');
    expect(useAuthStore.getState().isGuest).toBe(true);

    await useAuthStore.getState().googleLogin('Priya', 'priya@gmail.com');
    expect(useAuthStore.getState().user?.username).toBe('Priya');
    expect(useAuthStore.getState().user?.email).toBe('priya@gmail.com');
    expect(useAuthStore.getState().isGuest).toBe(false);

    // Public vs Private room metadata & password verification
    const storeMap: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storeMap[k] ?? null,
      setItem: (k: string, v: string) => {
        storeMap[k] = v;
      },
      removeItem: (k: string) => {
        delete storeMap[k];
      },
    });
    saveRoomMeta({
      code: 'GR-PVT1',
      name: 'Secret Table',
      visibility: 'private',
      password: 'greedstreet99',
      hostName: 'Priya',
      createdAt: Date.now(),
    });
    expect(loadRoomMeta('GR-PVT1')?.name).toBe('Secret Table');
    expect(verifyRoomPassword('GR-PVT1', 'wrong')).toBe(false);
    expect(verifyRoomPassword('GR-PVT1', 'greedstreet99')).toBe(true);
    vi.unstubAllGlobals();
  });

  it('prevents AI bankruptcy softlocks via smart liquidation and renders stacked house badges', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false, color: '#10B981' },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
    ]);
    const state = useGameStore.getState().gameState!;
    const bot = state.players[1];
    const sunset = state.board.find((p) => p.boardPosition === 1)!;
    const oldHarbor = state.board.find((p) => p.boardPosition === 3)!;

    // 1. AI in active debt ($30 remaining, $0 cash) with houses on Brown monopoly -> sells house evenly (not mortgage!)
    const debtWithHousesState = {
      ...state,
      phase: GamePhase.TURN_END,
      currentPlayerIndex: 1,
      activeDebt: {
        id: 'debt-bot-houses',
        debtorId: bot.id,
        creditorId: state.players[0].id,
        originalAmount: 30,
        paidAmount: 0,
        remainingAmount: 30,
        reason: 'Rent on Sunset Ave',
        createdAt: Date.now(),
        status: 'active' as const,
      },
      board: state.board.map((p) =>
        p.id === sunset.id || p.id === oldHarbor.id
          ? { ...p, ownerId: bot.id, houses: 3 }
          : p
      ),
      players: state.players.map((p) =>
        p.id === bot.id
          ? { ...p, money: 0, properties: [sunset.id, oldHarbor.id] }
          : p
      ),
    };
    const liqDecision = decideAIMove(debtWithHousesState, debtWithHousesState.players[1]);
    expect(liqDecision?.type).toBe('sellHouse');

    // 2. AI with unrecoverable debt ($900 owed > recoverable equity) -> declares bankruptcy immediately
    const unrecoverable = findBestLiquidationMove(
      {
        ...debtWithHousesState,
        activeDebt: {
          ...debtWithHousesState.activeDebt,
          originalAmount: 900,
          remainingAmount: 900,
        },
      },
      { ...debtWithHousesState.players[1], money: 0 },
      0
    );
    expect(unrecoverable.type).toBe('declareBankruptcy');

    // 3. Board renders distinct 2.5D house icons cleanly for 3-house properties
    const { container } = render(
      React.createElement(Board, {
        gameState: debtWithHousesState,
        currentPlayer: debtWithHousesState.players[0],
      })
    );
    expect(screen.getAllByTitle('3 House(s)').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll('.tile-house-row svg').length).toBeGreaterThanOrEqual(6);
  });

  it('prevents stale STATE_SYNC from reducing bids or wallet spend, records auction winner, and protects buy-only privacy', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false },
      { name: 'Player 2', isAI: false },
    ]);
    const base = useGameStore.getState().gameState!;
    const p1 = base.players[0];
    const p2 = base.players[1];
    const targetProp = base.board.find((p) => p.boardPosition === 1)!;

    // 1. Buy decision (!isOpenBidding) should NOT open Buy popup for non-active remote viewer
    useGameStore.setState({ activeRoomCode: 'GR-SYNC1' });
    const decisionState = {
      ...base,
      phase: GamePhase.AUCTION,
      currentPlayerIndex: 1,
      players: [
        { ...p1, clientId: 'other-device' },
        { ...p2, clientId: 'remote-friend' },
      ],
      activeAuction: {
        id: 'auc-1',
        propertyId: targetProp.id,
        currentBid: 0,
        currentBidderId: null,
        bidders: [p1.id, p2.id],
        isOpenBidding: false,
        startedAt: Date.now(),
        endsAt: Date.now() + 25000,
        status: 'active' as const,
      },
    };
    useGameStore.getState().applyRemoteGameState(decisionState);
    expect(useGameStore.getState().showAuctionModal).toBe(false);

    // 2. Open bidding syncs modal, rejects stale lower bid packets, and announces winner in lastAuctionResult
    const openBidState = {
      ...decisionState,
      activeAuction: {
        ...decisionState.activeAuction,
        isOpenBidding: true,
        currentBid: 80,
        currentBidderId: p1.id,
      },
    };
    useGameStore.getState().applyRemoteGameState(openBidState);
    expect(useGameStore.getState().showAuctionModal).toBe(true);
    expect(useGameStore.getState().activeAuction?.currentBid).toBe(80);

    // Attempt stale rollback to bid $30 -> must be ignored!
    const staleBidState = {
      ...openBidState,
      activeAuction: { ...openBidState.activeAuction, currentBid: 30, currentBidderId: p2.id },
    };
    useGameStore.getState().applyRemoteGameState(staleBidState);
    expect(useGameStore.getState().activeAuction?.currentBid).toBe(80);

    // Minimizing an active auction keeps it closed across subsequent bids until manually reopened
    useGameStore.getState().setShowAuctionModal(false, openBidState.activeAuction);
    expect(useGameStore.getState().showAuctionModal).toBe(false);
    const higherBidState = {
      ...openBidState,
      activeAuction: { ...openBidState.activeAuction, currentBid: 95, currentBidderId: p2.id },
    };
    useGameStore.getState().applyRemoteGameState(higherBidState);
    expect(useGameStore.getState().activeAuction?.currentBid).toBe(95);
    expect(useGameStore.getState().showAuctionModal).toBe(false);
    useGameStore.getState().setShowAuctionModal(true, higherBidState.activeAuction);
    expect(useGameStore.getState().showAuctionModal).toBe(true);

    // Finalize auction -> winner recorded cleanly and money deducted
    useGameStore.getState().setActiveRoomCode(null);
    useGameStore.getState().setSpectatorMode(false);
    await useGameStore.getState().passAuction(true);
    const afterWin = useGameStore.getState().gameState!;
    expect(afterWin.lastAuctionResult?.winnerName).toBe(p2.name);
    expect(afterWin.lastAuctionResult?.amount).toBe(95);
    expect(afterWin.players[1].money).toBe(1405);
  });

  it('enforces Rulebook §10 (no trading groups with buildings) and §15 (no ending turn with negative cash)', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Alice', isAI: false },
      { name: 'Bob', isAI: false },
    ]);
    // Direct engine validation using fresh state
    const brown1Pos = 1;
    const brown2Pos = 3;
    const p1Id = 'p-1';
    const p2Id = 'p-2';
    const dummyEngineState = {
      ...useGameStore.getState().gameState!,
      phase: GamePhase.PLAYING,
      turn: 5,
      currentPlayerIndex: 0,
      activeDebt: {
        id: 'debt-end-turn-block',
        debtorId: p1Id,
        creditorId: p2Id,
        originalAmount: 50,
        paidAmount: 0,
        remainingAmount: 50,
        reason: 'Rent owed',
        createdAt: Date.now(),
        status: 'active' as const,
      },
      players: [
        {
          id: p1Id,
          name: 'Alice',
          color: '#10B981',
          money: 0,
          netWorth: 100,
          properties: [] as string[],
          position: 0,
          inJail: false,
          jailTurns: 0,
          getOutOfJailFreeCards: 0,
          isAI: false,
          isBankrupt: false,
          isConnected: true,
          playerIndex: 0,
        },
        {
          id: p2Id,
          name: 'Bob',
          color: '#F59E0B',
          money: 500,
          netWorth: 500,
          properties: [] as string[],
          position: 0,
          inJail: false,
          jailTurns: 0,
          getOutOfJailFreeCards: 0,
          isAI: false,
          isBankrupt: false,
          isConnected: true,
          playerIndex: 1,
        },
      ],
    };
    const b1 = dummyEngineState.board.find((p) => p.boardPosition === brown1Pos)!;
    const b2 = dummyEngineState.board.find((p) => p.boardPosition === brown2Pos)!;
    dummyEngineState.board = dummyEngineState.board.map((p) =>
      p.id === b1.id ? { ...p, ownerId: p1Id, houses: 1 } : p.id === b2.id ? { ...p, ownerId: p1Id, houses: 0 } : p
    );
    dummyEngineState.players[0].properties = [b1.id, b2.id];

    const engine = new GameEngine(dummyEngineState);
    // 1. Trading b2 while b1 in same group has a house must throw InvalidTradeError
    expect(() =>
      engine.applyMove({
        playerId: p1Id,
        turn: 5,
        phase: GamePhase.PLAYING,
        action: PlayerAction.PROPOSE_TRADE,
        data: {
          fromPlayerId: p1Id,
          toPlayerId: p2Id,
          offeredMoney: 0,
          requestedMoney: 50,
          offeredProperties: [b2.id],
          requestedProperties: [],
          offeredGetOutOfJailFree: 0,
          requestedGetOutOfJailFree: 0,
        },
      })
    ).toThrow(/buildings/i);

    // 2. Ending turn while money < 0 must throw InsufficientFundsError
    expect(() => engine.applyMove(createEndTurnMove(p1Id))).toThrow();
  });

  it('deducts rent from human visitor (pays AI) and AI visitor (pays human), and renders PAID vs COLLECT RENT on Board', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Human', isAI: false, color: '#10B981' },
      { name: 'Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
    ]);
    const base = useGameStore.getState().gameState!;
    const human = base.players[0];
    const bot = base.players[1];
    const prop = base.board.find((p) => p.boardPosition === 3)!; // Rent $4

    // Case A: Human lands on Bot's property -> pending 16s COLLECT • BOT alert until Bot collects dynamically
    const botOwnerState = {
      ...base,
      currentPlayerIndex: 0,
      board: base.board.map((p) => (p.id === prop.id ? { ...p, ownerId: bot.id } : p)),
      players: base.players.map((p) => (p.id === bot.id ? { ...p, properties: [prop.id] } : p)),
    };
    const rng1 = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3
    const rollHuman = createRollDiceMove(human.id);
    rollHuman.turn = botOwnerState.turn;
    const botOwnerEngine = new GameEngine(botOwnerState);
    const afterHumanLands = botOwnerEngine.applyMove(rollHuman);
    rng1.mockRestore();

    expect(afterHumanLands.players[0].money).toBe(1500);
    expect(afterHumanLands.players[1].money).toBe(1500);
    expect(afterHumanLands.lastRentEvent?.collected).toBe(false);

    // Payer perspective while AI decides: COLLECT • BOT / $4
    const { rerender } = render(
      React.createElement(Board, {
        gameState: afterHumanLands,
        currentPlayer: afterHumanLands.players[0],
        canCollectRent: false,
        activeRentAlert: {
          id: afterHumanLands.lastRentEvent!.id,
          propertyId: prop.id,
          boardPosition: 3,
          visitorName: 'Human',
          ownerName: 'Bot',
          ownerIsAI: true,
          collected: false,
          amount: 4,
        },
      })
    );
    expect(screen.getByText('COLLECT • BOT')).toBeInTheDocument();

    // AI evaluates dynamically and triggers COLLECT_RENT -> deducts Human $4, credits Bot $4
    const aiDecision = evaluateAIRentCollection(
      afterHumanLands,
      afterHumanLands.players[1],
      afterHumanLands.lastRentEvent!,
      1,
      () => 0.1
    );
    expect(aiDecision.collect).toBe(true);
    expect(aiDecision.delayMs).toBeGreaterThanOrEqual(900);
    const afterHumanPays = botOwnerEngine.applyMove({
      playerId: bot.id,
      turn: afterHumanLands.turn,
      phase: afterHumanLands.phase,
      action: PlayerAction.COLLECT_RENT,
      data: { rentId: afterHumanLands.lastRentEvent!.id },
    });
    expect(afterHumanPays.players[0].money).toBe(1496);
    expect(afterHumanPays.players[1].money).toBe(1504);

    // Collected view: PAID BOT / -$4
    rerender(
      React.createElement(Board, {
        gameState: afterHumanPays,
        currentPlayer: afterHumanPays.players[0],
        canCollectRent: false,
        activeRentAlert: {
          id: afterHumanPays.lastRentEvent!.id,
          propertyId: prop.id,
          boardPosition: 3,
          visitorName: 'Human',
          ownerName: 'Bot',
          collected: true,
          amount: 4,
        },
      })
    );
    expect(screen.getByText('PAID BOT')).toBeInTheDocument();
    expect(screen.getByText(/-\$4/)).toBeInTheDocument();

    // Case B: Bot lands on Human's property -> pending COLLECT RENT alert until owner clicks COLLECT_RENT (which debits Bot and credits Human atomically)
    const humanOwnerState = {
      ...base,
      currentPlayerIndex: 1,
      board: base.board.map((p) => (p.id === prop.id ? { ...p, ownerId: human.id } : p)),
      players: base.players.map((p) => (p.id === human.id ? { ...p, properties: [prop.id] } : p)),
    };
    const rng2 = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3
    const rollBot = createRollDiceMove(bot.id);
    rollBot.turn = humanOwnerState.turn;
    const engineBotPay = new GameEngine(humanOwnerState);
    const afterBotPays = engineBotPay.applyMove(rollBot);
    rng2.mockRestore();

    expect(afterBotPays.players[1].money).toBe(1500);
    expect(afterBotPays.players[0].money).toBe(1500);
    expect(afterBotPays.lastRentEvent?.collected).toBe(false);
    expect(afterBotPays.lastRentEvent?.pendingCredit).toBe(4);

    // COLLECT_RENT transfers $4 from Bot visitor to Human owner atomically
    const afterCollect = engineBotPay.applyMove({
      playerId: human.id,
      turn: afterBotPays.turn,
      phase: afterBotPays.phase,
      action: PlayerAction.COLLECT_RENT,
      data: { rentId: afterBotPays.lastRentEvent!.id },
    });
    expect(afterCollect.players[1].money).toBe(1496);
    expect(afterCollect.players[0].money).toBe(1504);
    expect(afterCollect.lastRentEvent?.collected).toBe(true);
    expect(afterCollect.lastRentEvent?.acknowledged).toBe(true);

    rerender(
      React.createElement(Board, {
        gameState: afterBotPays,
        currentPlayer: afterBotPays.players[0],
        canCollectRent: true,
        activeRentAlert: {
          id: afterBotPays.lastRentEvent!.id,
          propertyId: prop.id,
          boardPosition: 3,
          visitorName: 'Bot',
          ownerName: 'Human',
          amount: 4,
        },
      })
    );
    expect(screen.getByText('COLLECT RENT')).toBeInTheDocument();
    expect(screen.getByText(/\+\$4/)).toBeInTheDocument();

    // Multiple simultaneous visitors on the same property render stacked independent alerts
    const onCollectSpy = vi.fn();
    rerender(
      React.createElement(Board, {
        gameState: afterBotPays,
        currentPlayer: afterBotPays.players[0],
        onCollectRent: onCollectSpy,
        activeRentAlerts: [
          {
            id: 'rent-1',
            propertyId: prop.id,
            boardPosition: 3,
            visitorName: 'Visitor One',
            ownerName: 'Human',
            amount: 4,
            canCollect: true,
          },
          {
            id: 'rent-2',
            propertyId: prop.id,
            boardPosition: 3,
            visitorName: 'Visitor Two',
            ownerName: 'Human',
            amount: 4,
            canCollect: true,
          },
        ],
      })
    );
    const rentButtons = screen.getAllByText('COLLECT RENT');
    expect(rentButtons.length).toBe(2);
    fireEvent.click(rentButtons[0].closest('button')!);
    expect(onCollectSpy).toHaveBeenCalledWith('rent-1');
    fireEvent.click(rentButtons[1].closest('button')!);
    expect(onCollectSpy).toHaveBeenCalledWith('rent-2');
  });

  it('charges 10x dice roll when a player owns both Utilities', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Visitor', isAI: false },
      { name: 'Utility Baron', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);
    const state = useGameStore.getState().gameState!;
    const utilities = state.board.filter((p) => p.group === PropertyGroup.UTILITY);
    expect(utilities.length).toBe(2);

    const ownerId = state.players[1].id;
    const utilityIds = utilities.map((u) => u.id);
    const updatedBoard = state.board.map((p) =>
      utilityIds.includes(p.id) ? { ...p, ownerId } : p
    );
    const ownedUtility = updatedBoard.find((p) => p.id === utilities[0].id)!;
    const singleUtilityBoard = state.board.map((p) =>
      p.id === utilities[0].id ? { ...p, ownerId } : p
    );
    const dice = { die1: 3, die2: 5, isDouble: false, total: 8 };
    expect(calculateRent(ownedUtility, singleUtilityBoard, dice)).toBe(32);
    expect(calculateRent(ownedUtility, updatedBoard, dice)).toBe(80);
  });

  it('allows MORTGAGE_PROPERTY in JAIL_DECISION and clamps card transfers & auctionOnDecline: false', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'P1', isAI: false },
      { name: 'P2', isAI: false },
      { name: 'P3', isAI: false },
    ]);
    const base = useGameStore.getState().gameState!;
    const p1 = base.players[0];
    const p2 = base.players[1];
    const p3 = base.players[2];
    const cheapProp = base.board.find((p) => p.boardPosition === 1)!; // Mediterranean / price $60, mortgage $30

    // 1. MORTGAGE_PROPERTY works during GamePhase.JAIL_DECISION
    const jailState = {
      ...base,
      phase: GamePhase.JAIL_DECISION,
      currentPlayerIndex: 0,
      board: base.board.map((p) => (p.id === cheapProp.id ? { ...p, ownerId: p1.id } : p)),
      players: base.players.map((p, idx) =>
        idx === 0 ? { ...p, inJail: true, jailTurns: 2, money: 20, properties: [cheapProp.id] } : p
      ),
    };
    const afterMortgage = new GameEngine(jailState).applyMove({
      playerId: p1.id,
      turn: jailState.turn,
      phase: GamePhase.JAIL_DECISION,
      action: PlayerAction.MORTGAGE_PROPERTY,
      data: { propertyId: cheapProp.id },
    });
    expect(afterMortgage.players[0].money).toBe(20 + cheapProp.mortgageValue);

    // 2. receiveFromEachPlayer clamps to insolvent debtors (no fake cash created)
    const receiveState = {
      ...base,
      currentPlayerIndex: 0,
      chanceDeck: [
        {
          id: 'test-recv-each',
          type: 'chance' as const,
          text: 'Collect $50 from each player',
          action: { type: 'receiveFromEachPlayer' as const, amount: 50 },
        },
        ...base.chanceDeck,
      ],
      players: [
        { ...p1, position: 4, money: 100 }, // 4 + 3 = 7 (Chance)
        { ...p2, money: 10 },
        { ...p3, money: 100 },
      ],
    };
    const rngRecv = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3 -> pos 7
    const rollRecv = createRollDiceMove(p1.id);
    rollRecv.turn = receiveState.turn;
    const afterRecv = new GameEngine(receiveState).applyMove(rollRecv);
    rngRecv.mockRestore();
    // P2 only had $10 and no properties (clamped to $0 and bankrupted), P3 paid $50 -> P1 receives 10 + 50 = 60
    expect(afterRecv.players[0].money).toBe(160);
    expect(afterRecv.players[1].money).toBe(0);
    expect(afterRecv.players[1].isBankrupt).toBe(true);
    expect(afterRecv.players[2].money).toBe(50);

    // 3. payEachPlayer clamps to insolvent payer (no fake cash given to recipients)
    const payState = {
      ...base,
      currentPlayerIndex: 0,
      chanceDeck: [
        {
          id: 'test-pay-each',
          type: 'chance' as const,
          text: 'Pay $50 to each player',
          action: { type: 'payEachPlayer' as const, amount: 50 },
        },
        ...base.chanceDeck,
      ],
      players: [
        { ...p1, position: 4, money: 15 }, // 4 + 3 = 7 (Chance)
        { ...p2, money: 100 },
        { ...p3, money: 100 },
      ],
    };
    const rngPay = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const rollPay = createRollDiceMove(p1.id);
    rollPay.turn = payState.turn;
    const afterPay = new GameEngine(payState).applyMove(rollPay);
    rngPay.mockRestore();
    const totalRecipientGain =
      (afterPay.players[1].money - 100) + (afterPay.players[2].money - 100);
    expect(totalRecipientGain).toBe(15);

    // 4. auctionOnDecline: false leaves unaffordable unowned property unowned without starting an auction
    const noAuctionState = {
      ...base,
      rulesConfig: { ...base.rulesConfig, auctionOnDecline: false },
      currentPlayerIndex: 0,
      players: base.players.map((p, idx) => (idx === 0 ? { ...p, money: 10 } : p)),
    };
    const rngNoAuc = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // pos 3 ($60)
    const rollNoAuc = createRollDiceMove(p1.id);
    rollNoAuc.turn = noAuctionState.turn;
    const afterNoAuc = new GameEngine(noAuctionState).applyMove(rollNoAuc);
    rngNoAuc.mockRestore();
    expect(afterNoAuc.activeAuction).toBeUndefined();
    expect(afterNoAuc.phase).toBe(GamePhase.PLAYING);
    expect(afterNoAuc.board.find((p) => p.boardPosition === 3)?.ownerId).toBeNull();
  });

  it('locks passed bidders out of bidding even after minimizing and reopening Live Auction', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'You', isAI: false, color: '#10B981' },
      { name: 'Bot Alpha', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
      { name: 'Bot Beta', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#3B82F6' },
    ]);
    const s = useGameStore.getState().gameState!;
    const human = s.players[0];
    const bot1 = s.players[1];
    const bot2 = s.players[2];
    const prop = s.board.find((p) => p.boardPosition === 6)!;

    useGameStore.getState().applyRemoteGameState({
      ...s,
      phase: GamePhase.AUCTION,
      activeAuction: {
        id: 'auc-pass-lock',
        propertyId: prop.id,
        currentBid: 20,
        currentBidderId: bot1.id,
        isOpenBidding: true,
        bidders: [human.id, bot1.id, bot2.id],
        passedPlayerIds: [],
        startedAt: Date.now(),
        endsAt: Date.now() + 60000,
        status: 'active',
      },
    });

    // Human passes, closes modal, Bot 2 raises bid, then human reopens Live Auction
    await useGameStore.getState().passAuction(false, human.id);
    expect(useGameStore.getState().auctionPassedPlayerIds).toContain(human.id);

    useGameStore.getState().setShowAuctionModal(false);
    expect(useGameStore.getState().activeAuction?.id).toBe('auc-pass-lock');

    await useGameStore.getState().auctionBid('auc-pass-lock', 30, bot2.id);
    expect(useGameStore.getState().auctionPassedPlayerIds).toContain(human.id);
    expect(useGameStore.getState().gameState?.activeAuction?.passedPlayerIds).toContain(human.id);

    useGameStore.getState().setShowAuctionModal(true);
    // Attempting a late bid as the passed human must be ignored
    await useGameStore.getState().auctionBid('auc-pass-lock', 40, human.id);
    expect(useGameStore.getState().activeAuction?.currentBid).toBe(30);
    expect(useGameStore.getState().activeAuction?.currentBidderId).toBe(bot2.id);

    // AuctionModal must hide Bid & Pass inputs and show spectator lock message
    const latest = useGameStore.getState();
    render(
      React.createElement(AuctionModal, {
        open: true,
        gameState: latest.gameState!,
        currentPlayer: latest.gameState!.players[0],
        localPlayerId: human.id,
        activeAuction: latest.activeAuction,
        auctionOpenBidding: true,
        auctionPassedPlayerIds: latest.auctionPassedPlayerIds,
        isMyTurn: true,
        glassButtonClass: 'bg-white/10',
        onMinimize: vi.fn(),
        onBuyProperty: vi.fn(),
        onStartOpenAuction: vi.fn(),
        onAuctionBid: vi.fn(),
        onPassAuction: vi.fn(),
      })
    );
    expect(screen.getByText(/You passed on this auction/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Bid$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Pass$/i })).not.toBeInTheDocument();
  });

  it('shows BAIL $100 beside ROLL DOUBLES (JAIL) and cleanly ends game if transferMoney bankrupts active zero-asset player', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Jailbird', isAI: false, color: '#10B981' },
      { name: 'Warden', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
    ]);
    const state = useGameStore.getState().gameState!;
    const jailState = {
      ...state,
      players: state.players.map((p, i) =>
        i === 0 ? { ...p, inJail: true, position: 10, jailTurns: 1 } : p
      ),
    };
    const onAction = vi.fn();
    render(
      React.createElement(Board, {
        gameState: jailState,
        currentPlayer: jailState.players[0],
        isMyTurn: true,
        canRollDice: true,
        canPayBail: true,
        bailAmount: jailState.rulesConfig.bailAmount,
        onActionClick: onAction,
      })
    );
    expect(screen.getByRole('button', { name: /ROLL DOUBLES \(JAIL\)/i })).toBeInTheDocument();
    const bailBtn = screen.getByRole('button', { name: /BAIL \$100/i });
    fireEvent.click(bailBtn);
    expect(onAction).toHaveBeenCalledWith('payBail');

    // Active zero-asset player goes broke paying rent -> full GAME_OVER instead of soft-lock
    const p1 = state.players[0];
    const p2 = state.players[1];
    const mahal = state.board.find((p) => p.boardPosition === 3)!; // Rent $4
    const brokeState = {
      ...state,
      currentPlayerIndex: 0,
      board: state.board.map((p) => (p.id === mahal.id ? { ...p, ownerId: p2.id } : p)),
      players: [
        { ...p1, position: 0, money: 1, properties: [] },
        { ...p2, properties: [mahal.id], money: 1500 },
      ],
    };
    const rngBroke = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3
    const roll = createRollDiceMove(p1.id);
    roll.turn = brokeState.turn;
    const brokeEngine = new GameEngine(brokeState);
    const afterBrokeLand = brokeEngine.applyMove(roll);
    rngBroke.mockRestore();
    const afterBroke = brokeEngine.applyMove({
      playerId: p2.id,
      turn: afterBrokeLand.turn,
      phase: afterBrokeLand.phase,
      action: PlayerAction.COLLECT_RENT,
      data: { rentId: afterBrokeLand.lastRentEvent!.id },
    });
    expect(afterBroke.players[0].isBankrupt).toBe(true);
    expect(afterBroke.phase).toBe(GamePhase.GAME_OVER);
    expect(afterBroke.winnerId).toBe(p2.id);
  });

  it('enforces single Turn-1 roll on non-doubles, EXPIRE_RENT refund, 10% mortgaged trade fee, and offline Guest profile updates', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Starter', isAI: false },
      { name: 'Bot Next', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);
    // 1. Non-doubles turn 1 roll (1+2=3) must only allow one roll and advance to Bot on endTurn
    const rng = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    await useGameStore.getState().rollDice();
    rng.mockRestore();
    // Second roll attempt on same turn must be a no-op
    await useGameStore.getState().rollDice();
    expect(useGameStore.getState().gameState!.players[0].position).toBe(3);

    await useGameStore.getState().passAuction(true);
    expect(useGameStore.getState().possibleActions).not.toContain('rollDice');
    expect(useGameStore.getState().possibleActions).toContain('endTurn');
    await useGameStore.getState().endTurn();
    expect(useGameStore.getState().gameState!.currentPlayerIndex).toBe(1);

    // 2. EXPIRE_RENT expires an uncollected human-owner alert cleanly with $0 transferred
    const s2 = useGameStore.getState().gameState!;
    const p1 = s2.players[0];
    const p2 = s2.players[1];
    const prop = s2.board.find((p) => p.boardPosition === 3)!;
    const expireEngine = new GameEngine({
      ...s2,
      currentPlayerIndex: 1,
      diceRoll: undefined,
      board: s2.board.map((p) => (p.id === prop.id ? { ...p, ownerId: p1.id } : p)),
      players: s2.players.map((p) => (p.id === p1.id ? { ...p, properties: [prop.id] } : p)),
    });
    const rngExp = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const landed = expireEngine.applyMove(createRollDiceMove(p2.id));
    rngExp.mockRestore();
    expect(landed.players[1].money).toBe(1500);
    expect(landed.players[0].money).toBe(1500);
    // Premature expiry before 16s deadline must be rejected
    expect(() =>
      expireEngine.applyMove({
        playerId: p1.id,
        turn: landed.turn,
        phase: landed.phase,
        action: PlayerAction.EXPIRE_RENT,
        timestamp: (landed.lastRentEvent!.expiresAt ?? Date.now()) - 1000,
        data: { rentId: landed.lastRentEvent!.id },
      })
    ).toThrow('Rent window has not expired yet');

    // Post-deadline expiry succeeds and prevents subsequent collection
    const expired = expireEngine.applyMove({
      playerId: p1.id,
      turn: landed.turn,
      phase: landed.phase,
      action: PlayerAction.EXPIRE_RENT,
      timestamp: (landed.lastRentEvent!.expiresAt ?? Date.now()) + 100,
      data: { rentId: landed.lastRentEvent!.id },
    });
    expect(expired.players[1].money).toBe(1500);
    expect(expired.players[0].money).toBe(1500);
    expect(expired.lastRentEvent?.expired).toBe(true);
    // Collecting after expiration must reject cleanly without mutating cash
    expect(() =>
      expireEngine.applyMove({
        playerId: p1.id,
        turn: expired.turn,
        phase: expired.phase,
        action: PlayerAction.COLLECT_RENT,
        timestamp: (landed.lastRentEvent!.expiresAt ?? Date.now()) + 200,
        data: { rentId: landed.lastRentEvent!.id },
      })
    ).toThrow('Rent collection window has already expired');
    expect(expireEngine.getState().players[1].money).toBe(1500);
    expect(expireEngine.getState().players[0].money).toBe(1500);

    // 3. Mortgaged deed trade charges 10% Bank fee to receiver
    const mortgagedProp = s2.board.find((p) => p.boardPosition === 6)!; // price 100, mortgage 50 -> fee 5
    const tradeEngine = new GameEngine({
      ...s2,
      currentPlayerIndex: 0,
      phase: GamePhase.PLAYING,
      board: s2.board.map((p) =>
        p.id === mortgagedProp.id ? { ...p, ownerId: p1.id, isMortgaged: true } : p
      ),
      players: s2.players.map((p) =>
        p.id === p1.id ? { ...p, properties: [mortgagedProp.id], money: 1500 } : { ...p, money: 1500 }
      ),
    });
    const proposed = tradeEngine.applyMove({
      playerId: p1.id,
      turn: s2.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.PROPOSE_TRADE,
      data: {
        fromPlayerId: p1.id,
        toPlayerId: p2.id,
        offeredMoney: 0,
        requestedMoney: 40,
        offeredProperties: [mortgagedProp.id],
        requestedProperties: [],
        offeredGetOutOfJailFree: 0,
        requestedGetOutOfJailFree: 0,
      },
    });
    const accepted = tradeEngine.applyMove({
      playerId: p2.id,
      turn: s2.turn,
      phase: GamePhase.TRADING,
      action: PlayerAction.ACCEPT_TRADE,
      data: { tradeId: proposed.activeTrade!.id },
    });
    // P2 paid $40 trade cash + 10% ($5) mortgage transfer fee = $1455
    expect(accepted.players[1].money).toBe(1455);

    // 4. Guest profile updates work cleanly offline
    await useAuthStore.getState().guestLogin('SoloGuest');
    await useAuthStore.getState().updateProfile({ username: 'RenamedGuest' });
    expect(useAuthStore.getState().user?.username).toBe('RenamedGuest');
    expect(useAuthStore.getState().isGuest).toBe(true);
  });

  it('settles debt via mortgage/sell/debt-trade atomically with non-negative cash & ledger reconciliation', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Debtor Human', isAI: false, color: '#10B981' },
      { name: 'Creditor AI', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
      { name: 'Buyer Friend', isAI: false, color: '#2563EB' },
    ]);
    const base = useGameStore.getState().gameState!;
    const debtor = base.players[0];
    const creditor = base.players[1];
    const buyer = base.players[2];

    const sunset = base.board.find((p) => p.boardPosition === 1)!; // price 60
    const hotelRow = base.board.find((p) => p.boardPosition === 39)!; // price 400, base rent $50 (with monopoly $100)
    const diamondRow = base.board.find((p) => p.boardPosition === 37)!; // Dark blue pair

    // Setup: Debtor starts at pos 37 with $40 cash + owns Sunset ($60); Creditor owns Dark Blue monopoly ($100 rent!)
    const debtScenarioState = {
      ...base,
      currentPlayerIndex: 0,
      turn: 4,
      board: base.board.map((p) => {
        if (p.id === sunset.id) return { ...p, ownerId: debtor.id };
        if (p.id === hotelRow.id || p.id === diamondRow.id) return { ...p, ownerId: creditor.id };
        return p;
      }),
      players: [
        { ...debtor, position: 37, money: 40, properties: [sunset.id] },
        { ...creditor, money: 1500, properties: [hotelRow.id, diamondRow.id] },
        { ...buyer, money: 1500, properties: [] },
      ],
    };

    const engine = new GameEngine(debtScenarioState);
    const rng = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0); // 1+1=2 -> lands on 39 ($100 rent!)
    const afterLanding = engine.applyMove(createRollDiceMove(debtor.id));
    rng.mockRestore();

    const pendingRent = (afterLanding.rentEvents ?? []).find((r) => r.status === 'pending');
    expect(pendingRent?.amount).toBe(100);

    // Creditor collects rent (same 16s prompt flow for AI & human owners) -> triggers debt creation
    const afterRent = engine.applyMove({
      playerId: creditor.id,
      turn: afterLanding.turn,
      phase: afterLanding.phase,
      action: PlayerAction.COLLECT_RENT,
      data: { rentId: pendingRent!.id },
    });

    // Debtor paid all $40 cash (now $0, NEVER negative), Creditor got $40 immediately, $60 tracked in activeDebt
    expect(afterRent.players[0].money).toBe(0);
    expect(afterRent.players[1].money).toBe(1540);
    expect(afterRent.activeDebt?.debtorId).toBe(debtor.id);
    expect(afterRent.activeDebt?.creditorId).toBe(creditor.id);
    expect(afterRent.activeDebt?.originalAmount).toBe(100);
    expect(afterRent.activeDebt?.paidAmount).toBe(40);
    expect(afterRent.activeDebt?.remainingAmount).toBe(60);

    // Debtor cannot end turn while activeDebt remains
    expect(() => engine.applyMove(createEndTurnMove(debtor.id))).toThrow();

    // Debtor proposes asset-for-cash trade while in debt ($0 cash + Sunset for $150 from Buyer)
    const proposed = engine.applyMove({
      playerId: debtor.id,
      turn: afterRent.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.PROPOSE_TRADE,
      data: {
        fromPlayerId: debtor.id,
        toPlayerId: buyer.id,
        offeredMoney: 0,
        requestedMoney: 150,
        offeredProperties: [sunset.id],
        requestedProperties: [],
        offeredGetOutOfJailFree: 0,
        requestedGetOutOfJailFree: 0,
      },
    });
    expect(proposed.activeTrade).toBeDefined();

    // Buyer accepts -> $150 paid to Debtor -> auto-settles remaining $60 debt to Creditor -> Debtor keeps $90!
    const settled = engine.applyMove({
      playerId: buyer.id,
      turn: proposed.turn,
      phase: GamePhase.TRADING,
      action: PlayerAction.ACCEPT_TRADE,
      data: { tradeId: proposed.activeTrade!.id },
    });

    expect(settled.activeDebt).toBeUndefined();
    expect(settled.players[0].money).toBe(90);
    expect(settled.players[1].money).toBe(1600); // Full $100 rent received ($40 + $60)!
    expect(settled.players[2].money).toBe(1350);
    expect(settled.players[2].properties).toContain(sunset.id);
    expect(settled.transactions?.some((t) => t.reason === 'debt_settlement' && t.actualAmount === 60)).toBe(true);
  });

  it('enforces idempotent move execution, monotonic P2P stateVersion sync, serialization fidelity, and UI dismissal guards', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Peer One', isAI: false, color: '#10B981' },
      { name: 'Peer Two', isAI: false, color: '#EF4444' },
    ]);
    const initial = useGameStore.getState().gameState!;
    const p1 = initial.players[0];
    const engine = new GameEngine(initial);

    // 1. Idempotency key prevents double debit / double roll execution
    const rng = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3
    const m1 = engine.applyMove({
      playerId: p1.id,
      turn: initial.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.ROLL_DICE,
      data: { idempotencyKey: 'dup-roll-1' },
    });
    rng.mockRestore();
    const versionAfterFirst = m1.stateVersion;
    const mDup = engine.applyMove({
      playerId: p1.id,
      turn: m1.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.ROLL_DICE,
      data: { idempotencyKey: 'dup-roll-1' },
    });
    expect(mDup.stateVersion).toBe(versionAfterFirst);
    expect(mDup.moveLog.length).toBe(m1.moveLog.length);

    // 2. Serialization preserves stateVersion & activeAuction & transactions
    const roundTripped = deserializeGameState(serializeGameState(m1));
    expect(roundTripped.stateVersion).toBe(versionAfterFirst);
    expect(roundTripped.activeAuction?.propertyId).toBe(m1.activeAuction?.propertyId);

    // 3. Monotonic stateVersion prevents stale P2P overwrite even with identical moveLog lengths
    useGameStore.getState().applyRemoteGameState({ ...m1, stateVersion: 10 });
    expect(useGameStore.getState().gameState?.stateVersion).toBe(10);
    useGameStore.getState().applyRemoteGameState({ ...initial, stateVersion: 9 });
    expect(useGameStore.getState().gameState?.stateVersion).toBe(10);

    // 4. Dismissible board notification & Escape-closable Modal
    const onDismiss = vi.fn();
    render(
      React.createElement(Board, {
        gameState: m1,
        currentPlayer: m1.players[0],
        boardNotification: { id: 'notif-1', text: 'Test banner above logo', tone: 'chance' },
        onDismissNotification: onDismiss,
      })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);

    const onModalClose = vi.fn();
    render(
      React.createElement(
        Modal,
        {
          isOpen: true,
          onClose: onModalClose,
          title: 'Esc Modal',
        } as unknown as React.ComponentProps<typeof Modal>,
        React.createElement('p', null, 'Body')
      )
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onModalClose).toHaveBeenCalledTimes(1);
  });

  it('enforces 3 consecutive doubles Go To Jail reset and allows AI counter-offer within $0-cash debtor limits', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Debtor Human', isAI: false, color: '#10B981' },
      { name: 'AI Shark', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
    ]);
    const base = useGameStore.getState().gameState!;
    const human = base.players[0];
    const ai = base.players[1];

    // 1. 3rd consecutive doubles (when doublesRollAgain rule enabled) -> straight to Jail, no movement/GO
    const near3Doubles = {
      ...base,
      rulesConfig: { ...base.rulesConfig, doublesRollAgain: true },
      currentPlayerIndex: 0,
      doublesCount: 2,
      players: base.players.map((p, i) => (i === 0 ? { ...p, position: 38, money: 1500 } : p)),
    };
    const rng3 = vi.spyOn(Math, 'random').mockReturnValueOnce(0.5).mockReturnValueOnce(0.5); // 4+4 double
    const after3 = new GameEngine(near3Doubles).applyMove(createRollDiceMove(human.id));
    rng3.mockRestore();
    expect(after3.players[0].inJail).toBe(true);
    expect(after3.players[0].position).toBe(10);
    expect(after3.players[0].money).toBe(1500); // NO GO salary!
    expect(after3.doublesCount).toBe(0);
    expect(after3.phase).toBe(GamePhase.TURN_END);

    // 2. When Bot finishes turn back to Human, store unlocks ROLL DICE cleanly without refresh
    await useGameStore.getState().startLocalGame([
      { name: 'HumanTurn', isAI: false, color: '#10B981' },
      { name: 'BotTurn', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
    ]);
    const stTurn = useGameStore.getState().gameState!;
    const botP = stTurn.players[1];
    const rH = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    await useGameStore.getState().rollDice();
    rH.mockRestore();
    await useGameStore.getState().passAuction(true);
    await useGameStore.getState().endTurn();
    expect(useGameStore.getState().gameState?.currentPlayerIndex).toBe(1);
    const rB = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    await useGameStore.getState().makeMove({
      playerId: botP.id,
      turn: useGameStore.getState().gameState!.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.ROLL_DICE,
      data: {},
    });
    rB.mockRestore();
    await useGameStore.getState().passAuction(true, botP.id);
    await useGameStore.getState().makeMove({
      playerId: botP.id,
      turn: useGameStore.getState().gameState!.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.END_TURN,
      data: {},
    });
    expect(useGameStore.getState().isMyTurn).toBe(true);
    expect(useGameStore.getState().diceRolling).toBe(false);
    expect(useGameStore.getState().possibleActions).toContain('rollDice');

    // 2. AI evaluates debt asset-for-cash offer without generating negative/impossible counter cash
    const sunset = base.board.find((p) => p.boardPosition === 1)!;
    const evalState = {
      ...base,
      board: base.board.map((p) => (p.id === sunset.id ? { ...p, ownerId: human.id } : p)),
      players: [
        { ...human, money: 0, properties: [sunset.id] },
        { ...ai, money: 1500, properties: [] },
      ],
    };
    const evalRes = evaluateAITradeOffer(
      evalState,
      evalState.players[1],
      {
        id: 't-debt-1',
        fromPlayerId: human.id,
        toPlayerId: ai.id,
        offeredMoney: 0,
        requestedMoney: 120,
        offeredProperties: [sunset.id],
        requestedProperties: [],
        offeredGetOutOfJailFree: 0,
        requestedGetOutOfJailFree: 0,
        status: 'pending',
        createdAt: Date.now(),
        expiresAt: Date.now() + 30000,
      },
      () => 0.1
    );
    expect(['accept', 'counter', 'reject']).toContain(evalRes.decision);
    if (evalRes.decision === 'counter') {
      expect(evalRes.counterOffer.requestedMoney).toBe(0);
      expect(evalRes.counterOffer.offeredMoney).toBeLessThanOrEqual(ai.money);
    }
  });

  it('blocks buying after passing property and renders debtResolutionOverlay inside Board center', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Hero', isAI: false },
      { name: 'Rival', isAI: false },
    ]);
    const r = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // pos 3
    await useGameStore.getState().rollDice();
    r.mockRestore();
    const afterLand = useGameStore.getState().gameState!;
    const prop = afterLand.board.find((p) => p.id === afterLand.activeAuction!.propertyId)!;

    // Pass without auction -> sets declinedPropertyIdThisTurn so buyProperty after passing cannot sneak-buy
    await useGameStore.getState().passAuction(true);
    const afterPass = useGameStore.getState().gameState!;
    expect(afterPass.declinedPropertyIdThisTurn).toBe(prop.id);

    await useGameStore.getState().buyProperty(prop.id);
    expect(useGameStore.getState().gameState?.board.find((p) => p.id === prop.id)?.ownerId).toBeNull();
    expect(useGameStore.getState().connectionError).toBeTruthy();

    // Board renders debtResolutionOverlay inside .gs-board-center (not beside the board)
    const { container } = render(
      React.createElement(Board, {
        gameState: afterPass,
        currentPlayer: afterPass.players[0],
        debtResolutionOverlay: React.createElement('div', null, 'Debt Resolution: Hero owes $100'),
      })
    );
    const center = container.querySelector('.gs-board-center');
    expect(center?.textContent).toContain('Debt Resolution: Hero owes $100');
  });

  it('supports one-step bonus roll trigger, MoveActionResult, persistent multi-offer Trade Inbox, live avatars, and spectator locks', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Alice', isAI: false, color: '#10B981' },
      { name: 'Bob', isAI: false, color: '#2563EB' },
    ]);
    const base = useGameStore.getState().gameState!;
    const p1 = base.players[0];
    const p2 = base.players[1];
    const propA = base.board.find((p) => p.boardPosition === 1)!;
    const propB = base.board.find((p) => p.boardPosition === 3)!;
    const propC = base.board.find((p) => p.boardPosition === 6)!;

    // Seed a doubles bonus roll and verify Board shows ROLL AGAIN (DOUBLES!) and fires 'rollBonusDice' in one click
    useGameStore.getState().applyRemoteGameState({
      ...base,
      stateVersion: (base.stateVersion ?? 0) + 1,
      turn: 4,
      phase: GamePhase.TURN_END,
      diceRoll: { die1: 2, die2: 2, total: 4, isDouble: true },
      doublesCount: 1,
      rollsUsedThisTurn: 1,
      rollOpportunityId: 'opp-ui-1',
      players: [
        { ...p1, properties: [propA.id] },
        { ...p2, properties: [propB.id, propC.id] },
      ],
      board: base.board.map((p) => {
        if (p.id === propA.id) return { ...p, ownerId: p1.id };
        if (p.id === propB.id || p.id === propC.id) return { ...p, ownerId: p2.id };
        return p;
      }),
    });

    const onActionSpy = vi.fn();
    const sBonus = useGameStore.getState().gameState!;
    const { rerender } = render(
      React.createElement(Board, {
        gameState: sBonus,
        currentPlayer: sBonus.players[0],
        canRollDice: false,
        canEndTurn: true,
        isMyTurn: true,
        onActionClick: onActionSpy,
      })
    );
    const bonusBtn = screen.getByText('ROLL AGAIN (DOUBLES!)');
    fireEvent.click(bonusBtn);
    expect(onActionSpy).toHaveBeenCalledWith('rollBonusDice');

    // Non-doubles roll does NOT show bonus roll even if extraRollGrantedThisTurn were stale
    rerender(
      React.createElement(Board, {
        gameState: {
          ...sBonus,
          diceRoll: { die1: 1, die2: 2, total: 3, isDouble: false },
          extraRollGrantedThisTurn: false,
        },
        currentPlayer: sBonus.players[0],
        canRollDice: false,
        canEndTurn: true,
        isMyTurn: true,
        onActionClick: onActionSpy,
      })
    );
    expect(screen.getByText('END TURN')).toBeInTheDocument();

    // Execute one-step rollDice(true) directly and confirm explicit MoveActionResult
    const rng = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3
    const rollRes = await useGameStore.getState().rollDice(true);
    rng.mockRestore();
    expect(rollRes.status).toBe('committed');
    expect(useGameStore.getState().gameState?.rollsUsedThisTurn).toBe(2);

    // Propose two concurrent trades and close Trade modal -> pendingTrades remain intact in Inbox
    const r1 = await useGameStore.getState().proposeTrade(
      {
        fromPlayerId: p1.id,
        toPlayerId: p2.id,
        offeredMoney: 0,
        requestedMoney: 0,
        offeredProperties: [propA.id],
        requestedProperties: [propB.id],
        offeredGetOutOfJailFree: 0,
        requestedGetOutOfJailFree: 0,
      },
      p1.id
    );
    const r2 = await useGameStore.getState().proposeTrade(
      {
        fromPlayerId: p1.id,
        toPlayerId: p2.id,
        offeredMoney: 25,
        requestedMoney: 0,
        offeredProperties: [propA.id],
        requestedProperties: [propC.id],
        offeredGetOutOfJailFree: 0,
        requestedGetOutOfJailFree: 0,
      },
      p1.id
    );
    expect(r1.status).toBe('committed');
    expect(r2.status).toBe('committed');
    expect(useGameStore.getState().gameState?.pendingTrades?.length).toBe(2);

    useGameStore.getState().setShowTradeModal(false);
    expect(useGameStore.getState().showTradeModal).toBe(false);
    expect(useGameStore.getState().gameState?.pendingTrades?.length).toBe(2);

    // Live avatar update preserves across remote sync without full loss
    useGameStore.getState().updatePlayerProfile(p1.id, { avatarUrl: 'data:image/jpeg;base64,AAA' });
    expect(useGameStore.getState().gameState?.players[0].avatarUrl).toBe('data:image/jpeg;base64,AAA');

    // Render TradeCenterModal with two pending offers -> displays queue pills (#1, #2)
    const gsTrades = useGameStore.getState().gameState!;
    render(
      React.createElement(TradeCenterModal, {
        open: true,
        initialTab: 'active',
        gameState: gsTrades,
        localPlayer: gsTrades.players[1],
        activeTrade: gsTrades.pendingTrades![0],
        tradeTargetId: gsTrades.players[0].id,
        offerCash: '0',
        requestCash: '0',
        offerProps: [],
        requestProps: [],
        groupColors: {
          brown: '#7C3F1D',
          light_blue: '#38BDF8',
          pink: '#EC4899',
          orange: '#F97316',
          red: '#EF4444',
          yellow: '#FACC15',
          green: '#22C55E',
          dark_blue: '#1D6FB8',
          railroad: '#0F172A',
          utility: '#0EA5E9',
        } as any,
        glassButtonClass: '',
        onChangeTargetId: vi.fn(),
        onChangeOfferCash: vi.fn(),
        onChangeRequestCash: vi.fn(),
        onToggleOfferProp: vi.fn(),
        onToggleRequestProp: vi.fn(),
        onClose: vi.fn(),
        onSubmitPropose: vi.fn().mockResolvedValue(undefined),
        onAccept: vi.fn(),
        onReject: vi.fn(),
        onCounter: vi.fn(),
      })
    );
    expect(screen.getByText(/#1: Alice → Bob/)).toBeTruthy();
    expect(screen.getByText(/#2: Alice → Bob/)).toBeTruthy();

    // Spectator mode blocks all mutations and hides action controls on Board
    useGameStore.getState().setSpectatorMode(true);
    expect(useGameStore.getState().isSpectator).toBe(true);
    expect(useGameStore.getState().isMyTurn).toBe(false);
    const specRoll = await useGameStore.getState().rollDice();
    const specTrade = await useGameStore.getState().acceptTrade(gsTrades.pendingTrades![0].id, p2.id);
    const specBankrupt = await useGameStore.getState().declareBankruptcy(p1.id);
    expect(specRoll.status).toBe('rejected');
    expect(specTrade.status).toBe('rejected');
    expect(specBankrupt.status).toBe('rejected');

    rerender(
      React.createElement(Board, {
        gameState: gsTrades,
        currentPlayer: gsTrades.players[0],
        canRollDice: true,
        canEndTurn: true,
        isMyTurn: true,
        isSpectator: true,
      })
    );
    expect(screen.getByText(/Spectator View/)).toBeTruthy();
    expect(screen.queryByText('ROLL DICE')).toBeNull();
    useGameStore.getState().setSpectatorMode(false);
  });

  it('commits Quick Match only after all selected seats acknowledge and times out otherwise', async () => {
      vi.useFakeTimers();
      const publishes: Array<{ topic: string; type: string }> = [];
      const relay = Object.assign(new EventEmitter(), {
        connected: true,
        end: vi.fn(),
        subscribe: (topics: string[], options: { qos: number }, callback: (
          error: null, grants: { qos: number }[],
        ) => void) => callback(null, topics.map(() => ({ qos: options.qos }))),
        publish: (topic: string, raw: string, _options: object, callback?: (error?: Error) => void) => {
          if (raw) publishes.push({ topic, type: JSON.parse(raw).type });
          callback?.();
        },
      });
      const connect = vi.spyOn(mqtt, 'connect').mockReturnValue(relay as unknown as ReturnType<typeof mqtt.connect>);
      const peers = [TAB_CLIENT_ID, 'guest-1', 'guest-2'];
      const session = joinOnlineQueue({
        id: TAB_CLIENT_ID, name: 'Host', color: '#10B981', isReady: true, joinedAt: Date.now(),
      }, { onQueueChange: vi.fn(), onMatchStart: vi.fn() });
      const state = createLocalMatchState(peers.map((id) => ({ name: id, isAI: false, clientId: id })));
      const payload = { gameId: state.id, roomCode: 'QM-TEST', gameState: state, playerIds: peers };
      try {
        relay.emit('connect');
        const [hostPublication] = publishes;
        const rosterPrefix = hostPublication.topic.slice(0, hostPublication.topic.lastIndexOf('/'));
        const readyAt = Date.now();
        for (const id of peers.slice(1)) {
          relay.emit('message', `${rosterPrefix}/${id}`, Buffer.from(JSON.stringify({
            id, name: id, color: '#10B981', isReady: true,
            joinedAt: readyAt, updatedAt: readyAt, readyAt,
          })));
        }
        const start = session.startMatch(payload);
        const prepare = publishes.find(({ type }) => type === 'prepare');
        expect(prepare).toBeDefined();
        const acknowledge = (memberId: string, gameId = payload.gameId) =>
          relay.emit('message', prepare!.topic, Buffer.from(JSON.stringify({ type: 'ack', gameId, memberId })));
        acknowledge('guest-1');
        acknowledge('guest-1');
        acknowledge('guest-2', 'different-game');
        await vi.advanceTimersByTimeAsync(800);
        expect(publishes.filter(({ type }) => type === 'prepare')).toHaveLength(2);
        expect(publishes.some(({ type }) => type === 'commit')).toBe(false);
        acknowledge('guest-2');
        await expect(start).resolves.toBe(true);
        expect(publishes.filter(({ type }) => type === 'commit')).toHaveLength(1);

        const nextState = createLocalMatchState(peers.map((id) => ({ name: id, isAI: false, clientId: id })));
        const failed = session.startMatch({ ...payload, gameId: nextState.id, gameState: nextState });
        expect(publishes.filter(({ type }) => type === 'prepare')).toHaveLength(3);
        await vi.advanceTimersByTimeAsync(ONLINE_MATCH_START_TIMEOUT_MS);
        await expect(failed).resolves.toBe(false);
        expect(publishes.filter(({ type }) => type === 'commit')).toHaveLength(1);
      } finally {
        session.leave();
        connect.mockRestore();
        vi.useRealTimers();
      }
  });

  it('routes non-host P2P actions via host ACTION_REQUEST/ACTION_ACK and rejects unauthorized senders', async () => {
    markRoomHost('RMHOST', false);
    saveRoomMeta({
      code: 'RMHOST', visibility: 'public', name: 'Test Room', hostName: 'Host',
      hostClientId: 'host-device', createdAt: Date.now(),
    });
    const relay = Object.assign(new EventEmitter(), {
      connected: true,
      end: vi.fn(),
      subscribe: (topics: string[], options: { qos: number }, callback: (
        error: null, grants: { qos: number }[]
      ) => void) => callback(null, topics.map(() => ({ qos: options.qos }))),
      publish: vi.fn((topic: string, raw: string) => {
        const { payload } = JSON.parse(raw);
        if (payload.type !== 'ACTION_REQUEST') return;
        const state = useGameStore.getState().gameState!;
        const respond = (sender: string, turn: number, targetClientId = payload.senderClientId) => relay.emit('message', topic, Buffer.from(JSON.stringify({
          id: `ack-${sender}-${targetClientId}`, sender,
          payload: {
            type: 'ACTION_ACK', requestId: payload.requestId, targetClientId,
            result: { status: 'committed' },
            gameState: { ...state, turn, stateVersion: (state.stateVersion ?? 0) + 1 },
          },
        })));
        respond('host-device', 98, 'other-guest');
        respond('unrelated-client', 99);
        respond('host-device', 2);
      }),
    });
    const connect = vi.spyOn(mqtt, 'connect').mockReturnValue(relay as unknown as ReturnType<typeof mqtt.connect>);
    const observedAcks: string[] = [];
    const unsub = openRoomChannel('RMHOST', (message) => {
      if (message.type === 'ACTION_ACK') observedAcks.push(message.targetClientId);
    }, { isHost: false });
    relay.emit('connect');
    relay.emit('message', 'greedstreet/v1/rooms/RMHOST/events', Buffer.from(JSON.stringify({
      id: 'room-meta-test', sender: 'host-device', payload: {
        type: 'ROOM_META', meta: {
          code: 'RMHOST', visibility: 'public', name: 'Test Room', hostName: 'Host',
          hostClientId: 'host-device', createdAt: Date.now(),
        },
      },
    })));

    await useGameStore.getState().startLocalGame([
      { name: 'HostPlayer', isAI: false, clientId: 'host-device', color: '#10B981' },
      { name: 'GuestPlayer', isAI: false, clientId: TAB_CLIENT_ID, color: '#2563EB' },
    ]);
    // Set turn to GuestPlayer and route via RMHOST P2P transport
    const gs = useGameStore.getState().gameState!;
    useGameStore.getState().setActiveRoomCode('RMHOST');
    useGameStore.getState().applyRemoteGameState({
      ...gs,
      currentPlayerIndex: 1,
    });

    const res = await useGameStore.getState().endTurn();
    expect(relay.publish).toHaveBeenCalledWith(
      'greedstreet/v1/rooms/RMHOST/events', expect.stringContaining('ACTION_REQUEST'), { qos: 1 }, expect.any(Function)
    );
    expect(res.status).toBe('committed');
    expect(useGameStore.getState().gameState?.turn).toBe(2);
    expect(observedAcks).toEqual([TAB_CLIENT_ID]);

    connect.mockRestore();
    unsub();
    closeRoomChannel('RMHOST');
    markRoomHost('RMHOST', false);
  });

  it('rejects forged non-host STATE_SYNC, enforces host-offline locks, restores turns from TRADING, syncs versioned avatars out-of-band, and locks Spectator PropertyDetail', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'HostHero', isAI: false, clientId: TAB_CLIENT_ID, color: '#10B981' },
      { name: 'PeerFriend', isAI: false, clientId: 'peer-client-2', color: '#2563EB' },
    ]);
    const initial = useGameStore.getState().gameState!;
    const p1 = initial.players[0];
    const p2 = initial.players[1];
    const propA = initial.board.find((p) => p.boardPosition === 1)!;
    const propB = initial.board.find((p) => p.boardPosition === 3)!;

    // 1. Proposing a trade must NEVER strip 'rollDice' from possibleActions (root fix for missing Roll button!)
    useGameStore.getState().applyRemoteGameState({
      ...initial,
      stateVersion: (initial.stateVersion ?? 0) + 1,
      players: [
        { ...p1, properties: [propA.id] },
        { ...p2, properties: [propB.id] },
      ],
      board: initial.board.map((p) => {
        if (p.id === propA.id) return { ...p, ownerId: p1.id };
        if (p.id === propB.id) return { ...p, ownerId: p2.id };
        return p;
      }),
    });
    await useGameStore.getState().proposeTrade(
      {
        fromPlayerId: p1.id,
        toPlayerId: p2.id,
        offeredMoney: 0,
        requestedMoney: 0,
        offeredProperties: [propA.id],
        requestedProperties: [propB.id],
        offeredGetOutOfJailFree: 0,
        requestedGetOutOfJailFree: 0,
      },
      p1.id
    );
    expect(useGameStore.getState().gameState?.phase).toBe(GamePhase.TRADING);
    expect(useGameStore.getState().possibleActions).toContain('rollDice');

    // 2. Forged STATE_SYNC from non-host peer must be rejected and preserve authoritative turn & cash
    const authVer = useGameStore.getState().gameState!.stateVersion!;
    useGameStore.getState().applyRemoteGameState(
      {
        ...useGameStore.getState().gameState!,
        stateVersion: authVer + 50,
        turn: 99,
        players: useGameStore.getState().gameState!.players.map((pl) => ({ ...pl, money: 99999 })),
      },
      'malicious-forger-client'
    );
    expect(useGameStore.getState().gameState?.turn).toBe(1);
    expect(useGameStore.getState().gameState?.players[0].money).toBe(1500);
    expect(useGameStore.getState().connectionError).toMatch(/unauthorized/i);

    // 3. Out-of-band versioned avatar stripping & cache invalidation + unauthorized AVATAR_SYNC check
    const bigDataUrl = 'data:image/jpeg;base64,' + 'A'.repeat(400);
    useGameStore.getState().updatePlayerProfile(p1.id, { avatarUrl: bigDataUrl });
    const v1State = useGameStore.getState().gameState!;
    const ver1 = v1State.players[0].avatarVersion!;
    expect(ver1).toBeGreaterThanOrEqual(1);
    expect(v1State.turn).toBe(1); // Does not reset match state
    const stripped = stripLocalAvatarsForSync(v1State);
    expect(stripped.players[0].avatarUrl).toBeUndefined(); // Base64 omitted from STATE_SYNC frame!
    expect(stripped.players[0].avatarVersion).toBe(ver1);
    const rehydrated = hydrateAvatarsFromCache(stripped);
    expect(rehydrated.players[0].avatarUrl).toBe(bigDataUrl);

    // Cache invalidation on avatar update + reject spoofed sender
    const newerDataUrl = 'data:image/jpeg;base64,' + 'B'.repeat(400);
    useGameStore.getState().applyAvatarSync(p1.id, ver1 + 1, newerDataUrl, 'wrong-impersonator');
    expect(useGameStore.getState().gameState?.players[0].avatarUrl).toBe(bigDataUrl);
    useGameStore.getState().updatePlayerProfile(p1.id, { avatarUrl: newerDataUrl });
    const ver2 = useGameStore.getState().gameState!.players[0].avatarVersion!;
    expect(ver2).toBeGreaterThan(ver1);
    expect(getCachedPlayerAvatar(p1.id, ver1)).toBeUndefined(); // old version invalidated
    expect(getCachedPlayerAvatar(p1.id, ver2)).toBe(newerDataUrl);
    cachePlayerAvatar(p1.id, ver2, undefined);

    // 4. Register spectator at runtime & verify PropertyDetail + store enforcement
    useGameStore.getState().registerSpectator({
      id: 'runtime-spec-1',
      name: 'LiveSpectator',
      clientId: 'spectator-device-9',
      joinedAt: Date.now(),
    });
    expect(useGameStore.getState().gameState?.spectators?.some((s) => s.id === 'runtime-spec-1')).toBe(true);
    useGameStore.getState().setSpectatorMode(true);
    const { container } = render(
      React.createElement(PropertyDetail, {
        property: propA,
        gameState: useGameStore.getState().gameState!,
        currentPlayer: useGameStore.getState().gameState!.players[0],
        isSpectator: true,
        onClose: vi.fn(),
        onAction: vi.fn(),
      })
    );
    expect(container.textContent).toContain('Spectator View');
    expect(screen.queryByText('BUY')).toBeNull();
    useGameStore.getState().setSpectatorMode(false);
    useGameStore.getState().removeSpectator('runtime-spec-1');
    expect(useGameStore.getState().gameState?.spectators?.length).toBe(0);

    // 5. Host offline guard blocks remote peer actions cleanly & clears lock on reconnect
    markRoomHost('RMOFF', false);
    const unsubOff = openRoomChannel('RMOFF', () => {}, { isHost: false });
    useGameStore.getState().setActiveRoomCode('RMOFF');
    useGameStore.getState().setRoomTransportStatus('host_offline');
    const offRes = await useGameStore.getState().endTurn();
    expect(offRes.status).toBe('rejected');
    expect(offRes.reasonCode).toBe('HOST_OFFLINE');
    useGameStore.getState().setRoomTransportStatus('connected');
    // Reconnect snapshot clears any stuck pending lock and restores turn
    useGameStore.getState().applyRemoteGameState(
      {
        ...useGameStore.getState().gameState!,
        stateVersion: (useGameStore.getState().gameState?.stateVersion ?? 0) + 1,
      },
      TAB_CLIENT_ID
    );
    expect(useGameStore.getState().isMovePending).toBe(false);
    // 6. Explicit avatar clear contract & monotonic version stale/duplicate rejection
    useGameStore.getState().updatePlayerProfile(p1.id, { avatarUrl: null, avatarCleared: true });
    const clearedPlayer = useGameStore.getState().gameState!.players[0];
    const clearedVer = clearedPlayer.avatarVersion!;
    expect(clearedPlayer.avatarUrl).toBeNull();
    expect(clearedPlayer.avatarCleared).toBe(true);
    expect(isAvatarClearedAtVersion(p1.id, clearedVer)).toBe(true);

    // Duplicate/stale AVATAR_SYNC at clearedVer must NOT resurrect cached image
    useGameStore.getState().applyAvatarSync(
      p1.id,
      clearedVer,
      'data:image/jpeg;base64,resurrectAttempt',
      TAB_CLIENT_ID
    );
    expect(useGameStore.getState().gameState!.players[0].avatarUrl).toBeNull();
    expect(useGameStore.getState().gameState!.players[0].avatarCleared).toBe(true);

    const hydratedAfterClear = hydrateAvatarsFromCache(
      stripLocalAvatarsForSync(useGameStore.getState().gameState!)
    );
    expect(hydratedAfterClear.players[0].avatarUrl).toBeNull();
    expect(hydratedAfterClear.players[0].avatarCleared).toBe(true);

    // 7. Recovering & room_ended lifecycle lock mutations cleanly
    useGameStore.getState().setActiveRoomCode('RMOFF');
    useGameStore.getState().setRoomTransportStatus('recovering');
    const recRes = await useGameStore.getState().endTurn();
    expect(recRes.status).toBe('rejected');
    expect(recRes.reasonCode).toBe('HOST_RECOVERING');

    useGameStore.getState().setRoomTransportStatus('room_ended');
    const endedRes = await useGameStore.getState().endTurn();
    expect(endedRes.status).toBe('rejected');
    expect(endedRes.reasonCode).toBe('ROOM_ENDED');

    unsubOff();
    closeRoomChannel('RMOFF');
  });
});
