// Game State Machine

import type {
  GameState,
  GamePhase,
  PlayerAction,
  RulesConfig,
  Move,
  UUID,
  DiceRoll,
  Player,
  Property,
  TradeOffer,
  Auction,
  Card,
  DebtObligation,
  FinancialParty,
  FinancialTransaction,
  TransactionReason,
} from '@monopoly/shared';
import {
  GamePhase as GamePhaseEnum,
  PlayerAction as PlayerActionEnum,
  PropertyType,
  GAME_CONSTANTS,
  DEFAULT_RULES_CONFIG,
} from '@monopoly/shared';
import {
  generateUUID,
  rollDice,
  calculateNextPosition,
  didPassGo,
  calculateNetWorth,
  getPropertyAtPosition,
  getPlayerProperties,
  hasMonopoly,
  calculateRent,
  getNextPlayerIndex,
  checkGameOver,
  cloneGameState,
  mergeRulesConfig,
  createInitialGameState,
  formatMoney,
} from '@monopoly/shared';
import { GameNotFoundError, InvalidGamePhaseError, NotYourTurnError, PlayerNotInGameError, PlayerBankruptError, InsufficientFundsError, PropertyNotFoundError, PropertyNotOwnedError, PropertyAlreadyOwnedError, PropertyMortgagedError, CannotMortgageWithHousesError, MustBuildEvenlyError, MaxHousesReachedError, MaxHotelsReachedError, InvalidTradeError, TradeNotFoundError, TradeExpiredError, TradeAlreadyResolvedError, AuctionNotFoundError, AuctionEndedError, InvalidBidError, NotInJailError, AlreadyRolledError, MustResolveJailFirstError, NoGetOutOfJailFreeCardError } from '@monopoly/shared';

/**
 * Game Engine Class - Handles all game logic and state transitions
 */
export class GameEngine {
  private state: GameState;
  private moveEvents: string[] = [];
  private moveRelatedPropertyId?: UUID;

  constructor(initialState: GameState) {
    this.state = initialState;
  }

  /**
   * Get current game state (read-only)
   */
  getState(): Readonly<GameState> {
    return this.state;
  }

  /**
   * Get mutable state for internal use
   */
  protected getMutableState(): GameState {
    return this.state;
  }

  /**
   * Apply a move and return new state
   */
  applyMove(
    move: Omit<Move, 'id' | 'timestamp'> & { id?: UUID; timestamp?: number; actionId?: string }
  ): GameState {
    const rawData =
      move.data && typeof move.data === 'object' ? (move.data as Record<string, unknown>) : undefined;
    const actionId =
      typeof move.actionId === 'string' && move.actionId.trim()
        ? move.actionId.trim()
        : typeof rawData?.actionId === 'string' && rawData.actionId.trim()
          ? rawData.actionId.trim()
          : undefined;
    const idempotencyKey =
      actionId ||
      (typeof rawData?.idempotencyKey === 'string' && rawData.idempotencyKey.trim()
        ? rawData.idempotencyKey.trim()
        : undefined);

    if (idempotencyKey && this.state.processedActionKeys?.includes(idempotencyKey)) {
      return this.state;
    }

    const newState = cloneGameState(this.state);
    const fullMove: Move = {
      ...move,
      id: move.id ?? generateUUID(),
      timestamp: typeof move.timestamp === 'number' && Number.isFinite(move.timestamp) ? move.timestamp : Date.now(),
    };

    try {
      // Validate move
      this.validateMove(newState, fullMove);

      // Automatically archive stale pending trades whose deadline passed (unless accept/reject rejects with TradeExpiredError)
      if (
        fullMove.action !== PlayerActionEnum.ACCEPT_TRADE &&
        fullMove.action !== PlayerActionEnum.REJECT_TRADE &&
        fullMove.action !== PlayerActionEnum.EXPIRE_TRADE
      ) {
        this.expireStaleTrades(newState, fullMove.timestamp);
      }

      // Execute move based on action
      this.executeMove(newState, fullMove);
      this.invalidateIncompatibleTrades(newState);
    } catch (err) {
      if (err instanceof TradeExpiredError) {
        const archivedState = cloneGameState(this.state);
        if (this.expireStaleTrades(archivedState, fullMove.timestamp) > 0) {
          archivedState.stateVersion = (archivedState.stateVersion ?? 0) + 1;
          this.state = archivedState;
        }
      }
      throw err;
    }

    // Sync player net worth & monotonic stateVersion after every validated state transition
    for (const p of newState.players) {
      this.refreshPlayerNetWorth(newState, p);
    }
    newState.stateVersion = (newState.stateVersion ?? 0) + 1;

    if (idempotencyKey) {
      if (!newState.processedActionKeys) newState.processedActionKeys = [];
      newState.processedActionKeys.push(idempotencyKey);
      if (newState.processedActionKeys.length > 250) {
        newState.processedActionKeys.splice(0, newState.processedActionKeys.length - 250);
      }
    }

    // Add to move log (capped cleanly to keep clones & sync frames fast over long matches)
    newState.moveLog.push(fullMove);
    if (newState.moveLog.length > 120) {
      newState.moveLog.splice(0, newState.moveLog.length - 120);
    }

    // Update state
    this.state = newState;
    return newState;
  }

  /**
   * Validate a move before execution
   */
  private validateMove(state: GameState, move: Move): void {
    // Check game exists
    if (!state) {
      throw new GameNotFoundError('unknown');
    }

    // Check game not ended
    if (state.phase === GamePhaseEnum.GAME_OVER) {
      throw new InvalidGamePhaseError(state.id, state.phase, 'playing');
    }

    // Reject spectators explicitly at engine boundary
    if (state.spectators?.some(s => s.id === move.playerId)) {
      throw new PlayerNotInGameError(state.id, move.playerId);
    }

    // Check player exists and is not bankrupt
    const player = state.players.find(p => p.id === move.playerId);
    if (!player) {
      throw new PlayerNotInGameError(state.id, move.playerId);
    }
    if (player.isBankrupt) {
      throw new PlayerBankruptError(move.playerId, player.name);
    }

    // Check it's player's turn (except for certain actions)
    const currentPlayer = state.players[state.currentPlayerIndex];
    const isCurrentPlayer = currentPlayer.id === move.playerId;

    // Actions that can be done out of turn
    const outOfTurnActions = [
      PlayerActionEnum.ACCEPT_TRADE,
      PlayerActionEnum.REJECT_TRADE,
      PlayerActionEnum.EXPIRE_TRADE,
      PlayerActionEnum.AUCTION_BID,
      PlayerActionEnum.PASS_AUCTION,
      PlayerActionEnum.COLLECT_RENT,
      PlayerActionEnum.EXPIRE_RENT,
    ];

    // Allow any solvent player to propose a trade while no blocking auction/gameover prevents it, or counter-offer
    const isOutOfTurnTradeProposal =
      move.action === PlayerActionEnum.PROPOSE_TRADE &&
      (state.phase === GamePhaseEnum.PLAYING ||
        state.phase === GamePhaseEnum.TURN_END ||
        state.phase === GamePhaseEnum.TRADING ||
        state.phase === GamePhaseEnum.JAIL_DECISION);
    const isTradeCounterOffer =
      state.phase === GamePhaseEnum.TRADING &&
      move.action === PlayerActionEnum.PROPOSE_TRADE &&
      (state.pendingTrades?.some(t => t.toPlayerId === move.playerId && t.status === 'pending') ||
        state.activeTrade?.toPlayerId === move.playerId);

    if (
      !isCurrentPlayer &&
      !outOfTurnActions.includes(move.action) &&
      !isTradeCounterOffer &&
      !isOutOfTurnTradeProposal
    ) {
      throw new NotYourTurnError(state.id, move.playerId, currentPlayer.id, player.name, currentPlayer.name);
    }

    // While in active debt resolution, block spending/turn-advancing moves until debt is settled or bankrupt
    const debt = this.getActiveDebtForPlayer(state, move.playerId);
    if (debt) {
      const blockedWhileInDebt = [
        PlayerActionEnum.ROLL_DICE,
        PlayerActionEnum.BUY_PROPERTY,
        PlayerActionEnum.START_AUCTION,
        PlayerActionEnum.AUCTION_BID,
        PlayerActionEnum.BUILD_HOUSE,
        PlayerActionEnum.UNMORTGAGE_PROPERTY,
        PlayerActionEnum.END_TURN,
      ];
      if (blockedWhileInDebt.includes(move.action)) {
        throw new InsufficientFundsError(move.playerId, debt.remainingAmount, player.money, player.name);
      }
    }

    // Phase-specific validation
    this.validatePhaseAction(state, move);
  }

  /**
   * Validate action is allowed in current phase
   */
  private validatePhaseAction(state: GameState, move: Move): void {
    const { phase } = state;

    switch (move.action) {
      case PlayerActionEnum.ROLL_DICE: {
        const rawData =
          move.data && typeof move.data === 'object' ? (move.data as Record<string, unknown>) : undefined;
        const activePlayer = state.players[state.currentPlayerIndex];
        const isBonusRollInTurnEnd =
          phase === GamePhaseEnum.TURN_END &&
          Boolean(rawData?.useBonusRoll) &&
          Boolean(activePlayer && this.hasEarnedBonusRoll(state, activePlayer));
        if (phase !== GamePhaseEnum.PLAYING && phase !== GamePhaseEnum.TRADING && !isBonusRollInTurnEnd) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.PLAYING);
        }
        break;
      }
      case PlayerActionEnum.BUY_PROPERTY:
        if (phase !== GamePhaseEnum.AUCTION && phase !== GamePhaseEnum.PLAYING && phase !== GamePhaseEnum.TRADING) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.AUCTION);
        }
        break;
      case PlayerActionEnum.START_AUCTION:
        if (phase !== GamePhaseEnum.AUCTION && phase !== GamePhaseEnum.PLAYING && phase !== GamePhaseEnum.TRADING) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.AUCTION);
        }
        break;
      case PlayerActionEnum.PASS_AUCTION:
      case PlayerActionEnum.AUCTION_BID:
        if (phase !== GamePhaseEnum.AUCTION) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.AUCTION);
        }
        break;
      case PlayerActionEnum.PROPOSE_TRADE:
      case PlayerActionEnum.ACCEPT_TRADE:
      case PlayerActionEnum.REJECT_TRADE:
        if (
          phase !== GamePhaseEnum.TRADING &&
          phase !== GamePhaseEnum.PLAYING &&
          phase !== GamePhaseEnum.TURN_END &&
          phase !== GamePhaseEnum.JAIL_DECISION
        ) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.TRADING);
        }
        break;
      case PlayerActionEnum.PAY_JAIL_BAIL:
      case PlayerActionEnum.USE_GET_OUT_OF_JAIL_FREE:
        if (phase !== GamePhaseEnum.JAIL_DECISION && phase !== GamePhaseEnum.PLAYING && phase !== GamePhaseEnum.TRADING) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.JAIL_DECISION);
        }
        break;
      case PlayerActionEnum.SELL_HOUSE:
      case PlayerActionEnum.MORTGAGE_PROPERTY:
        if (
          phase !== GamePhaseEnum.PLAYING &&
          phase !== GamePhaseEnum.TURN_END &&
          phase !== GamePhaseEnum.TRADING &&
          phase !== GamePhaseEnum.JAIL_DECISION
        ) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.PLAYING);
        }
        break;
      case PlayerActionEnum.BUILD_HOUSE:
      case PlayerActionEnum.UNMORTGAGE_PROPERTY:
        if (phase !== GamePhaseEnum.PLAYING && phase !== GamePhaseEnum.TURN_END && phase !== GamePhaseEnum.TRADING) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.PLAYING);
        }
        break;
      case PlayerActionEnum.END_TURN:
        if (phase !== GamePhaseEnum.PLAYING && phase !== GamePhaseEnum.TURN_END && phase !== GamePhaseEnum.TRADING) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.PLAYING);
        }
        break;
      case PlayerActionEnum.COLLECT_RENT:
      case PlayerActionEnum.EXPIRE_RENT:
      case PlayerActionEnum.EXPIRE_TRADE:
        if (phase === GamePhaseEnum.GAME_OVER) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.PLAYING);
        }
        break;
    }
  }

  /**
   * Execute a move based on action type
   */
  private executeMove(state: GameState, move: Move): void {
    this.moveEvents = [];
    this.moveRelatedPropertyId = undefined;
    switch (move.action) {
      case PlayerActionEnum.ROLL_DICE:
        this.executeRollDice(state, move);
        break;
      case PlayerActionEnum.BUY_PROPERTY:
        this.executeBuyProperty(state, move);
        break;
      case PlayerActionEnum.START_AUCTION:
        this.executeStartAuction(state, move);
        break;
      case PlayerActionEnum.PASS_AUCTION:
        this.executePassAuction(state, move);
        break;
      case PlayerActionEnum.AUCTION_BID:
        this.executeAuctionBid(state, move);
        break;
      case PlayerActionEnum.PAY_JAIL_BAIL:
        this.executePayJailBail(state, move);
        break;
      case PlayerActionEnum.USE_GET_OUT_OF_JAIL_FREE:
        this.executeUseGetOutOfJailFree(state, move);
        break;
      case PlayerActionEnum.BUILD_HOUSE:
        this.executeBuildHouse(state, move);
        break;
      case PlayerActionEnum.SELL_HOUSE:
        this.executeSellHouse(state, move);
        break;
      case PlayerActionEnum.MORTGAGE_PROPERTY:
        this.executeMortgageProperty(state, move);
        break;
      case PlayerActionEnum.UNMORTGAGE_PROPERTY:
        this.executeUnmortgageProperty(state, move);
        break;
      case PlayerActionEnum.PROPOSE_TRADE:
        this.executeProposeTrade(state, move);
        break;
      case PlayerActionEnum.ACCEPT_TRADE:
        this.executeAcceptTrade(state, move);
        break;
      case PlayerActionEnum.REJECT_TRADE:
        this.executeRejectTrade(state, move);
        break;
      case PlayerActionEnum.EXPIRE_TRADE:
        this.executeExpireTrade(state, move);
        break;
      case PlayerActionEnum.END_TURN:
        this.executeEndTurn(state, move);
        break;
      case PlayerActionEnum.DECLARE_BANKRUPTCY:
        this.executeDeclareBankruptcy(state, move);
        break;
      case PlayerActionEnum.COLLECT_RENT:
        this.executeCollectRent(state, move);
        break;
      case PlayerActionEnum.EXPIRE_RENT:
        this.executeExpireRent(state, move);
        break;
    }

    if (this.moveEvents.length > 0 || this.moveRelatedPropertyId) {
      const baseData =
        move.data && typeof move.data === 'object' ? (move.data as Record<string, unknown>) : {};
      move.data = {
        ...baseData,
        ...(this.moveRelatedPropertyId && !baseData.propertyId
          ? { propertyId: this.moveRelatedPropertyId }
          : {}),
        ...(this.moveEvents.length > 0 ? { summary: this.moveEvents.join(' • ') } : {}),
      };
    }
  }

  // ============================================
  // Action Implementations
  // ============================================

  private hasEarnedBonusRoll(state: GameState, player: Player): boolean {
    if (!state.diceRoll || player.inJail) return false;
    const hasDoublesBonus = Boolean(
      state.rulesConfig.doublesRollAgain &&
        state.diceRoll.isDouble &&
        !state.gotOutOfJailWithDoubles
    );
    const hasChanceChestBonus = Boolean(
      state.rulesConfig.chanceChestBonusRoll !== false &&
        state.extraRollGrantedThisTurn &&
        (state.rollsUsedThisTurn ?? 1) < 2
    );
    return hasDoublesBonus || hasChanceChestBonus;
  }

  private executeRollDice(state: GameState, move: Move): void {
    if (typeof move.turn === 'number' && move.turn > 0 && move.turn !== state.turn) {
      throw new InvalidGamePhaseError(state.id, `turn:${move.turn}`, `turn:${state.turn}`);
    }
    const rawData =
      move.data && typeof move.data === 'object' ? (move.data as Record<string, unknown>) : undefined;
    const requestedOppId =
      typeof rawData?.rollOpportunityId === 'string' ? rawData.rollOpportunityId : undefined;
    if (requestedOppId && state.rollOpportunityId && requestedOppId !== state.rollOpportunityId) {
      const activeP = state.players[state.currentPlayerIndex];
      throw new AlreadyRolledError(activeP.id, activeP.name);
    }

    const player = state.players[state.currentPlayerIndex];
    const useBonusRoll = Boolean(rawData?.useBonusRoll);

    // One-step bonus roll support: allow consuming an earned Chance/CC or Doubles bonus directly
    if (state.diceRoll) {
      if (useBonusRoll && this.hasEarnedBonusRoll(state, player)) {
        state.diceRoll = undefined;
        state.extraRollGrantedThisTurn = false;
      } else {
        throw new AlreadyRolledError(player.id, player.name);
      }
    }

    state.lastTaxPaid = undefined;
    state.lastRentEvent = undefined;
    state.lastAuctionResult = undefined;
    state.gotOutOfJailWithDoubles = false;
    state.extraRollGrantedThisTurn = false;
    state.declinedPropertyIdThisTurn = undefined;
    state.rollOpportunityId = undefined;
    state.rollsUsedThisTurn = (state.rollsUsedThisTurn ?? 0) + 1;

    // Roll dice
    const diceRoll = rollDice();
    state.diceRoll = diceRoll;
    move.data = {
      ...(move.data && typeof move.data === 'object' ? (move.data as Record<string, unknown>) : {}),
      dice: [diceRoll.die1, diceRoll.die2],
    };
    this.moveEvents.push(
      `Rolled ${diceRoll.die1}+${diceRoll.die2} (${diceRoll.total}${diceRoll.isDouble ? ', Doubles!' : ''})`
    );

    // Handle jail turn according to Official Monopoly Rulebook
    if (player.inJail) {
      state.doublesCount = 0;
      if (state.rulesConfig.doubleRollGetsOutOfJail !== false && diceRoll.isDouble) {
        // Rolling doubles releases the player from Jail and moves them immediately,
        // WITHOUT granting an extra turn.
        player.inJail = false;
        player.jailTurns = 0;
        state.gotOutOfJailWithDoubles = true;
        this.moveEvents.push('Escaped Jail on Doubles!');
        this.movePlayer(state, player, diceRoll.total);
      } else {
        player.jailTurns++;
        if (player.jailTurns >= state.rulesConfig.maxJailTurns) {
          // 3rd failed roll: must pay bail (or use card) and immediately move by that roll
          const bail = state.rulesConfig.bailAmount;
          if (this.getSpendableCash(state, player) >= bail) {
            const dest: FinancialParty = state.rulesConfig.freeParkingCollectsTaxes ? 'FREE_PARKING' : 'BANK';
            this.applyFinancialTransfer(state, {
              from: player.id,
              to: dest,
              amount: bail,
              reason: 'jail_bail',
              description: `3rd Jail fail bail (${formatMoney(bail)})`,
              allowDebt: false,
            });
            player.inJail = false;
            player.jailTurns = 0;
            state.phase = GamePhaseEnum.PLAYING;
            this.moveEvents.push(`3rd Jail fail — paid ${formatMoney(bail)} bail`);
            this.movePlayer(state, player, diceRoll.total);
          } else if (player.getOutOfJailFreeCards > 0) {
            player.getOutOfJailFreeCards--;
            player.inJail = false;
            player.jailTurns = 0;
            state.phase = GamePhaseEnum.PLAYING;
            this.moveEvents.push('3rd Jail fail — used Jail Free card');
            this.movePlayer(state, player, diceRoll.total);
          } else {
            // Player must raise bail (sell/mortgage/trade) or declare bankruptcy
            state.phase = GamePhaseEnum.JAIL_DECISION;
            state.pendingJailDecisionPlayerId = player.id;
            this.moveEvents.push('3rd Jail fail — must raise bail');
          }
        } else {
          state.phase = GamePhaseEnum.TURN_END;
          this.moveEvents.push(
            `Stayed in Jail (${player.jailTurns}/${state.rulesConfig.maxJailTurns})`
          );
        }
      }
      if (this.hasEarnedBonusRoll(state, player)) {
        state.rollOpportunityId = generateUUID();
      }
      return;
    }

    // Handle consecutive doubles (3 doubles -> Jail) only when doublesRollAgain house rule is active
    if (state.rulesConfig.doublesRollAgain) {
      if (diceRoll.isDouble) {
        state.doublesCount++;
        if (state.doublesCount >= GAME_CONSTANTS.DOUBLES_MAX) {
          this.moveEvents.push('3 consecutive doubles — Sent to Jail!');
          this.sendToJail(state, player);
          state.doublesCount = 0;
          return;
        }
      } else {
        state.doublesCount = 0;
      }
    } else {
      state.doublesCount = 0;
    }

    // Normal movement
    this.movePlayer(state, player, diceRoll.total);
    if (this.hasEarnedBonusRoll(state, player)) {
      state.rollOpportunityId = generateUUID();
    }
  }

  private resolveLanding(
    state: GameState,
    player: Player,
    position: number,
    rentOptions?: { railroadMultiplier?: number; utilityMultiplier?: number }
  ): void {
    const property = getPropertyAtPosition(state.board, position);
    if (!property) return;

    switch (property.type) {
      case PropertyType.STREET:
      case PropertyType.RAILROAD:
      case PropertyType.UTILITY:
        this.handlePropertyLanding(state, player, property, rentOptions);
        break;
      case PropertyType.SPECIAL:
        this.handleSpecialSpace(state, player, property);
        break;
    }
  }

  private movePlayer(state: GameState, player: Player, spaces: number): void {
    const oldPosition = player.position;
    const newPosition = calculateNextPosition(oldPosition, spaces);
    player.position = newPosition;

    // Collect $200 salary when passing or landing on GO
    if (didPassGo(oldPosition, newPosition)) {
      this.applyFinancialTransfer(state, {
        from: 'BANK',
        to: player.id,
        amount: state.rulesConfig.goSalary,
        reason: 'go_salary',
        description: `Passed GO (${formatMoney(state.rulesConfig.goSalary)})`,
      });
      this.moveEvents.push(`Passed GO (+${formatMoney(state.rulesConfig.goSalary)})`);
      this.settleOutstandingDebt(state, player.id);
    }

    this.resolveLanding(state, player, newPosition);
  }

  private handlePropertyLanding(
    state: GameState,
    player: Player,
    property: Property,
    rentOptions?: { railroadMultiplier?: number; utilityMultiplier?: number }
  ): void {
    this.moveRelatedPropertyId = property.id;
    if (property.ownerId === null) {
      // Unowned - offer to buy (or auction on decline)
      if (this.getSpendableCash(state, player) >= property.price) {
        this.moveEvents.push(`Landed on ${property.name} (${formatMoney(property.price)})`);
        state.phase = GamePhaseEnum.AUCTION;
        state.activeAuction = {
          id: generateUUID(),
          propertyId: property.id,
          currentBid: 0,
          currentBidderId: null,
          isOpenBidding: false,
          bidders: state.players.filter(p => !p.isBankrupt).map(p => p.id),
          passedPlayerIds: [],
          startedAt: Date.now(),
          endsAt: Date.now() + GAME_CONSTANTS.AUCTION_TIMEOUT_MS,
          status: 'active',
        };
      } else if (state.rulesConfig.auctionOnDecline) {
        // Can't afford printed price -> immediate auction when auctions are enabled
        this.moveEvents.push(`Landed on ${property.name} — straight to Live Auction`);
        this.startAuction(state, property);
      } else {
        this.moveEvents.push(`Landed on ${property.name} (unable to buy)`);
      }
    } else if (property.ownerId !== player.id) {
      // Owned by another player - collect rent unless mortgaged
      if (property.isMortgaged) {
        this.moveEvents.push(`Landed on mortgaged ${property.name} ($0 rent)`);
        return;
      }
      let rent = calculateRent(property, state.board, state.diceRoll);
      if (property.type === PropertyType.RAILROAD && rentOptions?.railroadMultiplier) {
        rent *= rentOptions.railroadMultiplier;
      } else if (property.type === PropertyType.UTILITY && rentOptions?.utilityMultiplier) {
        rent = (state.diceRoll?.total ?? 7) * rentOptions.utilityMultiplier;
      }
      if (rent > 0) {
        const owner = state.players.find((p) => p.id === property.ownerId && !p.isBankrupt);
        if (!owner) return;

        // Unified 16-second COLLECT RENT window for BOTH Human and AI owners:
        // visitor cash is reserved until the owner clicks COLLECT RENT (or AI dynamically collects/skips),
        // then visitor is debited and owner is credited atomically.
        const now = Date.now();
        const rentRecord = {
          id: generateUUID(),
          propertyId: property.id,
          propertyName: property.name,
          boardPosition: property.boardPosition,
          visitorId: player.id,
          visitorName: player.name,
          ownerId: property.ownerId,
          amount: rent,
          pendingCredit: rent,
          collected: false,
          acknowledged: false,
          expired: false,
          expiresAt: now + 16000,
          status: 'pending' as const,
          timestamp: now,
        };
        state.lastRentEvent = rentRecord;
        if (!state.rentEvents) state.rentEvents = [];
        state.rentEvents.push({ ...rentRecord });
        // Never prune unresolved pending rents; keep last 40 resolved history records
        if (state.rentEvents.length > 40) {
          const pending = state.rentEvents.filter((r) => !r.collected && !r.expired);
          const resolved = state.rentEvents.filter((r) => Boolean(r.collected || r.expired));
          state.rentEvents = [...resolved.slice(-40), ...pending];
        }
        this.moveEvents.push(
          `Landed on ${property.name} — ${owner.name} can collect ${formatMoney(rent)} rent from ${player.name}`
        );
      }
    } else {
      this.moveEvents.push(`Visited own property ${property.name}`);
    }
  }

  private handleSpecialSpace(state: GameState, player: Player, property: Property): void {
    this.moveRelatedPropertyId = property.id;
    switch (property.boardPosition) {
      case GAME_CONSTANTS.GO_POSITION:
        this.moveEvents.push('Landed on GO!');
        break;
      case GAME_CONSTANTS.JAIL_POSITION:
        this.moveEvents.push('Just Visiting Jail');
        break;
      case GAME_CONSTANTS.FREE_PARKING_POSITION:
        if (state.rulesConfig.freeParkingJackpot && state.freeParkingJackpot > 0) {
          const won = state.freeParkingJackpot;
          this.applyFinancialTransfer(state, {
            from: 'FREE_PARKING',
            to: player.id,
            amount: won,
            reason: 'free_parking_jackpot',
            description: `Free Parking Jackpot (${formatMoney(won)})`,
          });
          this.moveEvents.push(`Free Parking Jackpot! Won ${formatMoney(won)}`);
          this.settleOutstandingDebt(state, player.id);
        } else {
          this.moveEvents.push('Landed on Free Parking');
        }
        break;
      case GAME_CONSTANTS.GO_TO_JAIL_POSITION:
        this.moveEvents.push('Landed on Go To Jail — Locked up!');
        this.sendToJail(state, player);
        break;
      // Income Tax, Luxury Tax, Chance, and Community Chest
      default: {
        const lowerName = property.name.toLowerCase();
        if (lowerName.includes('income tax')) {
          const flatAmount = state.rulesConfig.incomeTaxAmount;
          const tax =
            state.rulesConfig.incomeTaxMode === 'classic10Percent'
              ? Math.min(flatAmount, Math.floor(calculateNetWorth(player, state.board) * 0.1))
              : flatAmount;
          const dest: FinancialParty = state.rulesConfig.freeParkingCollectsTaxes ? 'FREE_PARKING' : 'BANK';
          const tx = this.applyFinancialTransfer(state, {
            from: player.id,
            to: dest,
            amount: tax,
            reason: 'income_tax',
            description: `Income Tax (${formatMoney(tax)})`,
            propertyId: property.id,
            allowDebt: true,
          });
          this.moveEvents.push(
            `Paid ${formatMoney(tx.actualAmount)} Income Tax${tx.debtCreated > 0 ? ` (${formatMoney(tx.debtCreated)} owed)` : ''}${state.rulesConfig.freeParkingCollectsTaxes ? ' (to Free Parking)' : ''}`
          );
          state.lastTaxPaid = {
            playerId: player.id,
            taxName: 'Income Tax',
            amount: tax,
            toFreeParking: state.rulesConfig.freeParkingCollectsTaxes,
          };
          this.autoBankruptIfNoAssets(state, player.id, null);
        } else if (lowerName.includes('luxury tax')) {
          const tax = state.rulesConfig.luxuryTaxAmount;
          const dest: FinancialParty = state.rulesConfig.freeParkingCollectsTaxes ? 'FREE_PARKING' : 'BANK';
          const tx = this.applyFinancialTransfer(state, {
            from: player.id,
            to: dest,
            amount: tax,
            reason: 'luxury_tax',
            description: `Luxury Tax (${formatMoney(tax)})`,
            propertyId: property.id,
            allowDebt: true,
          });
          this.moveEvents.push(
            `Paid ${formatMoney(tx.actualAmount)} Luxury Tax${tx.debtCreated > 0 ? ` (${formatMoney(tx.debtCreated)} owed)` : ''}${state.rulesConfig.freeParkingCollectsTaxes ? ' (to Free Parking)' : ''}`
          );
          state.lastTaxPaid = {
            playerId: player.id,
            taxName: 'Luxury Tax',
            amount: tax,
            toFreeParking: state.rulesConfig.freeParkingCollectsTaxes,
          };
          this.autoBankruptIfNoAssets(state, player.id, null);
        } else if (lowerName.includes('chance')) {
          this.drawAndResolveCard(state, player, 'chance');
        } else if (lowerName.includes('community chest')) {
          this.drawAndResolveCard(state, player, 'communityChest');
        }
        break;
      }
    }
  }

  private drawAndResolveCard(
    state: GameState,
    player: Player,
    deckType: 'chance' | 'communityChest'
  ): void {
    const deck = deckType === 'chance' ? state.chanceDeck : state.communityChestDeck;
    const discard = deckType === 'chance' ? state.chanceDiscard : state.communityChestDiscard;

    if (deck.length === 0 && discard.length > 0) {
      deck.push(...discard.splice(0, discard.length));
    }
    const card = deck.shift();
    if (!card) return;
    discard.push(card);

    const deckLabel = deckType === 'chance' ? 'Chance' : 'Community Chest';
    this.moveEvents.push(`${deckLabel}: "${card.text}"`);
    const wasInJail = player.inJail;

    const action = card.action;
    switch (action.type) {
      case 'receiveMoney':
        this.applyFinancialTransfer(state, {
          from: 'BANK',
          to: player.id,
          amount: action.amount,
          reason: 'card_reward',
          description: `${deckLabel}: ${card.text}`,
        });
        this.settleOutstandingDebt(state, player.id);
        break;
      case 'payMoney': {
        const dest: FinancialParty = state.rulesConfig.freeParkingCollectsTaxes ? 'FREE_PARKING' : 'BANK';
        this.applyFinancialTransfer(state, {
          from: player.id,
          to: dest,
          amount: action.amount,
          reason: 'card_penalty',
          description: `${deckLabel}: ${card.text}`,
          allowDebt: true,
        });
        this.autoBankruptIfNoAssets(state, player.id, null);
        break;
      }
      case 'receiveFromEachPlayer':
        for (const other of state.players) {
          if (other.id !== player.id && !other.isBankrupt) {
            this.applyFinancialTransfer(state, {
              from: other.id,
              to: player.id,
              amount: action.amount,
              reason: 'card_reward',
              description: `${deckLabel} from ${other.name}`,
              allowDebt: true,
            });
            this.autoBankruptIfNoAssets(state, other.id, player.id);
          }
        }
        this.settleOutstandingDebt(state, player.id);
        break;
      case 'payEachPlayer':
        for (const other of state.players) {
          if (other.id !== player.id && !other.isBankrupt && !player.isBankrupt) {
            this.applyFinancialTransfer(state, {
              from: player.id,
              to: other.id,
              amount: action.amount,
              reason: 'card_penalty',
              description: `${deckLabel} to ${other.name}`,
              allowDebt: true,
            });
          }
        }
        this.autoBankruptIfNoAssets(state, player.id, this.getActiveDebtForPlayer(state, player.id)?.creditorId ?? null);
        break;
      case 'getOutOfJailFree':
        player.getOutOfJailFreeCards += 1;
        break;
      case 'goToJail':
        this.sendToJail(state, player);
        break;
      case 'advanceTo': {
        // Collect GO salary whenever advancing clockwise passes/lands on GO
        if (action.collectGo !== false && action.target <= player.position) {
          this.applyFinancialTransfer(state, {
            from: 'BANK',
            to: player.id,
            amount: state.rulesConfig.goSalary,
            reason: 'go_salary',
            description: `Passed GO via ${deckLabel}`,
          });
          this.settleOutstandingDebt(state, player.id);
        }
        player.position = action.target;
        if (action.target !== GAME_CONSTANTS.GO_POSITION) {
          this.resolveLanding(state, player, action.target);
        }
        break;
      }
      case 'moveRelative': {
        const nextPos = (player.position + action.spaces + GAME_CONSTANTS.BOARD_SIZE) % GAME_CONSTANTS.BOARD_SIZE;
        player.position = nextPos;
        this.resolveLanding(state, player, nextPos);
        break;
      }
      case 'payPerHouseHotel': {
        let total = 0;
        for (const prop of state.board) {
          if (prop.ownerId === player.id) {
            total += prop.houses === 5 ? action.perHotel : prop.houses * action.perHouse;
          }
        }
        if (total > 0) {
          const dest: FinancialParty = state.rulesConfig.freeParkingCollectsTaxes ? 'FREE_PARKING' : 'BANK';
          this.applyFinancialTransfer(state, {
            from: player.id,
            to: dest,
            amount: total,
            reason: 'card_repairs',
            description: `${deckLabel} property repairs`,
            allowDebt: true,
          });
          this.autoBankruptIfNoAssets(state, player.id, null);
        }
        break;
      }
      case 'advanceToNearest': {
        const targets = state.board
          .filter((p) => p.type === action.targetType)
          .map((p) => p.boardPosition)
          .sort((a, b) => a - b);
        const next = targets.find((pos) => pos > player.position) ?? targets[0];
        if (next !== undefined) {
          if (next < player.position) {
            this.applyFinancialTransfer(state, {
              from: 'BANK',
              to: player.id,
              amount: state.rulesConfig.goSalary,
              reason: 'go_salary',
              description: `Passed GO via ${deckLabel}`,
            });
            this.settleOutstandingDebt(state, player.id);
          }
          player.position = next;
          this.resolveLanding(state, player, next, {
            railroadMultiplier: action.targetType === PropertyType.RAILROAD ? action.multiplier : undefined,
            utilityMultiplier: action.targetType === PropertyType.UTILITY ? action.multiplier : undefined,
          });
        }
        break;
      }
    }

    // Grant 1 bonus roll ONLY from Chance / Community Chest (max 2 rolls total in a turn)
    if (
      state.rulesConfig.chanceChestBonusRoll !== false &&
      !wasInJail &&
      !player.inJail &&
      action.type !== 'goToJail' &&
      (state.rollsUsedThisTurn ?? 1) < 2
    ) {
      state.extraRollGrantedThisTurn = true;
      this.moveEvents.push(`${deckLabel} bonus roll! Roll once more (max 2 rolls this turn).`);
    } else if (player.inJail) {
      state.extraRollGrantedThisTurn = false;
    }
  }

  private sendToJail(state: GameState, player: Player): void {
    player.inJail = true;
    player.jailTurns = 0;
    player.position = GAME_CONSTANTS.JAIL_POSITION;
    state.doublesCount = 0;
    state.gotOutOfJailWithDoubles = false;
    state.phase = GamePhaseEnum.TURN_END;
  }

  private startAuction(state: GameState, property: Property): void {
    state.phase = GamePhaseEnum.AUCTION;
    state.activeAuction = {
      id: generateUUID(),
      propertyId: property.id,
      currentBid: 0,
      currentBidderId: null,
      isOpenBidding: true,
      bidders: state.players.filter(p => !p.isBankrupt).map(p => p.id),
      passedPlayerIds: [],
      startedAt: Date.now(),
      endsAt: Date.now() + GAME_CONSTANTS.AUCTION_TIMEOUT_MS,
      status: 'active',
    };
  }

  private executeStartAuction(state: GameState, _move: Move): void {
    let auction = state.activeAuction;
    if (!auction || auction.status !== 'active') {
      const player = state.players[state.currentPlayerIndex];
      const landedProp = getPropertyAtPosition(state.board, player.position);
      if (
        !landedProp ||
        landedProp.ownerId !== null ||
        landedProp.price <= 0 ||
        state.declinedPropertyIdThisTurn === landedProp.id
      ) {
        throw new AuctionNotFoundError('active');
      }
      this.startAuction(state, landedProp);
      auction = state.activeAuction!;
    }
    const prop = state.board.find(p => p.id === auction!.propertyId);
    if (!prop || prop.ownerId !== null) throw new PropertyAlreadyOwnedError(auction!.propertyId, prop?.ownerId ?? 'owned');
    state.declinedPropertyIdThisTurn = undefined;
    auction!.isOpenBidding = true;
    auction!.passedPlayerIds = [];
    auction!.bidders = state.players.filter(p => !p.isBankrupt).map(p => p.id);
    this.moveRelatedPropertyId = prop.id;
    this.moveEvents.push(`Opened Live Auction for ${prop.name}`);
  }

  private executePassAuction(state: GameState, move: Move): void {
    const auction = state.activeAuction;
    if (!auction || auction.status !== 'active') throw new AuctionNotFoundError('active');
    const data = (move.data ?? {}) as { forceFinalize?: boolean; auctionId?: UUID };
    if (data.auctionId && data.auctionId !== auction.id) throw new AuctionNotFoundError(data.auctionId);

    const forceFinalize = Boolean(data.forceFinalize);
    const passed = Array.from(new Set(auction.passedPlayerIds ?? []));

    if (!forceFinalize && (auction.isOpenBidding || auction.currentBid > 0)) {
      if (auction.currentBidderId === move.playerId) {
        throw new InvalidBidError('Leading bidder cannot pass');
      }
      if (!passed.includes(move.playerId)) {
        passed.push(move.playerId);
      }
      auction.passedPlayerIds = passed;

      const remaining = state.players.filter(
        p =>
          !p.isBankrupt &&
          p.id !== auction.currentBidderId &&
          !passed.includes(p.id) &&
          auction.bidders.includes(p.id)
      );
      if (remaining.length > 0) {
        const passer = state.players.find(p => p.id === move.playerId);
        this.moveRelatedPropertyId = auction.propertyId;
        this.moveEvents.push(`${passer?.name ?? 'Player'} passed in Live Auction`);
        return;
      }
    }

    const prop = state.board.find(p => p.id === auction.propertyId);
    let awardedWinner: Player | null = null;
    if (auction.currentBidderId && auction.currentBid > 0 && prop && prop.ownerId === null) {
      const winner = state.players.find(p => p.id === auction.currentBidderId && !p.isBankrupt);
      if (winner && winner.money >= auction.currentBid) {
        this.applyFinancialTransfer(state, {
          from: winner.id,
          to: 'BANK',
          amount: auction.currentBid,
          reason: 'auction_win',
          description: `Won Live Auction for ${prop.name}`,
          propertyId: prop.id,
          allowDebt: false,
        });
        prop.ownerId = winner.id;
        if (!winner.properties.includes(prop.id)) {
          winner.properties.push(prop.id);
        }
        awardedWinner = winner;
      }
    }

    state.lastAuctionResult = {
      id: generateUUID(),
      propertyId: auction.propertyId,
      propertyName: prop?.name ?? 'Property',
      winnerId: awardedWinner?.id ?? null,
      winnerName: awardedWinner?.name ?? null,
      amount: awardedWinner ? auction.currentBid : 0,
      timestamp: Date.now(),
    };
    this.moveRelatedPropertyId = auction.propertyId;
    this.moveEvents.push(
      awardedWinner
        ? `Won Live Auction for ${prop?.name ?? 'property'} at ${formatMoney(auction.currentBid)}`
        : `No bids on ${prop?.name ?? 'property'} — remains unowned`
    );
    auction.status = 'completed';
    if (!awardedWinner && prop) {
      state.declinedPropertyIdThisTurn = prop.id;
    }
    state.activeAuction = undefined;
    state.phase = GamePhaseEnum.PLAYING;
  }

  private executeBuyProperty(state: GameState, move: Move): void {
    const { propertyId } = move.data as { propertyId: UUID };
    const property = state.board.find(p => p.id === propertyId);
    if (!property) throw new PropertyNotFoundError(propertyId);
    if (property.ownerId !== null) throw new PropertyAlreadyOwnedError(propertyId, property.ownerId);

    const player = state.players[state.currentPlayerIndex];
    if (state.declinedPropertyIdThisTurn === property.id) {
      throw new InvalidGamePhaseError(state.id, state.phase, 'notDeclined');
    }
    if (
      state.phase !== GamePhaseEnum.AUCTION &&
      (!state.diceRoll || property.boardPosition !== player.position)
    ) {
      throw new InvalidGamePhaseError(state.id, state.phase, GamePhaseEnum.AUCTION);
    }
    if (state.phase === GamePhaseEnum.AUCTION && state.activeAuction?.isOpenBidding) {
      throw new InvalidGamePhaseError(state.id, state.phase, 'directBuy');
    }

    const spendable = this.getSpendableCash(state, player);
    if (spendable < property.price) {
      throw new InsufficientFundsError(player.id, property.price, spendable, player.name);
    }

    // Buy property through centralized atomic transaction
    this.applyFinancialTransfer(state, {
      from: player.id,
      to: 'BANK',
      amount: property.price,
      reason: 'property_purchase',
      description: `Purchased ${property.name}`,
      propertyId: property.id,
      allowDebt: false,
    });
    property.ownerId = player.id;
    if (!player.properties.includes(property.id)) {
      player.properties.push(property.id);
    }
    this.moveRelatedPropertyId = property.id;
    this.moveEvents.push(`Bought ${property.name} (${formatMoney(property.price)})`);

    // End auction phase
    state.phase = GamePhaseEnum.PLAYING;
    state.activeAuction = undefined;
  }

  private executeAuctionBid(state: GameState, move: Move): void {
    const { auctionId, amount } = move.data as { auctionId: UUID; amount: number };
    const auction = state.activeAuction;
    if (!auction || auction.id !== auctionId) throw new AuctionNotFoundError(auctionId);
    if (auction.status !== 'active') throw new AuctionEndedError(auctionId);

    const player = state.players.find(p => p.id === move.playerId);
    if (!player) throw new PlayerNotInGameError(state.id, move.playerId);
    if (player.isBankrupt) throw new PlayerBankruptError(player.id, player.name);
    if (!auction.bidders.includes(player.id) || auction.passedPlayerIds?.includes(player.id)) {
      throw new InvalidBidError('Player has already passed or is not in auction');
    }
    if (!Number.isFinite(amount) || amount < 10) throw new InvalidBidError('Minimum bid is $10');
    if (amount <= auction.currentBid) throw new InvalidBidError('Bid must be higher than current bid');
    const spendable = this.getSpendableCash(state, player);
    if (spendable < amount) throw new InsufficientFundsError(player.id, amount, spendable, player.name);

    auction.isOpenBidding = true;
    auction.currentBid = Math.floor(amount);
    auction.currentBidderId = player.id;
    const bidProp = state.board.find((p) => p.id === auction.propertyId);
    this.moveRelatedPropertyId = auction.propertyId;
    this.moveEvents.push(
      `Bid ${formatMoney(auction.currentBid)} on ${bidProp?.name ?? 'property'}`
    );
  }

  private executePayJailBail(state: GameState, move: Move): void {
    const player = state.players[state.currentPlayerIndex];
    if (!player.inJail) throw new NotInJailError(player.id, player.name);

    const bail = state.rulesConfig.bailAmount;
    const dest: FinancialParty = state.rulesConfig.freeParkingCollectsTaxes ? 'FREE_PARKING' : 'BANK';
    this.applyFinancialTransfer(state, {
      from: player.id,
      to: dest,
      amount: bail,
      reason: 'jail_bail',
      description: `Paid ${formatMoney(bail)} Jail bail`,
      allowDebt: false,
    });
    player.inJail = false;
    player.jailTurns = 0;
    state.phase = GamePhaseEnum.PLAYING;
    state.pendingJailDecisionPlayerId = undefined;
    this.moveEvents.push(`Paid ${formatMoney(bail)} Jail bail — Released!`);

    // If paid after failing the 3rd roll, immediately move forward by that roll
    if (state.diceRoll) {
      this.movePlayer(state, player, state.diceRoll.total);
    }
  }

  private executeUseGetOutOfJailFree(state: GameState, move: Move): void {
    const player = state.players[state.currentPlayerIndex];
    if (!player.inJail) throw new NotInJailError(player.id, player.name);
    if (player.getOutOfJailFreeCards <= 0) throw new NoGetOutOfJailFreeCardError(player.id, player.name);

    player.getOutOfJailFreeCards--;
    player.inJail = false;
    player.jailTurns = 0;
    state.phase = GamePhaseEnum.PLAYING;
    state.pendingJailDecisionPlayerId = undefined;
    this.moveEvents.push('Used Jail Free card — Released!');

    // If played after failing the 3rd roll, immediately move forward by that roll
    if (state.diceRoll) {
      this.movePlayer(state, player, state.diceRoll.total);
    }
  }

  private executeBuildHouse(state: GameState, move: Move): void {
    const { propertyId } = move.data as { propertyId: UUID };
    const property = state.board.find(p => p.id === propertyId);
    if (!property) throw new PropertyNotFoundError(propertyId);
    if (property.ownerId !== move.playerId) throw new PropertyNotOwnedError(propertyId);
    if (property.isMortgaged) throw new PropertyMortgagedError(propertyId, property.name);
    if (property.houses >= 5) throw new MaxHotelsReachedError();

    const player = state.players[state.currentPlayerIndex];
    const houseCost = property.houseCost;

    // Check monopoly & ensure NO property in the color group is mortgaged
    if (!hasMonopoly(state.board, player.id, property.group!)) {
      throw new InvalidTradeError('Must own all properties in group to build');
    }
    const groupProps = state.board.filter(p => p.group === property.group && p.type === PropertyType.STREET);
    if (groupProps.some(p => p.isMortgaged)) {
      throw new PropertyMortgagedError(propertyId, property.name);
    }

    // Check even building rule
    if (state.rulesConfig.mustBuildEvenly) {
      const minHouses = Math.min(...groupProps.map(p => p.houses));
      if (property.houses > minHouses) {
        throw new MustBuildEvenlyError(property.group!);
      }
    }

    const spendable = this.getSpendableCash(state, player);
    if (spendable < houseCost) throw new InsufficientFundsError(player.id, houseCost, spendable, player.name);

    // Check Bank house/hotel supply limits (32 houses total, 12 hotels total)
    const totalHouses = state.board.reduce((sum, p) => sum + (p.houses >= 1 && p.houses <= 4 ? p.houses : 0), 0);
    const totalHotels = state.board.filter(p => p.houses === 5).length;

    if (property.houses === 4) {
      // Building hotel
      if (totalHotels >= state.rulesConfig.maxHotels) throw new MaxHotelsReachedError();
    } else {
      if (totalHouses >= state.rulesConfig.maxHouses) throw new MaxHousesReachedError();
    }

    const isHotel = property.houses === 4;
    this.applyFinancialTransfer(state, {
      from: player.id,
      to: 'BANK',
      amount: houseCost,
      reason: isHotel ? 'build_hotel' : 'build_house',
      description: `Built ${isHotel ? 'Hotel' : `House #${property.houses + 1}`} on ${property.name}`,
      propertyId: property.id,
      allowDebt: false,
    });
    property.houses++;
    this.moveRelatedPropertyId = property.id;
    this.moveEvents.push(
      `Built ${property.houses === 5 ? 'Hotel' : `House #${property.houses}`} on ${property.name} (-${formatMoney(houseCost)})`
    );
  }

  private executeSellHouse(state: GameState, move: Move): void {
    const { propertyId } = move.data as { propertyId: UUID };
    const property = state.board.find(p => p.id === propertyId);
    if (!property) throw new PropertyNotFoundError(propertyId);
    if (property.ownerId !== move.playerId) throw new PropertyNotOwnedError(propertyId);
    if (property.houses === 0) throw new InvalidTradeError('No houses to sell');

    const player = state.players[state.currentPlayerIndex];

    // Check even building rule
    if (state.rulesConfig.mustBuildEvenly) {
      const groupProps = state.board.filter(p => p.group === property.group && p.type === PropertyType.STREET);
      const maxHouses = Math.max(...groupProps.map(p => p.houses));
      if (property.houses < maxHouses) {
        throw new MustBuildEvenlyError(property.group!);
      }
    }

    // Breaking down a hotel (5 -> 4) requires 4 physical houses in the Bank supply
    if (property.houses === 5) {
      const totalHouses = state.board.reduce(
        (sum, p) => sum + (p.houses >= 1 && p.houses <= 4 ? p.houses : 0),
        0
      );
      if (totalHouses + 4 > state.rulesConfig.maxHouses) {
        throw new MaxHousesReachedError();
      }
    }

    const refund = state.rulesConfig.sellHousesAtHalfPrice ? Math.floor(property.houseCost / 2) : property.houseCost;
    this.applyFinancialTransfer(state, {
      from: 'BANK',
      to: player.id,
      amount: refund,
      reason: 'sell_building',
      description: `Sold building on ${property.name}`,
      propertyId: property.id,
    });
    property.houses--;
    this.moveRelatedPropertyId = property.id;
    this.moveEvents.push(`Sold building on ${property.name} (+${formatMoney(refund)})`);
    this.settleOutstandingDebt(state, player.id);
  }

  private executeMortgageProperty(state: GameState, move: Move): void {
    const { propertyId } = move.data as { propertyId: UUID };
    const property = state.board.find(p => p.id === propertyId);
    if (!property) throw new PropertyNotFoundError(propertyId);
    if (property.ownerId !== move.playerId) throw new PropertyNotOwnedError(propertyId);
    if (property.isMortgaged) throw new InvalidTradeError('Property already mortgaged');
    if (property.houses > 0) throw new CannotMortgageWithHousesError(propertyId, property.name);
    if (property.type === PropertyType.STREET && property.group) {
      const groupHasBuildings = state.board.some(
        p => p.group === property.group && p.houses > 0
      );
      if (groupHasBuildings) {
        throw new CannotMortgageWithHousesError(propertyId, property.name);
      }
    }

    const player = state.players[state.currentPlayerIndex];
    const mortgageValue = property.mortgageValue;

    property.isMortgaged = true;
    this.applyFinancialTransfer(state, {
      from: 'BANK',
      to: player.id,
      amount: mortgageValue,
      reason: 'mortgage',
      description: `Mortgaged ${property.name}`,
      propertyId: property.id,
    });
    this.moveRelatedPropertyId = property.id;
    this.moveEvents.push(`Mortgaged ${property.name} (+${formatMoney(mortgageValue)})`);
    this.settleOutstandingDebt(state, player.id);
  }

  private executeUnmortgageProperty(state: GameState, move: Move): void {
    const { propertyId } = move.data as { propertyId: UUID };
    const property = state.board.find(p => p.id === propertyId);
    if (!property) throw new PropertyNotFoundError(propertyId);
    if (property.ownerId !== move.playerId) throw new PropertyNotOwnedError(propertyId);
    if (!property.isMortgaged) throw new InvalidTradeError('Property not mortgaged');

    const player = state.players[state.currentPlayerIndex];
    const unmortgageCost = Math.ceil(property.mortgageValue * (1 + state.rulesConfig.mortgageInterestRate));
    const spendable = this.getSpendableCash(state, player);
    if (spendable < unmortgageCost) {
      throw new InsufficientFundsError(player.id, unmortgageCost, spendable, player.name);
    }

    this.applyFinancialTransfer(state, {
      from: player.id,
      to: 'BANK',
      amount: unmortgageCost,
      reason: 'unmortgage',
      description: `Unmortgaged ${property.name}`,
      propertyId: property.id,
      allowDebt: false,
    });
    property.isMortgaged = false;
    this.moveRelatedPropertyId = property.id;
    this.moveEvents.push(`Unmortgaged ${property.name} (-${formatMoney(unmortgageCost)})`);
  }

  private executeProposeTrade(state: GameState, move: Move): void {
    const tradeData = move.data as Omit<TradeOffer, 'id' | 'status' | 'createdAt' | 'expiresAt'>;
    const fromPlayer = state.players.find(p => p.id === tradeData.fromPlayerId);
    const toPlayer = state.players.find(p => p.id === tradeData.toPlayerId);

    if (!fromPlayer || !toPlayer) throw new PlayerNotInGameError(state.id, tradeData.fromPlayerId);
    if (fromPlayer.id === toPlayer.id) throw new InvalidTradeError('Cannot trade with yourself');
    if (fromPlayer.isBankrupt || toPlayer.isBankrupt) {
      const bankrupt = fromPlayer.isBankrupt ? fromPlayer : toPlayer;
      throw new PlayerBankruptError(bankrupt.id, bankrupt.name);
    }
    if (!state.rulesConfig.allowTrading) throw new InvalidTradeError('Trading is disabled');
    if (!state.rulesConfig.allowTradingWhileInJail && (fromPlayer.inJail || toPlayer.inJail)) {
      throw new InvalidTradeError('Cannot trade while in jail');
    }

    // Validate properties belong to correct players & have no buildings anywhere in their color group (§10)
    for (const propId of tradeData.offeredProperties) {
      const prop = state.board.find(p => p.id === propId);
      if (!prop || prop.ownerId !== fromPlayer.id) {
        throw new InvalidTradeError(`Property ${propId} not owned by offering player`);
      }
      if (prop.houses > 0 || (prop.group && state.board.some(gp => gp.group === prop.group && gp.houses > 0))) {
        throw new InvalidTradeError(`Sell all buildings in ${prop.name}'s color group before trading`);
      }
    }
    for (const propId of tradeData.requestedProperties) {
      const prop = state.board.find(p => p.id === propId);
      if (!prop || prop.ownerId !== toPlayer.id) {
        throw new InvalidTradeError(`Property ${propId} not owned by receiving player`);
      }
      if (prop.houses > 0 || (prop.group && state.board.some(gp => gp.group === prop.group && gp.houses > 0))) {
        throw new InvalidTradeError(`Sell all buildings in ${prop.name}'s color group before trading`);
      }
    }

    // Validate Get Out of Jail Free cards
    if (tradeData.offeredGetOutOfJailFree > fromPlayer.getOutOfJailFreeCards) {
      throw new InvalidTradeError('Offering player does not have enough Get Out of Jail Free cards');
    }
    if (tradeData.requestedGetOutOfJailFree > toPlayer.getOutOfJailFreeCards) {
      throw new InvalidTradeError('Receiving player does not have enough Get Out of Jail Free cards');
    }

    // Validate money (non-negative & never exceeding spendable cash; asset-for-cash in debt is allowed with offeredMoney === 0)
    if (tradeData.offeredMoney < 0 || tradeData.requestedMoney < 0) {
      throw new InvalidTradeError('Trade cash amounts must be non-negative');
    }
    const fromSpendable = this.getSpendableCash(state, fromPlayer);
    if (tradeData.offeredMoney > fromSpendable) {
      throw new InsufficientFundsError(fromPlayer.id, tradeData.offeredMoney, fromSpendable, fromPlayer.name);
    }
    const toSpendable = this.getSpendableCash(state, toPlayer);
    if (tradeData.requestedMoney > toSpendable) {
      throw new InsufficientFundsError(toPlayer.id, tradeData.requestedMoney, toSpendable, toPlayer.name);
    }
    if (
      tradeData.offeredMoney === 0 &&
      tradeData.requestedMoney === 0 &&
      tradeData.offeredProperties.length === 0 &&
      tradeData.requestedProperties.length === 0 &&
      tradeData.offeredGetOutOfJailFree === 0 &&
      tradeData.requestedGetOutOfJailFree === 0
    ) {
      throw new InvalidTradeError('Trade offer cannot be completely empty');
    }

    const trade: TradeOffer = {
      ...tradeData,
      id: generateUUID(),
      status: 'pending',
      createdAt: move.timestamp,
      expiresAt: move.timestamp + GAME_CONSTANTS.TRADE_TIMEOUT_MS,
    };

    if (!state.pendingTrades) state.pendingTrades = [];
    // If responding as a counter-offer to an active pending trade from recipient, mark the old offer rejected into history
    const counterTargetIdx = state.pendingTrades.findIndex(
      (t) =>
        t.status === 'pending' &&
        t.toPlayerId === fromPlayer.id &&
        t.fromPlayerId === toPlayer.id
    );
    if (counterTargetIdx !== -1) {
      const [replaced] = state.pendingTrades.splice(counterTargetIdx, 1);
      replaced.status = 'rejected';
      replaced.respondedAt = move.timestamp;
      if (!state.tradeHistory) state.tradeHistory = [];
      state.tradeHistory.push(replaced);
    }

    state.pendingTrades.push(trade);
    state.activeTrade = trade;
    if (state.phase === GamePhaseEnum.PLAYING || state.phase === GamePhaseEnum.TURN_END) {
      state.phase = GamePhaseEnum.TRADING;
    }
    const offeredNames = tradeData.offeredProperties
      .map((id) => state.board.find((p) => p.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    const wantedNames = tradeData.requestedProperties
      .map((id) => state.board.find((p) => p.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    this.moveEvents.push(
      `Proposed trade to ${toPlayer.name}${offeredNames ? ` [Give: ${offeredNames}]` : ''}${wantedNames ? ` [Want: ${wantedNames}]` : ''}`
    );
  }

  private getTradeById(state: GameState, tradeId: UUID): TradeOffer | undefined {
    const fromInbox = state.pendingTrades?.find(t => t.id === tradeId);
    if (fromInbox) return fromInbox;
    if (state.activeTrade?.id === tradeId) return state.activeTrade;
    const fromHistory = state.tradeHistory?.find(t => t.id === tradeId);
    return fromHistory;
  }

  private archiveTrade(state: GameState, trade: TradeOffer): void {
    if (state.pendingTrades) {
      state.pendingTrades = state.pendingTrades.filter(t => t.id !== trade.id);
    }
    if (!state.tradeHistory) state.tradeHistory = [];
    if (!state.tradeHistory.some(t => t.id === trade.id)) {
      state.tradeHistory.push({ ...trade });
      if (state.tradeHistory.length > 30) {
        state.tradeHistory.splice(0, state.tradeHistory.length - 30);
      }
    }
    state.activeTrade = state.pendingTrades?.[0] ?? undefined;
  }

  private invalidateIncompatibleTrades(state: GameState): void {
    if (!state.pendingTrades?.length) return;
    const valid: TradeOffer[] = [];
    for (const t of state.pendingTrades) {
      if (t.status !== 'pending') {
        this.archiveTrade(state, t);
        continue;
      }
      const fromPlayer = state.players.find(p => p.id === t.fromPlayerId);
      const toPlayer = state.players.find(p => p.id === t.toPlayerId);
      let invalidReason: string | null = null;
      if (!fromPlayer || !toPlayer || fromPlayer.isBankrupt || toPlayer.isBankrupt) {
        invalidReason = 'A player in this offer declared bankruptcy';
      } else if (this.getSpendableCash(state, fromPlayer) < t.offeredMoney) {
        invalidReason = `${fromPlayer.name} no longer has ${formatMoney(t.offeredMoney)} available cash`;
      } else if (this.getSpendableCash(state, toPlayer) < t.requestedMoney) {
        invalidReason = `${toPlayer.name} no longer has ${formatMoney(t.requestedMoney)} available cash`;
      } else {
        for (const pid of t.offeredProperties) {
          const prop = state.board.find(b => b.id === pid);
          if (!prop || prop.ownerId !== fromPlayer.id) {
            invalidReason = `${prop?.name ?? 'Property'} changed ownership`;
            break;
          }
          if (prop.houses > 0 || (prop.group && state.board.some(gp => gp.group === prop.group && gp.houses > 0))) {
            invalidReason = `Buildings added in ${prop.name}'s color group`;
            break;
          }
        }
        if (!invalidReason) {
          for (const pid of t.requestedProperties) {
            const prop = state.board.find(b => b.id === pid);
            if (!prop || prop.ownerId !== toPlayer.id) {
              invalidReason = `${prop?.name ?? 'Property'} changed ownership`;
              break;
            }
            if (prop.houses > 0 || (prop.group && state.board.some(gp => gp.group === prop.group && gp.houses > 0))) {
              invalidReason = `Buildings added in ${prop.name}'s color group`;
              break;
            }
          }
        }
      }

      if (invalidReason) {
        t.status = 'invalid';
        t.invalidReason = invalidReason;
        t.respondedAt = Date.now();
        if (!state.tradeHistory) state.tradeHistory = [];
        state.tradeHistory.push({ ...t });
        if (state.activeTrade?.id === t.id) {
          state.activeTrade = undefined;
        }
      } else {
        valid.push(t);
      }
    }
    state.pendingTrades = valid;
    if (!state.activeTrade && valid.length > 0) {
      state.activeTrade = valid[0];
    } else if (valid.length === 0) {
      state.activeTrade = undefined;
      if (state.phase === GamePhaseEnum.TRADING) {
        state.phase = state.diceRoll ? GamePhaseEnum.TURN_END : GamePhaseEnum.PLAYING;
      }
    }
  }

  private expireStaleTrades(state: GameState, now: number): number {
    const queue =
      state.pendingTrades && state.pendingTrades.length > 0
        ? state.pendingTrades
        : state.activeTrade && state.activeTrade.status === 'pending'
          ? [state.activeTrade]
          : [];
    if (queue.length === 0) return 0;

    let expiredCount = 0;
    const stillValid: TradeOffer[] = [];
    for (const t of queue) {
      if (t.status === 'pending' && t.expiresAt > 0 && now > t.expiresAt) {
        t.status = 'expired';
        t.invalidReason = 'Trade offer expired';
        t.respondedAt = t.expiresAt;
        if (!state.tradeHistory) state.tradeHistory = [];
        if (!state.tradeHistory.some((h) => h.id === t.id)) {
          state.tradeHistory.push({ ...t });
          if (state.tradeHistory.length > 30) {
            state.tradeHistory.splice(0, state.tradeHistory.length - 30);
          }
        }
        if (state.activeTrade?.id === t.id) {
          state.activeTrade = undefined;
        }
        expiredCount++;
      } else {
        stillValid.push(t);
      }
    }
    state.pendingTrades = stillValid;
    if (!state.activeTrade && stillValid.length > 0) {
      state.activeTrade = stillValid[0];
    }
    if (stillValid.length === 0 && state.phase === GamePhaseEnum.TRADING) {
      state.phase = state.diceRoll ? GamePhaseEnum.TURN_END : GamePhaseEnum.PLAYING;
    }
    return expiredCount;
  }

  private executeExpireTrade(state: GameState, move: Move): void {
    const { tradeId } = (move.data ?? {}) as { tradeId?: UUID };
    const now = move.timestamp || Date.now();
    if (tradeId) {
      const trade = this.getTradeById(state, tradeId);
      if (!trade) throw new TradeNotFoundError(tradeId);
      const isParticipantOrHost =
        move.playerId === trade.fromPlayerId ||
        move.playerId === trade.toPlayerId ||
        (Boolean(state.hostPlayerId) && move.playerId === state.hostPlayerId);
      if (!isParticipantOrHost) {
        throw new InvalidTradeError('Only trade participants or host can expire this trade');
      }
      if (trade.status !== 'pending') {
        throw new TradeAlreadyResolvedError(tradeId);
      }
      if (trade.expiresAt > 0 && now <= trade.expiresAt) {
        throw new InvalidTradeError('Trade offer has not expired yet');
      }
    }
    const count = this.expireStaleTrades(state, now);
    if (count === 0 && !tradeId) {
      throw new InvalidTradeError('No expired trades to archive');
    }
    if (count > 0) {
      this.moveEvents.push(`${count} expired trade offer${count === 1 ? '' : 's'} archived`);
    }
  }

  private executeAcceptTrade(state: GameState, move: Move): void {
    const { tradeId } = move.data as { tradeId: UUID };
    const trade = this.getTradeById(state, tradeId);
    if (!trade) throw new TradeNotFoundError(tradeId);
    if (trade.status !== 'pending') throw new TradeAlreadyResolvedError(tradeId);
    if (move.timestamp > trade.expiresAt) {
      trade.status = 'expired';
      trade.respondedAt = move.timestamp;
      this.archiveTrade(state, trade);
      throw new TradeExpiredError(tradeId);
    }

    const fromPlayer = state.players.find(p => p.id === trade.fromPlayerId);
    const toPlayer = state.players.find(p => p.id === trade.toPlayerId);
    if (!fromPlayer || !toPlayer || fromPlayer.isBankrupt || toPlayer.isBankrupt) {
      const gone = !fromPlayer || fromPlayer.isBankrupt ? fromPlayer : toPlayer;
      throw new PlayerBankruptError(gone?.id ?? trade.fromPlayerId, gone?.name);
    }
    if (toPlayer.id !== move.playerId) {
      throw new InvalidTradeError('Not the intended recipient');
    }

    // Re-validate cash, cards, property ownership, and buildings at accept time (§10)
    const fromSpendable = this.getSpendableCash(state, fromPlayer);
    if (fromSpendable < trade.offeredMoney) {
      throw new InsufficientFundsError(fromPlayer.id, trade.offeredMoney, fromSpendable, fromPlayer.name);
    }
    const toSpendable = this.getSpendableCash(state, toPlayer);
    if (toSpendable < trade.requestedMoney) {
      throw new InsufficientFundsError(toPlayer.id, trade.requestedMoney, toSpendable, toPlayer.name);
    }
    if (fromPlayer.getOutOfJailFreeCards < trade.offeredGetOutOfJailFree) {
      throw new InvalidTradeError('Offering player no longer has enough Get Out of Jail Free cards');
    }
    if (toPlayer.getOutOfJailFreeCards < trade.requestedGetOutOfJailFree) {
      throw new InvalidTradeError('Receiving player no longer has enough Get Out of Jail Free cards');
    }

    for (const propId of trade.offeredProperties) {
      const prop = state.board.find(p => p.id === propId);
      if (!prop || prop.ownerId !== fromPlayer.id) {
        throw new InvalidTradeError(`Property ${propId} is no longer owned by ${fromPlayer.name}`);
      }
      if (prop.houses > 0 || (prop.group && state.board.some(gp => gp.group === prop.group && gp.houses > 0))) {
        throw new InvalidTradeError(`Cannot accept trade while buildings exist on ${prop.name}'s color group`);
      }
    }
    for (const propId of trade.requestedProperties) {
      const prop = state.board.find(p => p.id === propId);
      if (!prop || prop.ownerId !== toPlayer.id) {
        throw new InvalidTradeError(`Property ${propId} is no longer owned by ${toPlayer.name}`);
      }
      if (prop.houses > 0 || (prop.group && state.board.some(gp => gp.group === prop.group && gp.houses > 0))) {
        throw new InvalidTradeError(`Cannot accept trade while buildings exist on ${prop.name}'s color group`);
      }
    }

    // Execute trade
    this.resolveTrade(state, trade, true, move.playerId, move.timestamp);
  }

  private executeRejectTrade(state: GameState, move: Move): void {
    const { tradeId } = move.data as { tradeId: UUID };
    const trade = this.getTradeById(state, tradeId);
    if (!trade) throw new TradeNotFoundError(tradeId);
    if (trade.status !== 'pending') throw new TradeAlreadyResolvedError(tradeId);
    if (trade.expiresAt > 0 && move.timestamp > trade.expiresAt) {
      throw new TradeExpiredError(tradeId);
    }

    const toPlayer = state.players.find(p => p.id === trade.toPlayerId);
    const fromPlayer = state.players.find(p => p.id === trade.fromPlayerId);
    const isValidResponder =
      (toPlayer && toPlayer.id === move.playerId) ||
      (fromPlayer && fromPlayer.id === move.playerId);
    if (!isValidResponder) {
      throw new InvalidTradeError('Only trade participants can decline or cancel the trade');
    }

    this.resolveTrade(state, trade, false, move.playerId, move.timestamp);
  }

  private resolveTrade(
    state: GameState,
    trade: TradeOffer,
    accepted: boolean,
    actorId?: UUID,
    respondedAt: number = Date.now()
  ): void {
    const fromPlayer = state.players.find(p => p.id === trade.fromPlayerId)!;
    const toPlayer = state.players.find(p => p.id === trade.toPlayerId)!;
    if (accepted) {
      // 1. Atomic cash transfers first so debtors selling deeds receive funds immediately
      if (trade.offeredMoney > 0) {
        this.applyFinancialTransfer(state, {
          from: fromPlayer.id,
          to: toPlayer.id,
          amount: trade.offeredMoney,
          reason: 'trade',
          description: `Trade cash from ${fromPlayer.name} to ${toPlayer.name}`,
          allowDebt: false,
        });
      }
      if (trade.requestedMoney > 0) {
        this.applyFinancialTransfer(state, {
          from: toPlayer.id,
          to: fromPlayer.id,
          amount: trade.requestedMoney,
          reason: 'trade',
          description: `Trade cash from ${toPlayer.name} to ${fromPlayer.name}`,
          allowDebt: false,
        });
      }

      // 2. Transfer properties & apply Official §9 10% Bank fee on mortgaged deeds
      for (const propId of trade.offeredProperties) {
        const prop = state.board.find(p => p.id === propId)!;
        prop.ownerId = toPlayer.id;
        fromPlayer.properties = fromPlayer.properties.filter(id => id !== propId);
        if (!toPlayer.properties.includes(propId)) toPlayer.properties.push(propId);
        if (prop.isMortgaged) {
          const transferFee = Math.ceil(prop.mortgageValue * state.rulesConfig.mortgageInterestRate);
          if (transferFee > 0) {
            this.applyFinancialTransfer(state, {
              from: toPlayer.id,
              to: 'BANK',
              amount: transferFee,
              reason: 'mortgage_transfer_fee',
              description: `10% mortgage transfer fee on ${prop.name}`,
              propertyId: prop.id,
              allowDebt: true,
            });
          }
        }
      }
      for (const propId of trade.requestedProperties) {
        const prop = state.board.find(p => p.id === propId)!;
        prop.ownerId = fromPlayer.id;
        toPlayer.properties = toPlayer.properties.filter(id => id !== propId);
        if (!fromPlayer.properties.includes(propId)) fromPlayer.properties.push(propId);
        if (prop.isMortgaged) {
          const transferFee = Math.ceil(prop.mortgageValue * state.rulesConfig.mortgageInterestRate);
          if (transferFee > 0) {
            this.applyFinancialTransfer(state, {
              from: fromPlayer.id,
              to: 'BANK',
              amount: transferFee,
              reason: 'mortgage_transfer_fee',
              description: `10% mortgage transfer fee on ${prop.name}`,
              propertyId: prop.id,
              allowDebt: true,
            });
          }
        }
      }

      // 3. Transfer Get Out of Jail Free cards
      fromPlayer.getOutOfJailFreeCards -= trade.offeredGetOutOfJailFree;
      toPlayer.getOutOfJailFreeCards += trade.offeredGetOutOfJailFree;
      toPlayer.getOutOfJailFreeCards -= trade.requestedGetOutOfJailFree;
      fromPlayer.getOutOfJailFreeCards += trade.requestedGetOutOfJailFree;

      // 4. Auto-settle any active debts using newly traded cash!
      this.settleOutstandingDebt(state, fromPlayer.id);
      this.settleOutstandingDebt(state, toPlayer.id);
    }

    const cancelledBySender = !accepted && actorId === trade.fromPlayerId;
    trade.status = accepted ? 'accepted' : cancelledBySender ? 'cancelled' : 'rejected';
    trade.respondedAt = respondedAt;
    if (cancelledBySender) {
      trade.cancelledBy = actorId;
    }
    this.archiveTrade(state, trade);
    state.phase = state.pendingJailDecisionPlayerId
      ? GamePhaseEnum.JAIL_DECISION
      : state.activeAuction?.status === 'active'
        ? GamePhaseEnum.AUCTION
        : (state.pendingTrades?.length ?? 0) > 0
          ? GamePhaseEnum.TRADING
          : GamePhaseEnum.PLAYING;
    this.moveEvents.push(
      `${accepted ? 'Accepted' : cancelledBySender ? 'Cancelled' : 'Declined'} trade with ${fromPlayer?.name ?? 'player'}`
    );
  }

  private executeEndTurn(state: GameState, _move: Move): void {
    const player = state.players[state.currentPlayerIndex];

    // Check if in jail and needs to resolve
    if (player.inJail && state.phase === GamePhaseEnum.JAIL_DECISION) {
      throw new MustResolveJailFirstError(player.id, player.name);
    }

    // Debt resolution enforcement (§15): cannot end turn while active debt remains
    const debt = this.getActiveDebtForPlayer(state, player.id);
    if (debt) {
      throw new InsufficientFundsError(player.id, debt.remainingAmount, player.money, player.name);
    }

    if (this.hasEarnedBonusRoll(state, player)) {
      state.diceRoll = undefined;
      state.extraRollGrantedThisTurn = false;
      state.declinedPropertyIdThisTurn = undefined;
      state.lastTaxPaid = undefined;
      state.rollOpportunityId = generateUUID();
      state.phase = GamePhaseEnum.PLAYING;
      return;
    }

    // Move to next player
    state.currentPlayerIndex = getNextPlayerIndex(state);
    state.turn++;
    state.diceRoll = undefined;
    state.doublesCount = 0;
    state.rollsUsedThisTurn = 0;
    state.rollOpportunityId = generateUUID();
    state.extraRollGrantedThisTurn = false;
    state.declinedPropertyIdThisTurn = undefined;
    state.gotOutOfJailWithDoubles = false;
    state.lastTaxPaid = undefined;
    state.phase = GamePhaseEnum.PLAYING;

    // Promote any off-turn pending debt owed by the newly active player
    const nextPlayer = state.players[state.currentPlayerIndex];
    if (nextPlayer && !nextPlayer.isBankrupt) {
      this.promoteNextDebtForPlayer(state, nextPlayer.id);
    }

    // Check game over
    const winnerId = checkGameOver(state);
    if (winnerId) {
      state.phase = GamePhaseEnum.GAME_OVER;
      state.winnerId = winnerId;
      state.endedAt = Date.now();
    }
  }

  private executeDeclareBankruptcy(state: GameState, move: Move): void {
    const player = state.players.find(p => p.id === move.playerId) ?? state.players[state.currentPlayerIndex];
    if (player.isBankrupt) return;

    const moveCreditorId = (move.data as { creditorId?: UUID } | undefined)?.creditorId;
    const activeDebt = this.getActiveDebtForPlayer(state, player.id);
    const creditorId = moveCreditorId ?? (activeDebt?.creditorId ?? undefined);
    const creditor = creditorId
      ? state.players.find(p => p.id === creditorId && !p.isBankrupt && p.id !== player.id)
      : undefined;

    this.settleOrExpirePendingRentsForPlayer(state, player);
    player.isBankrupt = true;

    if (creditor) {
      // Owed to another player: transfer remaining cash, building refunds, deeds, and GOOJF cards atomically
      if (player.money > 0) {
        this.applyFinancialTransfer(state, {
          from: player.id,
          to: creditor.id,
          amount: player.money,
          reason: 'bankruptcy_transfer',
          description: `Remaining cash seized by ${creditor.name} on bankruptcy`,
          allowDebt: false,
        });
      }
      for (const propId of [...player.properties]) {
        const prop = state.board.find(p => p.id === propId);
        if (prop) {
          if (prop.houses > 0) {
            const refund = prop.houses * Math.floor(prop.houseCost / 2);
            this.applyFinancialTransfer(state, {
              from: 'BANK',
              to: creditor.id,
              amount: refund,
              reason: 'bankruptcy_transfer',
              description: `Liquidated buildings on ${prop.name} for ${creditor.name}`,
              propertyId: prop.id,
            });
            prop.houses = 0;
          }
          prop.ownerId = creditor.id;
          if (!creditor.properties.includes(prop.id)) {
            creditor.properties.push(prop.id);
          }
          if (prop.isMortgaged) {
            const transferFee = Math.ceil(
              prop.mortgageValue * state.rulesConfig.mortgageInterestRate
            );
            if (transferFee > 0) {
              this.applyFinancialTransfer(state, {
                from: creditor.id,
                to: 'BANK',
                amount: transferFee,
                reason: 'mortgage_transfer_fee',
                description: `10% mortgage transfer fee on seized ${prop.name}`,
                propertyId: prop.id,
                allowDebt: true,
              });
            }
          }
        }
      }
      if (player.getOutOfJailFreeCards > 0) {
        creditor.getOutOfJailFreeCards += player.getOutOfJailFreeCards;
      }
      this.settleOutstandingDebt(state, creditor.id);
    } else {
      // Owed to the Bank (or voluntary forfeit): forfeit remaining cash to Bank, unmortgage & return deeds
      if (player.money > 0) {
        this.applyFinancialTransfer(state, {
          from: player.id,
          to: activeDebt?.toFreeParking ? 'FREE_PARKING' : 'BANK',
          amount: player.money,
          reason: 'bankruptcy_transfer',
          description: 'Remaining cash forfeited on bankruptcy',
          allowDebt: false,
        });
      }
      for (const propId of [...player.properties]) {
        const prop = state.board.find(p => p.id === propId);
        if (prop) {
          prop.ownerId = null;
          prop.houses = 0;
          prop.isMortgaged = false;
        }
      }
    }

    // Clear debts owed by the bankrupt player (and any auction/trade involving them)
    if (state.activeDebt?.debtorId === player.id) {
      state.activeDebt.status = 'bankrupt';
      state.activeDebt = undefined;
    }
    if (state.pendingDebts?.length) {
      state.pendingDebts = state.pendingDebts.filter(d => d.debtorId !== player.id);
    }
    const nextIdxPlayer = state.players[state.currentPlayerIndex];
    if (nextIdxPlayer && !nextIdxPlayer.isBankrupt) {
      this.promoteNextDebtForPlayer(state, nextIdxPlayer.id);
    }

    if (state.activeAuction) {
      state.activeAuction.bidders = state.activeAuction.bidders.filter(id => id !== player.id);
      if (state.activeAuction.currentBidderId === player.id) {
        state.activeAuction.currentBidderId = null;
        state.activeAuction.currentBid = 0;
      }
      if (state.activeAuction.bidders.length === 0) {
        state.activeAuction = undefined;
        if (state.phase === GamePhaseEnum.AUCTION) {
          state.phase = GamePhaseEnum.PLAYING;
        }
      }
    }
    if (state.pendingTrades?.length) {
      const surviving: TradeOffer[] = [];
      for (const t of state.pendingTrades) {
        if (t.fromPlayerId === player.id || t.toPlayerId === player.id) {
          t.status = 'invalid';
          t.invalidReason = `${player.name} declared bankruptcy`;
          t.respondedAt = move.timestamp;
          if (!state.tradeHistory) state.tradeHistory = [];
          state.tradeHistory.push({ ...t });
        } else {
          surviving.push(t);
        }
      }
      state.pendingTrades = surviving;
      state.activeTrade = surviving[0] ?? undefined;
      if (state.phase === GamePhaseEnum.TRADING && !state.activeTrade) {
        state.phase = GamePhaseEnum.PLAYING;
      }
    } else if (
      state.activeTrade &&
      (state.activeTrade.fromPlayerId === player.id || state.activeTrade.toPlayerId === player.id)
    ) {
      state.activeTrade = undefined;
      if (state.phase === GamePhaseEnum.TRADING) {
        state.phase = GamePhaseEnum.PLAYING;
      }
    }

    player.money = 0;
    player.getOutOfJailFreeCards = 0;
    player.properties = [];
    this.moveEvents.push(
      `Declared bankruptcy${creditor ? ` — assets claimed by ${creditor.name}` : ' — returned deeds to Bank'}`
    );

    // Check game over or advance to next solvent player
    this.advanceAfterBankruptcy(state);
  }

  private executeCollectRent(state: GameState, move: Move): void {
    const { rentId } = (move.data ?? {}) as { rentId?: string };
    const rentEv =
      (rentId ? state.rentEvents?.find(r => r.id === rentId) : undefined) ??
      (state.lastRentEvent && (!rentId || state.lastRentEvent.id === rentId)
        ? state.lastRentEvent
        : undefined);
    if (!rentEv) {
      throw new InvalidTradeError('Rent claim not found');
    }
    if (rentEv.ownerId !== move.playerId) {
      const actor = state.players.find(p => p.id === move.playerId);
      const expectedOwner = state.players.find(p => p.id === rentEv.ownerId);
      throw new NotYourTurnError(state.id, move.playerId, rentEv.ownerId, actor?.name, expectedOwner?.name);
    }
    if (rentEv.collected) {
      throw new InvalidTradeError('Rent has already been collected');
    }
    if (rentEv.expired) {
      throw new InvalidTradeError('Rent collection window has already expired');
    }
    const now = move.timestamp || Date.now();
    if (rentEv.expiresAt && now > rentEv.expiresAt) {
      throw new InvalidTradeError('Rent collection window expired');
    }

    const visitor = state.players.find(p => p.id === rentEv.visitorId && !p.isBankrupt);
    const owner = state.players.find(p => p.id === rentEv.ownerId && !p.isBankrupt);
    let actualCollected = 0;
    let debtCreated = 0;

    if (visitor && owner && rentEv.amount > 0) {
      const tx = this.applyFinancialTransfer(state, {
        from: visitor.id,
        to: owner.id,
        amount: rentEv.amount,
        reason: 'rent',
        description: `Rent on ${rentEv.propertyName}`,
        propertyId: rentEv.propertyId,
        allowDebt: true,
        excludePendingRentId: rentEv.id,
        idempotencyKey: `collect-rent:${rentEv.id}`,
      });
      actualCollected = tx.actualAmount;
      debtCreated = tx.debtCreated;
    }

    const markCollected = (rec: typeof rentEv) => {
      rec.collected = true;
      rec.acknowledged = true;
      rec.pendingCredit = 0;
      rec.status = 'collected';
    };
    markCollected(rentEv);
    if (state.lastRentEvent && state.lastRentEvent.id === rentEv.id) {
      markCollected(state.lastRentEvent);
    }

    if (visitor && owner && debtCreated > 0) {
      this.autoBankruptIfNoAssets(state, visitor.id, owner.id);
    }

    this.moveRelatedPropertyId = rentEv.propertyId;
    this.moveEvents.push(
      debtCreated > 0
        ? `Collected ${formatMoney(actualCollected)} rent from ${rentEv.visitorName} on ${rentEv.propertyName} (${formatMoney(debtCreated)} debt owed)`
        : `Collected ${formatMoney(actualCollected)} rent from ${rentEv.visitorName} on ${rentEv.propertyName}`
    );
  }

  private executeExpireRent(state: GameState, move: Move): void {
    const { rentId } = (move.data ?? {}) as { rentId?: string };
    const rentEv =
      (rentId ? state.rentEvents?.find(r => r.id === rentId) : undefined) ??
      (state.lastRentEvent && (!rentId || state.lastRentEvent.id === rentId)
        ? state.lastRentEvent
        : undefined);
    if (!rentEv) {
      throw new InvalidTradeError('Rent claim not found');
    }
    const isOwner = move.playerId === rentEv.ownerId;
    const isHostAuthority = Boolean(state.hostPlayerId && move.playerId === state.hostPlayerId);
    if (!isOwner && !isHostAuthority) {
      const actor = state.players.find(p => p.id === move.playerId);
      const expectedOwner = state.players.find(p => p.id === rentEv.ownerId);
      throw new NotYourTurnError(state.id, move.playerId, rentEv.ownerId, actor?.name, expectedOwner?.name);
    }
    if (rentEv.collected || rentEv.acknowledged) {
      throw new InvalidTradeError('Rent was already collected');
    }
    if (rentEv.expired) {
      throw new InvalidTradeError('Rent window already expired');
    }
    const now = move.timestamp || Date.now();
    if (rentEv.expiresAt && now < rentEv.expiresAt) {
      throw new InvalidTradeError('Rent window has not expired yet');
    }

    rentEv.expired = true;
    rentEv.pendingCredit = 0;
    rentEv.status = 'expired';
    if (state.lastRentEvent && state.lastRentEvent.id === rentEv.id) {
      state.lastRentEvent.expired = true;
      state.lastRentEvent.pendingCredit = 0;
      state.lastRentEvent.status = 'expired';
    }
    this.moveRelatedPropertyId = rentEv.propertyId;
    this.moveEvents.push(`Rent window expired for ${rentEv.visitorName} on ${rentEv.propertyName}`);
  }

  private advanceAfterBankruptcy(state: GameState): void {
    const winnerId = checkGameOver(state);
    if (winnerId) {
      state.phase = GamePhaseEnum.GAME_OVER;
      state.winnerId = winnerId;
      state.endedAt = Date.now();
    } else if (state.players[state.currentPlayerIndex]?.isBankrupt) {
      state.currentPlayerIndex = getNextPlayerIndex(state);
      state.turn++;
      state.diceRoll = undefined;
      state.doublesCount = 0;
      state.rollsUsedThisTurn = 0;
      state.rollOpportunityId = generateUUID();
      state.extraRollGrantedThisTurn = false;
      state.declinedPropertyIdThisTurn = undefined;
      state.gotOutOfJailWithDoubles = false;
      state.lastTaxPaid = undefined;
      state.activeAuction = undefined;
      state.activeTrade = state.pendingTrades?.[0] ?? undefined;
      state.pendingJailDecisionPlayerId = undefined;
      state.phase = GamePhaseEnum.PLAYING;
      const nextPlayer = state.players[state.currentPlayerIndex];
      if (nextPlayer && !nextPlayer.isBankrupt) {
        this.promoteNextDebtForPlayer(state, nextPlayer.id);
      }
    }
  }

  // ============================================
  // Centralized Atomic Transaction & Debt Ledger
  // ============================================

  private getPendingRentReservedForPlayer(
    state: GameState,
    playerId: UUID,
    excludeRentId?: string
  ): number {
    return (state.rentEvents ?? [])
      .filter(r => r.visitorId === playerId && !r.collected && !r.expired && r.id !== excludeRentId)
      .reduce((sum, r) => sum + Math.max(0, r.amount), 0);
  }

  private getSpendableCash(state: GameState, player: Player, excludeRentId?: string): number {
    return Math.max(
      0,
      player.money - this.getPendingRentReservedForPlayer(state, player.id, excludeRentId)
    );
  }

  private applyFinancialTransfer(
    state: GameState,
    params: {
      from: FinancialParty;
      to: FinancialParty;
      amount: number;
      reason: TransactionReason;
      description: string;
      propertyId?: UUID;
      allowDebt?: boolean;
      excludePendingRentId?: string;
      idempotencyKey?: string;
    }
  ): FinancialTransaction {
    if (!Number.isFinite(params.amount) || params.amount < 0) {
      throw new InvalidBidError('Transaction amount must be non-negative');
    }
    const requestedAmount = Math.floor(params.amount);
    if (params.from === params.to && params.from !== 'BANK') {
      throw new InvalidTradeError('Sender and receiver cannot be the same party');
    }
    if (!state.transactions) state.transactions = [];
    if (params.idempotencyKey) {
      const existing = state.transactions.find(t => t.idempotencyKey === params.idempotencyKey);
      if (existing) return existing;
    }

    let actualAmount = requestedAmount;
    const fromPlayer =
      params.from !== 'BANK' && params.from !== 'FREE_PARKING'
        ? state.players.find(p => p.id === params.from)
        : undefined;
    const toPlayer =
      params.to !== 'BANK' && params.to !== 'FREE_PARKING'
        ? state.players.find(p => p.id === params.to)
        : undefined;

    if (params.from === 'FREE_PARKING') {
      actualAmount = Math.min(requestedAmount, Math.max(0, state.freeParkingJackpot));
      state.freeParkingJackpot = Math.max(0, state.freeParkingJackpot - actualAmount);
    } else if (fromPlayer) {
      const availableSpendable = this.getSpendableCash(
        state,
        fromPlayer,
        params.excludePendingRentId
      );
      if (!params.allowDebt && availableSpendable < requestedAmount) {
        throw new InsufficientFundsError(
          fromPlayer.id,
          requestedAmount,
          availableSpendable,
          fromPlayer.name
        );
      }
      actualAmount = Math.min(requestedAmount, availableSpendable);
      fromPlayer.money = Math.max(0, fromPlayer.money - actualAmount);
    }

    if (params.to === 'FREE_PARKING') {
      state.freeParkingJackpot += actualAmount;
    } else if (toPlayer) {
      toPlayer.money = Math.max(0, toPlayer.money) + actualAmount;
    }

    const debtCreated = fromPlayer ? Math.max(0, requestedAmount - actualAmount) : 0;
    if (debtCreated > 0 && fromPlayer) {
      const obligation: DebtObligation = {
        id: generateUUID(),
        debtorId: fromPlayer.id,
        creditorId: toPlayer ? toPlayer.id : null,
        toFreeParking: params.to === 'FREE_PARKING',
        originalAmount: requestedAmount,
        paidAmount: actualAmount,
        remainingAmount: debtCreated,
        reason: params.description,
        propertyId: params.propertyId,
        createdAt: Date.now(),
        status: 'active',
      };
      const currentActor = state.players[state.currentPlayerIndex];
      if (!state.activeDebt && currentActor?.id === fromPlayer.id) {
        state.activeDebt = obligation;
      } else {
        if (!state.pendingDebts) state.pendingDebts = [];
        state.pendingDebts.push(obligation);
      }
    }

    const now = Date.now();
    const tx: FinancialTransaction = {
      id: generateUUID(),
      idempotencyKey: params.idempotencyKey,
      from: params.from,
      to: params.to,
      requestedAmount,
      actualAmount,
      debtCreated,
      status: debtCreated > 0 ? 'partial' : 'completed',
      reason: params.reason,
      description: params.description,
      propertyId: params.propertyId,
      turn: state.turn,
      timestamp: now,
      completedAt: now,
    };

    state.transactions.push(tx);
    if (state.transactions.length > 150) {
      state.transactions.splice(0, state.transactions.length - 150);
    }

    return tx;
  }

  private getActiveDebtForPlayer(state: GameState, playerId: UUID): DebtObligation | undefined {
    if (
      state.activeDebt &&
      state.activeDebt.debtorId === playerId &&
      state.activeDebt.status === 'active' &&
      state.activeDebt.remainingAmount > 0
    ) {
      return state.activeDebt;
    }
    return undefined;
  }

  private promoteNextDebtForPlayer(state: GameState, playerId: UUID): void {
    if (state.activeDebt && state.activeDebt.status === 'active' && state.activeDebt.remainingAmount > 0) {
      return;
    }
    if (!state.pendingDebts?.length) return;
    const idx = state.pendingDebts.findIndex(
      d => d.debtorId === playerId && d.status === 'active' && d.remainingAmount > 0
    );
    if (idx !== -1) {
      const [promoted] = state.pendingDebts.splice(idx, 1);
      state.activeDebt = promoted;
    }
  }

  private settleOutstandingDebt(state: GameState, playerId: UUID): void {
    const player = state.players.find(p => p.id === playerId && !p.isBankrupt);
    if (!player) return;

    this.promoteNextDebtForPlayer(state, playerId);

    while (player.money > 0) {
      const debt = this.getActiveDebtForPlayer(state, playerId);
      if (!debt) break;

      const targetCreditor = debt.creditorId
        ? state.players.find(p => p.id === debt.creditorId && !p.isBankrupt)
        : null;
      const destination: FinancialParty = targetCreditor
        ? targetCreditor.id
        : debt.toFreeParking
          ? 'FREE_PARKING'
          : 'BANK';

      const payNow = Math.min(player.money, debt.remainingAmount);
      if (payNow <= 0) break;

      this.applyFinancialTransfer(state, {
        from: player.id,
        to: destination,
        amount: payNow,
        reason: 'debt_settlement',
        description: `Settled ${formatMoney(payNow)} toward ${debt.reason}`,
        propertyId: debt.propertyId,
        allowDebt: false,
      });

      debt.paidAmount += payNow;
      debt.remainingAmount = Math.max(0, debt.remainingAmount - payNow);
      if (debt.remainingAmount === 0) {
        debt.status = 'settled';
        state.activeDebt = undefined;
        this.moveEvents.push(`Cleared debt (${debt.reason})`);
        this.promoteNextDebtForPlayer(state, playerId);
      }
    }
  }

  private settleOrExpirePendingRentsForPlayer(state: GameState, player: Player): void {
    if (!state.rentEvents?.length) return;
    for (const r of state.rentEvents) {
      if (!r.collected && !r.expired && r.visitorId === player.id) {
        const rentOwner = state.players.find(
          o => o.id === r.ownerId && !o.isBankrupt && o.id !== player.id
        );
        if (rentOwner && r.amount > 0 && player.money > 0) {
          const payAmt = Math.min(this.getSpendableCash(state, player, r.id), r.amount);
          if (payAmt > 0) {
            this.applyFinancialTransfer(state, {
              from: player.id,
              to: rentOwner.id,
              amount: payAmt,
              reason: 'rent',
              description: `Pending rent on ${r.propertyName} settled on bankruptcy`,
              propertyId: r.propertyId,
              allowDebt: false,
              excludePendingRentId: r.id,
              idempotencyKey: `collect-rent:${r.id}`,
            });
            r.collected = true;
            r.acknowledged = true;
            r.pendingCredit = 0;
            r.status = 'collected';
          } else {
            r.expired = true;
            r.pendingCredit = 0;
            r.status = 'expired';
          }
        } else {
          r.expired = true;
          r.pendingCredit = 0;
          r.status = 'expired';
        }
      } else if (!r.collected && !r.expired && r.ownerId === player.id) {
        r.expired = true;
        r.pendingCredit = 0;
        r.status = 'expired';
      }
    }
    if (state.lastRentEvent && !state.lastRentEvent.collected && !state.lastRentEvent.expired) {
      if (state.lastRentEvent.visitorId === player.id || state.lastRentEvent.ownerId === player.id) {
        const synced = state.rentEvents.find(r => r.id === state.lastRentEvent!.id);
        if (synced) {
          state.lastRentEvent = { ...synced };
        } else {
          state.lastRentEvent.expired = true;
          state.lastRentEvent.pendingCredit = 0;
          state.lastRentEvent.status = 'expired';
        }
      }
    }
  }

  private autoBankruptIfNoAssets(state: GameState, playerId: UUID, creditorId: UUID | null): void {
    const player = state.players.find(p => p.id === playerId);
    if (!player || player.isBankrupt) return;

    const totalOwed =
      (state.activeDebt?.debtorId === playerId && state.activeDebt.status === 'active'
        ? state.activeDebt.remainingAmount
        : 0) +
      (state.pendingDebts ?? [])
        .filter(d => d.debtorId === playerId && d.status === 'active')
        .reduce((sum, d) => sum + d.remainingAmount, 0);

    if (
      totalOwed > 0 &&
      player.money <= 0 &&
      player.properties.length === 0 &&
      player.getOutOfJailFreeCards === 0
    ) {
      this.settleOrExpirePendingRentsForPlayer(state, player);
      player.isBankrupt = true;
      if (state.activeDebt?.debtorId === playerId) {
        state.activeDebt.status = 'bankrupt';
        state.activeDebt = undefined;
      }
      if (state.pendingDebts?.length) {
        state.pendingDebts = state.pendingDebts.filter(d => d.debtorId !== playerId);
      }
      this.moveEvents.push(
        `${player.name} bankrupt${creditorId ? ' (no remaining assets)' : ' to Bank'}`
      );
      this.advanceAfterBankruptcy(state);
    }
  }

  private refreshPlayerNetWorth(state: GameState, player: Player): void {
    if (player.isBankrupt) {
      player.netWorth = 0;
      return;
    }
    const equity = calculateNetWorth(player, state.board);
    const activeOwed =
      state.activeDebt?.debtorId === player.id && state.activeDebt.status === 'active'
        ? state.activeDebt.remainingAmount
        : 0;
    const queuedOwed = (state.pendingDebts ?? [])
      .filter(d => d.debtorId === player.id && d.status === 'active')
      .reduce((sum, d) => sum + d.remainingAmount, 0);
    player.netWorth = equity - activeOwed - queuedOwed;
  }

  private transferMoney(state: GameState, fromId: UUID, toId: UUID, amount: number): void {
    this.applyFinancialTransfer(state, {
      from: fromId,
      to: toId,
      amount,
      reason: 'trade',
      description: 'Direct transfer',
      allowDebt: true,
    });
  }

  /**
   * Start a new game from lobby
   */
  static createFromLobby(
    gameId: UUID,
    lobbyId: UUID,
    players: Player[],
    rulesConfig: Partial<RulesConfig>
  ): GameEngine {
    const mergedRules = mergeRulesConfig(rulesConfig);
    const initialState = createInitialGameState(gameId, lobbyId, players, mergedRules);
    return new GameEngine(initialState);
  }

  /**
   * Replay a game from move log
   */
  static replay(initialState: GameState, moves: Move[]): GameState {
    const engine = new GameEngine(cloneGameState(initialState));
    for (const move of moves) {
      engine.applyMove(move);
    }
    return engine.getState();
  }

  /**
   * Get possible actions for current player
   */
  getPossibleActions(): PlayerAction[] {
    const state = this.state;
    const player = state.players[state.currentPlayerIndex];
    const actions: PlayerAction[] = [];

    if (state.phase === GamePhaseEnum.GAME_OVER) return actions;

    const inDebt = Boolean(this.getActiveDebtForPlayer(state, player.id));

    switch (state.phase) {
      case GamePhaseEnum.PLAYING: {
        if (!state.diceRoll && !inDebt) {
          actions.push(PlayerActionEnum.ROLL_DICE);
        }
        if (player.inJail && !inDebt) {
          if (player.getOutOfJailFreeCards > 0) {
            actions.push(PlayerActionEnum.USE_GET_OUT_OF_JAIL_FREE);
          }
          if (player.money >= state.rulesConfig.bailAmount) {
            actions.push(PlayerActionEnum.PAY_JAIL_BAIL);
          }
        }
        // Official rules allow managing properties (build/sell/mortgage) before/after rolling & in Jail
        const ownedProps = getPlayerProperties(state.board, player.id);
        for (const prop of ownedProps) {
          if (prop.type === PropertyType.STREET && !prop.isMortgaged) {
            if (!inDebt && hasMonopoly(state.board, player.id, prop.group!) && prop.houses < 5) {
              actions.push(PlayerActionEnum.BUILD_HOUSE);
            }
            if (prop.houses > 0) {
              actions.push(PlayerActionEnum.SELL_HOUSE);
            }
          }
          if (!prop.isMortgaged && prop.houses === 0) {
            actions.push(PlayerActionEnum.MORTGAGE_PROPERTY);
          }
          if (!inDebt && prop.isMortgaged) {
            actions.push(PlayerActionEnum.UNMORTGAGE_PROPERTY);
          }
        }
        // Trading (allowed during debt resolution to raise cash via asset-for-cash!)
        if (state.rulesConfig.allowTrading && (!player.inJail || state.rulesConfig.allowTradingWhileInJail)) {
          actions.push(PlayerActionEnum.PROPOSE_TRADE);
        }
        if (state.diceRoll && !inDebt) {
          actions.push(PlayerActionEnum.END_TURN);
        }
        actions.push(PlayerActionEnum.DECLARE_BANKRUPTCY);
        break;
      }

      case GamePhaseEnum.TURN_END:
        if (!inDebt) {
          actions.push(PlayerActionEnum.END_TURN);
          actions.push(PlayerActionEnum.BUILD_HOUSE);
          actions.push(PlayerActionEnum.UNMORTGAGE_PROPERTY);
        }
        actions.push(PlayerActionEnum.SELL_HOUSE);
        actions.push(PlayerActionEnum.MORTGAGE_PROPERTY);
        if (state.rulesConfig.allowTrading && (!player.inJail || state.rulesConfig.allowTradingWhileInJail)) {
          actions.push(PlayerActionEnum.PROPOSE_TRADE);
        }
        actions.push(PlayerActionEnum.DECLARE_BANKRUPTCY);
        break;

      case GamePhaseEnum.AUCTION:
        if (state.activeAuction?.bidders.includes(player.id)) {
          actions.push(PlayerActionEnum.AUCTION_BID);
        }
        break;

      case GamePhaseEnum.TRADING:
        if (!state.diceRoll && !inDebt) {
          actions.push(PlayerActionEnum.ROLL_DICE);
        }
        if (state.diceRoll && !inDebt) {
          actions.push(PlayerActionEnum.END_TURN);
        }
        if (state.rulesConfig.allowTrading && (!player.inJail || state.rulesConfig.allowTradingWhileInJail)) {
          actions.push(PlayerActionEnum.PROPOSE_TRADE);
        }
        if (state.pendingTrades?.some(t => t.toPlayerId === player.id && t.status === 'pending') || state.activeTrade?.toPlayerId === player.id) {
          actions.push(PlayerActionEnum.ACCEPT_TRADE);
          actions.push(PlayerActionEnum.REJECT_TRADE);
        }
        if (!inDebt) {
          actions.push(PlayerActionEnum.BUILD_HOUSE);
          actions.push(PlayerActionEnum.UNMORTGAGE_PROPERTY);
        }
        actions.push(PlayerActionEnum.SELL_HOUSE);
        actions.push(PlayerActionEnum.MORTGAGE_PROPERTY);
        actions.push(PlayerActionEnum.DECLARE_BANKRUPTCY);
        break;

      case GamePhaseEnum.JAIL_DECISION:
        if (state.pendingJailDecisionPlayerId === player.id) {
          if (player.getOutOfJailFreeCards > 0) {
            actions.push(PlayerActionEnum.USE_GET_OUT_OF_JAIL_FREE);
          }
          if (player.money >= state.rulesConfig.bailAmount) {
            actions.push(PlayerActionEnum.PAY_JAIL_BAIL);
          }
          actions.push(PlayerActionEnum.SELL_HOUSE);
          actions.push(PlayerActionEnum.MORTGAGE_PROPERTY);
          if (state.rulesConfig.allowTrading && state.rulesConfig.allowTradingWhileInJail) {
            actions.push(PlayerActionEnum.PROPOSE_TRADE);
          }
          actions.push(PlayerActionEnum.DECLARE_BANKRUPTCY);
        }
        break;
    }

    return actions;
  }
}