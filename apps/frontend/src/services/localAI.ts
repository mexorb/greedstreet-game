import {
  Auction,
  GamePhase,
  PlayerAction,
  Property,
  PropertyType,
  RentEventRecord,
  TradeOffer,
  hasMonopoly,
  type GameState,
  type Player,
  type UUID,
} from '@greedstreet/shared';

const AI_NAME_POOL = [
  'Aarav',
  'Zara',
  'Vikram',
  'Maya',
  'Rohan',
  'Elena',
  'Kabir',
  'Sora',
  'Nikhil',
  'Chloe',
  'Arjun',
  'Nova',
  'Meera',
  'Lucas',
  'Dev',
  'Iris',
  'Tara',
  'Leo',
  'Kiran',
  'Milo',
  'Ananya',
  'Felix',
  'Priya',
  'Julian',
];

/**
 * Picks unique randomized names for AI players, avoiding any names already in use.
 */
export function pickRandomAINames(count: number, excludeNames: string[] = []): string[] {
  const taken = new Set(excludeNames.map((n) => n.trim().toLowerCase()));
  const candidates = AI_NAME_POOL.filter((n) => !taken.has(n.toLowerCase()));
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const picked: string[] = [];
  for (let i = 0; i < count; i++) {
    if (candidates[i]) {
      picked.push(candidates[i]);
    } else {
      picked.push(`Mogul ${Math.floor(100 + Math.random() * 900)}`);
    }
  }
  return picked;
}

export function pickRandomAIName(excludeNames: string[] = []): string {
  return pickRandomAINames(1, excludeNames)[0];
}

const FUNNY_PLAYER_NAMES = [
  'Sir Tax Evader',
  'Bankrupt Bob',
  'Broke Billionaire',
  'Lord Rent-a-Lot',
  'Jailbird Jerry',
  'Hotel Hoarder',
  'Dice Gremlin',
  'Penny Pincher',
  'Free Parking Phil',
  'GreedStreet Goblin',
  'Chance Taker',
  'Mortgage Mogul',
  'Cashless Carl',
  'Rent Collector Rex',
  'Double Sixes Dan',
  'Luxury Tax Larry',
];

export function pickFunnyPlayerName(excludeNames: string[] = []): string {
  const taken = new Set(excludeNames.map((n) => n.trim().toLowerCase()));
  const pool = FUNNY_PLAYER_NAMES.filter((n) => !taken.has(n.toLowerCase()));
  if (pool.length > 0) {
    return pool[Math.floor(Math.random() * pool.length)];
  }
  return `Sarcastic Mogul #${Math.floor(100 + Math.random() * 900)}`;
}

export interface AIDecision {
  type:
    | 'rollDice'
    | 'buyProperty'
    | 'passAuction'
    | 'startAuction'
    | 'buildHouse'
    | 'sellHouse'
    | 'mortgageProperty'
    | 'unmortgageProperty'
    | 'payJailBail'
    | 'useGOOJF'
    | 'acceptTrade'
    | 'rejectTrade'
    | 'counterTrade'
    | 'proposeTrade'
    | 'endTurn'
    | 'declareBankruptcy';
  propertyId?: UUID;
  tradeId?: UUID;
  reason?: string;
  tradeData?: Omit<TradeOffer, 'id' | 'status' | 'createdAt' | 'expiresAt'>;
}

export type AIAuctionDecision =
  | { action: 'bid'; amount: number }
  | { action: 'pass' };

export type AITradeEvaluation =
  | { decision: 'accept'; reason: string }
  | { decision: 'reject'; reason: string }
  | {
      decision: 'counter';
      reason: string;
      counterOffer: Omit<TradeOffer, 'id' | 'status' | 'createdAt' | 'expiresAt'>;
    };

/** Cash available after subtracting uncollected pending rent owed by this player */
function getAISpendableCash(state: GameState, aiPlayer: Player): number {
  const reserved = (state.rentEvents ?? [])
    .filter((r) => r.visitorId === aiPlayer.id && !r.collected && !r.expired)
    .reduce((sum, r) => sum + Math.max(0, r.amount), 0);
  return Math.max(0, aiPlayer.money - reserved);
}

/**
 * Dynamic AI decision for whether and how quickly to collect a pending 16s rent popup.
 */
export function evaluateAIRentCollection(
  _state: GameState,
  aiOwner: Player,
  rentEv: RentEventRecord,
  speedMult = 1,
  randomFn: () => number = Math.random
): { collect: boolean; delayMs: number } {
  if (aiOwner.isBankrupt || rentEv.collected || rentEv.expired) {
    return { collect: false, delayMs: 0 };
  }
  const difficulty = aiOwner.aiDifficulty ?? 'medium';
  let attentionProb =
    difficulty === 'hard' ? 0.96 : difficulty === 'easy' ? 0.74 : 0.88;
  // Large rents or low cash grab immediate AI attention
  if (rentEv.amount >= 80 || aiOwner.money < 300) {
    attentionProb = Math.min(0.99, attentionProb + 0.1);
  }
  if (randomFn() > attentionProb) {
    return { collect: false, delayMs: 0 };
  }

  const minMs = difficulty === 'hard' ? 1100 : difficulty === 'easy' ? 3200 : 1900;
  const spreadMs = difficulty === 'hard' ? 1600 : difficulty === 'easy' ? 5200 : 3200;
  const urgencyFactor = rentEv.amount >= 100 || aiOwner.money < 250 ? 0.7 : 1;
  const clampedMult = Math.min(1.25, Math.max(0.55, speedMult));
  const rawDelay = Math.round((minMs + randomFn() * spreadMs) * urgencyFactor * clampedMult);
  return {
    collect: true,
    delayMs: Math.min(12500, Math.max(900, rawDelay)),
  };
}

/**
 * Score how much a property is worth to a given player considering set completion & opponent blocking.
 */
function scorePropertyForPlayer(
  state: GameState,
  player: Player,
  prop: Property,
  forGivingUp = false
): number {
  let value = prop.isMortgaged ? Math.floor(prop.price * 0.55) : prop.price;

  if (prop.group) {
    const groupProps = state.board.filter((p) => p.group === prop.group);
    const ownedInGroup = groupProps.filter((p) => p.ownerId === player.id).length;

    if (forGivingUp) {
      // Giving up part of a set or full monopoly carries a heavy strategic premium
      if (ownedInGroup === groupProps.length) value += 420;
      else if (ownedInGroup >= 2) value += 220;
      else if (ownedInGroup === 1) value += 40;
    } else {
      // Completing a monopoly or pairing up adds strong incentive
      if (ownedInGroup === groupProps.length - 1) value += 340;
      else if (ownedInGroup >= 1) value += 120;
    }

    // Check if an opponent is 1 away from a monopoly (blocking / enabling risk)
    const opponentNearSet = state.players.some(
      (op) =>
        op.id !== player.id &&
        !op.isBankrupt &&
        groupProps.filter((p) => p.ownerId === op.id).length === groupProps.length - 1
    );
    if (opponentNearSet) {
      value += forGivingUp ? 250 : 140;
    }
  }

  return value;
}

/**
 * Dynamic, unpredictable AI auction bidder for Human vs AI and AI vs AI bidding wars.
 */
export function evaluateAIAuctionBid(
  state: GameState,
  aiPlayer: Player,
  property: Property,
  auction: Auction,
  randomFn: () => number = Math.random
): AIAuctionDecision {
  if (
    aiPlayer.isBankrupt ||
    auction.currentBidderId === aiPlayer.id ||
    !auction.bidders.includes(aiPlayer.id)
  ) {
    return { action: 'pass' };
  }

  const reserve =
    aiPlayer.aiDifficulty === 'hard'
      ? 35
      : aiPlayer.aiDifficulty === 'easy'
        ? 110
        : 70;
  const maxAffordable = aiPlayer.money - reserve;
  if (maxAffordable <= auction.currentBid + 5) {
    return { action: 'pass' };
  }

  // Strategic appraisal
  let strategicMult = 1.0;
  if (property.group) {
    const groupProps = state.board.filter((p) => p.group === property.group);
    const aiOwned = groupProps.filter((p) => p.ownerId === aiPlayer.id).length;
    if (aiOwned === groupProps.length - 1) {
      strategicMult = 1.68; // Completes monopoly!
    } else if (aiOwned > 0) {
      strategicMult = 1.28;
    } else {
      const oppNeedsOne = state.players.some(
        (op) =>
          op.id !== aiPlayer.id &&
          !op.isBankrupt &&
          groupProps.filter((p) => p.ownerId === op.id).length === groupProps.length - 1
      );
      if (oppNeedsOne) strategicMult = 1.32; // Block opponent monopoly!
    }
  }

  // Unpredictable mood factor + occasional human-like ego-overbid or cautious fold
  const mistakeChance = aiPlayer.aiDifficulty === 'easy' ? 0.16 : aiPlayer.aiDifficulty === 'medium' ? 0.09 : 0.03;
  const isImpulsiveOverbid = randomFn() < mistakeChance;
  const mood = isImpulsiveOverbid ? 1.38 + randomFn() * 0.2 : 0.72 + randomFn() * 0.56;
  const maxWillingness = Math.min(
    maxAffordable,
    Math.floor(property.price * strategicMult * mood)
  );

  const stepOptions = [10, 15, 20, 25, 35];
  const step = stepOptions[Math.floor(randomFn() * stepOptions.length)];
  const nextBid =
    auction.currentBid === 0
      ? Math.max(10, Math.floor(property.price * (0.42 + randomFn() * 0.25)))
      : auction.currentBid + step;

  if (nextBid <= maxWillingness) {
    return { action: 'bid', amount: nextBid };
  }

  return { action: 'pass' };
}

/**
 * Evaluate incoming TradeOffer dynamically; can Accept, Counter-Offer (sometimes), or Reject.
 */
export function evaluateAITradeOffer(
  state: GameState,
  aiPlayer: Player,
  trade: TradeOffer,
  randomFn: () => number = Math.random
): AITradeEvaluation {
  const proposer = state.players.find((p) => p.id === trade.fromPlayerId);
  if (!proposer) {
    return { decision: 'reject', reason: `${aiPlayer.name} couldn't find the trading partner.` };
  }

  // Score incoming value to AI vs outgoing value from AI
  let gainScore = trade.offeredMoney + trade.offeredGetOutOfJailFree * 50;
  for (const propId of trade.offeredProperties) {
    const prop = state.board.find((p) => p.id === propId);
    if (prop) gainScore += scorePropertyForPlayer(state, aiPlayer, prop, false);
  }

  let loseScore = trade.requestedMoney + trade.requestedGetOutOfJailFree * 50;
  for (const propId of trade.requestedProperties) {
    const prop = state.board.find((p) => p.id === propId);
    if (prop) loseScore += scorePropertyForPlayer(state, aiPlayer, prop, true);
  }

  // Unpredictable AI valuation factor + occasional human-like misjudgment
  const misjudgeChance = aiPlayer.aiDifficulty === 'easy' ? 0.14 : aiPlayer.aiDifficulty === 'medium' ? 0.07 : 0.02;
  const moodThreshold =
    randomFn() < misjudgeChance
      ? 0.72 + randomFn() * 0.12 // Occasional generous / misjudged deal like a real human!
      : aiPlayer.aiDifficulty === 'hard'
        ? 1.05 + randomFn() * 0.14
        : aiPlayer.aiDifficulty === 'easy'
          ? 0.85 + randomFn() * 0.18
          : 0.94 + randomFn() * 0.16;

  // Cannot pay more money than AI owns; reject any offer containing built groups
  const cashShortfall = trade.requestedMoney > aiPlayer.money;
  const proposerCashShortfall = trade.offeredMoney > Math.max(0, proposer.money);
  const hasBuiltProperty = [...trade.offeredProperties, ...trade.requestedProperties].some((propId) => {
    const p = state.board.find((b) => b.id === propId);
    return Boolean(
      p &&
        (p.houses > 0 || (p.group && state.board.some((gp) => gp.group === p.group && gp.houses > 0)))
    );
  });

  if (hasBuiltProperty || proposerCashShortfall) {
    return {
      decision: 'reject',
      reason: `${aiPlayer.name} declined — groups with buildings or unavailable cash cannot be traded.`,
    };
  }

  if (!cashShortfall && gainScore >= loseScore * moodThreshold && (gainScore > 0 || loseScore === 0)) {
    return {
      decision: 'accept',
      reason: `${aiPlayer.name} accepted your trade deal!`,
    };
  }

  // Consider countering when deal has real substance (sometimes, ~62% chance when not completely absurd)
  const fairTarget = Math.max(25, Math.round((loseScore * 1.08 - gainScore) / 5) * 5);
  const canCounter =
    (trade.requestedProperties.length > 0 || trade.offeredProperties.length > 0) &&
    (gainScore >= loseScore * 0.42 || cashShortfall) &&
    randomFn() < 0.62;

  if (canCounter) {
    // Reversed perspective: AI becomes fromPlayerId, original proposer becomes toPlayerId
    let newOfferedCash = Math.min(aiPlayer.money, Math.max(0, trade.requestedMoney));
    const maxProposerCash = Math.max(0, proposer.money);
    let newRequestedCash = Math.min(maxProposerCash, Math.max(0, trade.offeredMoney));

    if (cashShortfall) {
      newOfferedCash = Math.max(0, Math.floor(aiPlayer.money * 0.75));
    }

    if (fairTarget > 0) {
      // Lower cash AI gives up, or ask for extra cash only within proposer's spendable cash
      const reduceGive = Math.min(newOfferedCash, Math.ceil(fairTarget * 0.6));
      newOfferedCash -= reduceGive;
      const remainingGap = Math.max(0, fairTarget - reduceGive);
      newRequestedCash = Math.min(maxProposerCash, newRequestedCash + remainingGap);
    }

    // Ensure counter is valid and meaningfully adjusts terms without violating spendable cash
    if (
      newOfferedCash <= aiPlayer.money &&
      newRequestedCash <= maxProposerCash &&
      (newRequestedCash > trade.offeredMoney || newOfferedCash < trade.requestedMoney)
    ) {
      return {
        decision: 'counter',
        reason: `${aiPlayer.name} countered your offer!`,
        counterOffer: {
          fromPlayerId: aiPlayer.id,
          toPlayerId: proposer.id,
          offeredMoney: newOfferedCash,
          requestedMoney: newRequestedCash,
          offeredProperties: [...trade.requestedProperties],
          requestedProperties: [...trade.offeredProperties],
          offeredGetOutOfJailFree: trade.requestedGetOutOfJailFree,
          requestedGetOutOfJailFree: trade.offeredGetOutOfJailFree,
        },
      };
    }
  }

  return {
    decision: 'reject',
    reason: cashShortfall
      ? `${aiPlayer.name} declined (not enough cash).`
      : `${aiPlayer.name} declined — looking for a better offer!`,
  };
}

/**
 * Occasionally let an AI proactively propose a fair trade to complete a color set.
 */
export function maybeProposeAITrade(
  state: GameState,
  aiPlayer: Player,
  randomFn: () => number = Math.random
): Omit<TradeOffer, 'id' | 'status' | 'createdAt' | 'expiresAt'> | null {
  // Don't propose multiple trades on the exact same turn
  const alreadyTradedThisTurn = state.moveLog.some(
    (m) => m.turn === state.turn && m.action === PlayerAction.PROPOSE_TRADE && m.playerId === aiPlayer.id
  );
  if (alreadyTradedThisTurn || randomFn() > 0.26) return null;

  // Cash-strapped AI may offer a non-monopoly property for cash ("share/sell")
  if (aiPlayer.money < 220) {
    const spare = state.board.find(
      (p) =>
        p.ownerId === aiPlayer.id &&
        p.houses === 0 &&
        (!p.group || !state.board.some((gp) => gp.group === p.group && gp.houses > 0)) &&
        !p.isMortgaged &&
        (!p.group || !hasMonopoly(state.board, aiPlayer.id, p.group))
    );
    const richOpponent = state.players.find(
      (op) => op.id !== aiPlayer.id && !op.isBankrupt && spare && op.money >= spare.price * 1.25
    );
    if (spare && richOpponent) {
      return {
        fromPlayerId: aiPlayer.id,
        toPlayerId: richOpponent.id,
        offeredMoney: 0,
        requestedMoney: Math.round((spare.price * 1.15) / 10) * 10,
        offeredProperties: [spare.id],
        requestedProperties: [],
        offeredGetOutOfJailFree: 0,
        requestedGetOutOfJailFree: 0,
      };
    }
  }

  if (aiPlayer.money < 260) return null;

  // Find a color group where AI owns at least one street and another single street is owned by a target
  const aiStreets = state.board.filter(
    (p) => p.ownerId === aiPlayer.id && p.type === PropertyType.STREET && p.group
  );

  for (const owned of aiStreets) {
    const groupProps = state.board.filter((p) => p.group === owned.group);
    const missing = groupProps.filter((p) => p.ownerId !== aiPlayer.id);
    if (missing.length === 1 && missing[0].ownerId) {
      const targetProp = missing[0];
      const targetOwner = state.players.find(
        (p) => p.id === targetProp.ownerId && !p.isBankrupt
      );
      if (!targetOwner || targetProp.houses > 0 || groupProps.some((gp) => gp.houses > 0)) continue;

      const bidPrice = Math.round((targetProp.price * (1.3 + randomFn() * 0.35)) / 10) * 10;
      if (aiPlayer.money >= bidPrice + 120) {
        return {
          fromPlayerId: aiPlayer.id,
          toPlayerId: targetOwner.id,
          offeredMoney: bidPrice,
          requestedMoney: 0,
          offeredProperties: [],
          requestedProperties: [targetProp.id],
          offeredGetOutOfJailFree: 0,
          requestedGetOutOfJailFree: 0,
        };
      }
    }
  }

  return null;
}

/**
 * Smart liquidation planner when an AI is short on cash or in debt:
 * 1. Computes total recoverable cash (unmortgaged mortgage values + 50% house refunds).
 * 2. If even full liquidation cannot cover debt (< targetMinCash), declares bankruptcy immediately.
 * 3. Otherwise sells houses evenly or mortgages unimproved properties safely (non-monopolies first).
 */
export function findBestLiquidationMove(
  state: GameState,
  aiPlayer: Player,
  targetMinCash = 0
): AIDecision {
  const owned = state.board.filter((p) => p.ownerId === aiPlayer.id);
  const activeDebtOwed =
    state.activeDebt?.debtorId === aiPlayer.id && state.activeDebt.status === 'active'
      ? state.activeDebt.remainingAmount
      : 0;
  const requiredCash = Math.max(targetMinCash, activeDebtOwed);

  let recoverable = 0;
  for (const prop of owned) {
    if (prop.houses > 0) {
      const perBuilding = state.rulesConfig.sellHousesAtHalfPrice
        ? Math.floor(prop.houseCost / 2)
        : prop.houseCost;
      recoverable += prop.houses * perBuilding;
    }
    if (!prop.isMortgaged) {
      recoverable += prop.mortgageValue;
    }
  }

  // If even liquidating every building and deed can't cover debt -> declare bankruptcy
  if (aiPlayer.money + recoverable < requiredCash) {
    return { type: 'declareBankruptcy' };
  }

  // 1. Prefer mortgaging unimproved, unmortgaged properties that are NOT part of a monopoly first
  const mortgageCandidates = owned.filter((prop) => {
    if (prop.isMortgaged || prop.houses > 0) return false;
    if (prop.type === PropertyType.STREET && prop.group) {
      return !state.board.some((gp) => gp.group === prop.group && gp.houses > 0);
    }
    return true;
  });

  const nonMonopolyMortgage = mortgageCandidates.find(
    (p) => !p.group || !hasMonopoly(state.board, aiPlayer.id, p.group)
  );
  if (nonMonopolyMortgage) {
    return { type: 'mortgageProperty', propertyId: nonMonopolyMortgage.id };
  }

  // 2. Sell a house evenly from the lowest-cost developed set
  const sellableHouses = owned
    .filter((prop) => {
      if (prop.houses <= 0 || !prop.group) return false;
      const groupProps = state.board.filter(
        (gp) => gp.group === prop.group && gp.type === PropertyType.STREET
      );
      const maxHouses = Math.max(...groupProps.map((gp) => gp.houses));
      return prop.houses === maxHouses;
    })
    .sort((a, b) => a.houseCost - b.houseCost);

  if (sellableHouses.length > 0) {
    return { type: 'sellHouse', propertyId: sellableHouses[0].id };
  }

  // 3. Mortgage any remaining unimproved monopoly deed (now that buildings are cleared)
  if (mortgageCandidates.length > 0) {
    return { type: 'mortgageProperty', propertyId: mortgageCandidates[0].id };
  }

  return { type: 'declareBankruptcy' };
}

/**
 * Compute the next main turn move for an AI player in local browser mode.
 */
export function decideAIMove(state: GameState, aiPlayer: Player): AIDecision | null {
  if (state.phase === GamePhase.GAME_OVER || aiPlayer.isBankrupt) {
    return null;
  }

  // Handle pending trade directed at this AI player
  if (state.phase === GamePhase.TRADING && state.activeTrade?.toPlayerId === aiPlayer.id) {
    const trade = state.activeTrade;
    const evaluation = evaluateAITradeOffer(state, aiPlayer, trade);
    if (evaluation.decision === 'accept') {
      return { type: 'acceptTrade', tradeId: trade.id, reason: evaluation.reason };
    }
    if (evaluation.decision === 'counter') {
      return {
        type: 'counterTrade',
        tradeId: trade.id,
        reason: evaluation.reason,
        tradeData: evaluation.counterOffer,
      };
    }
    return { type: 'rejectTrade', tradeId: trade.id, reason: evaluation.reason };
  }

  // Handle jail decision phase (try raising bail via mortgage/sell before declaring bankruptcy)
  if (state.phase === GamePhase.JAIL_DECISION && state.pendingJailDecisionPlayerId === aiPlayer.id) {
    if (aiPlayer.getOutOfJailFreeCards > 0) {
      return { type: 'useGOOJF' };
    }
    if (aiPlayer.money >= state.rulesConfig.bailAmount) {
      return { type: 'payJailBail' };
    }
    return findBestLiquidationMove(state, aiPlayer, state.rulesConfig.bailAmount);
  }

  const spendable = getAISpendableCash(state, aiPlayer);

  // Handle auction / initial buy decision when landing on unowned property
  if (state.phase === GamePhase.AUCTION && state.activeAuction) {
    const property = state.board.find((p) => p.id === state.activeAuction!.propertyId);
    if (property && property.ownerId === null && state.activeAuction.currentBid === 0) {
      const reserveCash = aiPlayer.aiDifficulty === 'hard' ? 140 : 90;
      // Unpredictably either buy outright (~72% if affordable) OR kick it into an open auction fight!
      const wantsOutright =
        spendable - property.price >= reserveCash && Math.random() > 0.25;
      if (wantsOutright) {
        return { type: 'buyProperty', propertyId: property.id };
      }
      if (state.rulesConfig.auctionOnDecline) {
        const canAffordFull = spendable >= property.price;
        if (!canAffordFull) {
          // If low on cash, mostly skip/leave the property instead of always triggering an auction
          const minBargainCash = Math.max(40, Math.floor(property.price * 0.25));
          const skipChance = spendable < minBargainCash ? 0.8 : 0.55;
          if (Math.random() < skipChance) {
            return { type: 'passAuction' };
          }
        }
        return { type: 'startAuction', propertyId: property.id };
      }
    }
    return { type: 'passAuction' };
  }

  // Handle active debt obligation first in any phase where liquidation is legal
  const activeDebt =
    state.activeDebt?.debtorId === aiPlayer.id &&
    state.activeDebt.status === 'active' &&
    state.activeDebt.remainingAmount > 0
      ? state.activeDebt
      : undefined;

  if (
    activeDebt &&
    (state.phase === GamePhase.PLAYING || state.phase === GamePhase.TURN_END)
  ) {
    return findBestLiquidationMove(state, aiPlayer, activeDebt.remainingAmount);
  }

  // Handle normal playing phase
  if (state.phase === GamePhase.PLAYING) {
    if (aiPlayer.inJail) {
      if (aiPlayer.getOutOfJailFreeCards > 0) {
        return { type: 'useGOOJF' };
      }
      if (aiPlayer.money >= state.rulesConfig.bailAmount + 200) {
        return { type: 'payJailBail' };
      }
      if (!state.diceRoll) {
        return { type: 'rollDice' };
      }
      return { type: 'endTurn' };
    }

    if (!state.diceRoll) {
      return { type: 'rollDice' };
    }

    // 1. Emergency liquidity management: mortgage, sell houses evenly, or declare bankruptcy
    if (aiPlayer.money < 60) {
      const liq = findBestLiquidationMove(state, aiPlayer, 0);
      if (liq.type !== 'declareBankruptcy') {
        return liq;
      }
    }

    // 2. Unmortgage mortgaged deeds when flush with cash
    if (spendable > 520) {
      const mortgaged = state.board.find(
        (prop) =>
          prop.ownerId === aiPlayer.id &&
          prop.isMortgaged &&
          spendable >= Math.ceil(prop.mortgageValue * (1 + state.rulesConfig.mortgageInterestRate)) + 180
      );
      if (mortgaged) {
        return { type: 'unmortgageProperty', propertyId: mortgaged.id };
      }
    }

    // 3. Optionally build a house if AI holds an unmortgaged monopoly and respects even building
    const buildable = state.board.find((prop) => {
      if (
        prop.ownerId !== aiPlayer.id ||
        prop.type !== PropertyType.STREET ||
        prop.isMortgaged ||
        prop.houses >= 5 ||
        !prop.group ||
        !hasMonopoly(state.board, aiPlayer.id, prop.group) ||
        spendable < prop.houseCost + 250
      ) {
        return false;
      }
      const groupProps = state.board.filter(
        (gp) => gp.group === prop.group && gp.type === PropertyType.STREET
      );
      if (groupProps.some((gp) => gp.isMortgaged)) return false;
      const minHouses = Math.min(...groupProps.map((gp) => gp.houses));
      return prop.houses === minHouses;
    });

    if (buildable && (aiPlayer.aiDifficulty !== 'easy' || Math.random() > 0.15)) {
      return { type: 'buildHouse', propertyId: buildable.id };
    }

    // 4. Occasionally initiate an autonomous AI trade before ending turn
    if (state.rulesConfig.allowTrading) {
      const aiTrade = maybeProposeAITrade(state, aiPlayer);
      if (aiTrade) {
        return { type: 'proposeTrade', tradeData: aiTrade };
      }
    }

    return { type: 'endTurn' };
  }

  if (state.phase === GamePhase.TURN_END) {
    if (activeDebt) {
      return findBestLiquidationMove(state, aiPlayer, activeDebt.remainingAmount);
    }
    return { type: 'endTurn' };
  }

  return null;
}

export interface AIChatReply {
  playerId: string;
  playerName: string;
  color: string;
  text: string;
  delayMs: number;
}

const recentUsedChatLines: string[] = [];

function pickFreshLine(candidates: string[]): string {
  const fresh = candidates.filter((line) => !recentUsedChatLines.includes(line));
  const pool = fresh.length > 0 ? fresh : candidates;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  recentUsedChatLines.push(chosen);
  if (recentUsedChatLines.length > 25) {
    recentUsedChatLines.shift();
  }
  return chosen;
}

const AI_PERSONALITY_LINES = {
  sarcastic: {
    tease: [
      (s: string) => `Bold talk from ${s} when you're one bad roll from bankruptcy 😏`,
      (s: string) => `Oh look, ${s} thinks they're winning. Cute.`,
      () => `Keep talking, my lawyers are already drafting your rent bill.`,
      () => `Sure, call me a bot — wait until you land on my hotels.`,
      (s: string) => `${s}, your confidence is way higher than your cash balance.`,
    ],
    trade: [
      () => `Make it worth my while and maybe I won't bankrupt you this turn.`,
      () => `Only trading if you throw in your best deed plus emotional support.`,
      () => `Send a real offer, not pocket lint and good vibes.`,
    ],
    joke: [
      () => `Why don't GreedStreet players ever tell secrets on Boardwalk? Too many houses listening.`,
      () => `My financial advisor told me to diversify, so I bought two railroads and a Go To Jail card.`,
      () => `What's the difference between me and Luxury Tax? At least Luxury Tax only hurts once.`,
    ],
    general: [
      (s: string) => `Fascinating strategy, ${s}. Let's see how the dice feel about it.`,
      () => `I'd wish you luck, but I kind of want your cash.`,
      () => `Just smiling politely while calculating your net worth.`,
      () => `Every roll is a plot twist waiting to happen.`,
    ],
  },
  funny: {
    tease: [
      (s: string) => `Hey ${s}, I'm not broke — I'm just pre-rich 😂`,
      () => `Excuse me! My dice just have commitment issues.`,
      () => `Laugh now, cry when you owe me $1,200 in fake money!`,
      () => `I went to Jail on purpose... free rent and snacks!`,
      (s: string) => `${s} talking trash while standing two tiles from my hotel 👀`,
    ],
    trade: [
      () => `I'll trade you 1 high-five and $5 for your whole color set 🤝`,
      () => `Send the trade! Promise I'll read it with both eyes open.`,
      () => `Let's make a deal so wild even Free Parking gets confused.`,
    ],
    joke: [
      () => `Why did the landlord get kicked out of Jail? Couldn't stop charging the warden rent! 😂`,
      () => `I tried to pay my rent with exposure. Apparently the bank only accepts $200 bills.`,
      () => `Rolling doubles three times is just the game's way of saying "go to timeout."`,
    ],
    general: [
      (s: string) => `${s}, did you bribe the dice or are they always this chaotic?`,
      () => `My accountant (a magic 8-ball) says buy everything!`,
      () => `Wait, we're not playing with real rent, right?? 😅`,
      () => `Someone tell Free Parking to start paying dividends.`,
    ],
  },
  cocky: {
    tease: [
      (s: string) => `${s}, check the leaderboard before you come at the mogul 😎`,
      () => `I'm literally building an empire while you're typing.`,
      () => `Talk is cheap — my rent isn't.`,
      (s: string) => `Careful ${s}, blinking costs $50 on my side of the board.`,
    ],
    trade: [
      () => `Bring cash. Lots of cash. Then we talk.`,
      () => `I don't do charity trades, only power moves.`,
      () => `If it doesn't complete a color set, I'm hitting decline.`,
    ],
    joke: [
      () => `How do I sleep at night with three hotels? On a giant pile of title deeds. 😎`,
      () => `They say money can't buy happiness, clearly they never owned the dark blues.`,
      () => `My favorite exercise? Running straight past Income Tax.`,
    ],
    general: [
      () => `Hotels incoming. Hope everyone saved their $200 GO salary!`,
      () => `Another turn, another property closer to owning the whole board.`,
      () => `Built different. Rolling different.`,
    ],
  },
  chill: {
    tease: [
      (s: string) => `Haha fair shot ${s}, may the best mogul survive!`,
      () => `No stress, one lucky double changes everything 🎲`,
      () => `I'm just vibing on Free Parking watching the chaos.`,
      (s: string) => `All good ${s}, I'm playing the long game.`,
    ],
    trade: [
      () => `Always down for a fair swap — send an offer!`,
      () => `Let's make a win-win deal.`,
      () => `Open to trades if it helps both of us build.`,
    ],
    joke: [
      () => `Why did the railroad go to therapy? Too much pressure from all four corners! 🚂`,
      () => `Just Visiting Jail is basically free window shopping.`,
      () => `My retirement plan is landing on Community Chest's "Bank error in your favor."`,
    ],
    general: [
      (s: string) => `Good energy at the table, ${s}!`,
      () => `May your dice dodge every hotel on the board.`,
      () => `Grab a snack, this match is heating up.`,
    ],
  },
} as const;

/**
 * Generates dynamic, non-repetitive, context-aware AI replies to a human player's chat message.
 */
export function generateAIChatReplies(
  message: string,
  players: Player[],
  senderName: string,
  recentChat: Array<{ playerName: string; text: string }> = [],
  lastMoveSummary?: string
): AIChatReply[] {
  const activeAIs = players.filter((p) => p.isAI && !p.isBankrupt);
  if (activeAIs.length === 0) return [];

  const lower = message.toLowerCase().trim();
  const humanPlayer = players.find((p) => p.name.toLowerCase() === senderName.toLowerCase());
  const richest = [...players]
    .filter((p) => !p.isBankrupt)
    .sort((a, b) => b.money - a.money)[0];

  const isJailTopic = /\b(jail|prison|bars|bail|locked|cops|arrest)\b/.test(lower);
  const isRentTopic = /\b(rent|pay|expensive|owe|landed|hotel|house|houses|bankrupt)\b/.test(lower);
  const isDiceTopic = /\b(dice|roll|doubles|lucky|luck|rigged|unlucky|cheat)\b/.test(lower);
  const isTaxTopic = /\b(tax|taxes|irs|chest|chance|parking|jackpot)\b/.test(lower);
  const isWinTopic = /\b(win|winning|winner|gg|easy|ez|lose|losing|loser|crown)\b/.test(lower);
  const isTease = /\b(noob|bot|bots|broke|poor|weak|scared|cry|haha|lol|lmao|trash|bad|slow|shut|clown)\b/.test(
    lower
  );
  const isTrade = /\b(trade|deal|swap|sell|buy|offer|give|cash|money|bargain)\b/.test(lower);
  const isGreeting = /\b(hi|hello|hey|yo|sup|hola|namaste|gm|evening)\b/.test(lower);
  const isJokeRequest = /\b(joke|jokes|funny|laugh|bored|entertain|roast|comedy|humor)\b/.test(lower);
  const isQuestionOrFollowUp =
    /\?$/.test(lower) ||
    /\b(why|how|really|true|agree|same|no|yes|yeah|nah|what|sure|bet|prove|wait|stop|ok|okay|nice|rip|ouch|fr|facts|mean|said)\b/.test(
      lower
    );

  const personalities: Array<keyof typeof AI_PERSONALITY_LINES> = [
    'sarcastic',
    'funny',
    'cocky',
    'chill',
  ];

  // Find the most recent AI speaker in chat history for natural back-and-forth continuity
  const lastAIMsg = [...recentChat]
    .reverse()
    .find((m) => activeAIs.some((ai) => ai.name.toLowerCase() === m.playerName.toLowerCase()));
  const lastAISpeaker = lastAIMsg
    ? activeAIs.find((ai) => ai.name.toLowerCase() === lastAIMsg.playerName.toLowerCase())
    : undefined;

  const mentioned = activeAIs.filter((ai) => lower.includes(ai.name.toLowerCase()));
  const pool =
    mentioned.length > 0
      ? [...mentioned, ...activeAIs.filter((a) => !mentioned.includes(a))]
      : lastAISpeaker && isQuestionOrFollowUp
        ? [lastAISpeaker, ...activeAIs.filter((a) => a.id !== lastAISpeaker.id)]
        : [...activeAIs].sort(() => Math.random() - 0.5);

  const replyCount = isTease || isGreeting ? Math.min(2, pool.length) : 1;
  const chosen = pool.slice(0, replyCount);

  return chosen.map((ai, idx) => {
    const pIdx = players.findIndex((p) => p.id === ai.id);
    const persona = personalities[(pIdx >= 0 ? pIdx : idx) % personalities.length];
    const bank = AI_PERSONALITY_LINES[persona];
    let text: string;

    if (isJailTopic) {
      const jailLines = [
        ai.inJail
          ? `Hey ${senderName}, Rent is $0 in prison and snacks are complimentary 😏`
          : `${senderName}, careful — three doubles puts you right behind those iron bars too!`,
        `Look ${senderName}, if bail is only $50 in late game, Jail is basically a spa vacation 😂`,
        `Stay out of my hotels and you won't need Jail to hide from rent, ${senderName}!`,
      ];
      text = pickFreshLine(jailLines);
    } else if (isRentTopic) {
      const rentLines = [
        `${senderName}, don't blame me — blame the title deed rent chart 💀💸`,
        humanPlayer && humanPlayer.money < 300
          ? `With $${humanPlayer.money} left, ${senderName}, one wrong stop is going to hurt 😬`
          : `If you hate paying rent, ${senderName}, stop rolling numbers that land on my properties!`,
        `Wait until I finish upgrading to hotels — my lawyers charge interest too 😏`,
      ];
      text = pickFreshLine(rentLines);
    } else if (isDiceTopic) {
      const diceLines = [
        `The dice aren't rigged ${senderName}, they just appreciate real mogul energy 🎲`,
        `Wait, did ${senderName} seriously just blame math cubes for bad real estate picks? 😂`,
        `Careful wishing for doubles, ${senderName} — roll three in a row and enjoy prison!`,
      ];
      text = pickFreshLine(diceLines);
    } else if (isTaxTopic) {
      const taxLines = [
        `Nobody loves taxes, ${senderName}, except whoever hits that Free Parking pot 💰`,
        `IRS never misses a turn on GreedStreet, ${senderName}. At least it's fake cash!`,
        `Hope the next Community Chest says "Bank error in YOUR favor" and not school fees 😅`,
      ];
      text = pickFreshLine(taxLines);
    } else if (isWinTopic) {
      const winLines = [
        richest
          ? `Slow down ${senderName} — ${richest.name} is still stacking $${richest.money} on top of the board 👀`
          : `Bold victory lap ${senderName}, we aren't even done building yet!`,
        `Talk to me about winning when your deeds survive three hotel turns, ${senderName} 😎`,
        `It's never over on GreedStreet until someone hits the Declare Bankruptcy button!`,
      ];
      text = pickFreshLine(winLines);
    } else if (
      idx === 0 &&
      lastAISpeaker &&
      ai.id === lastAISpeaker.id &&
      isQuestionOrFollowUp &&
      !isJokeRequest &&
      !isGreeting
    ) {
      const topicHint = lastAIMsg?.text.slice(0, 32).replace(/[^\w\s$]/g, '').trim();
      const contextualReplies = [
        `You heard me, ${senderName} — stand on business and check back after my next roll 🎲`,
        `Dead serious, ${senderName}! ${lastMoveSummary ? `After "${lastMoveSummary.split('•')[0].trim()}", ` : ''}I'm not blinking first.`,
        `Fair question ${senderName}, wait until you see my next build move 👀`,
        topicHint
          ? `I stand by "${topicHint}..." ${senderName} — keep watching my side of the board 😏`
          : `Haha don't test me ${senderName}, my wallet says $${ai.money} and climbing!`,
      ];
      text = pickFreshLine(contextualReplies);
    } else if (isJokeRequest) {
      text = pickFreshLine(bank.joke.map((fn) => fn()));
    } else if (isGreeting && idx === 0) {
      const greetingOpts =
        persona === 'sarcastic'
          ? [
              `Hey ${senderName} — ready to donate your $${humanPlayer?.money ?? 1500} to my bank account? 😏`,
              `Welcome ${senderName}! Please step lightly around my deeds.`,
            ]
          : persona === 'funny'
            ? [
                `Yo ${senderName}! Welcome to the chaos table — bail's on you 🎲😂`,
                `Hey ${senderName}! Hope you brought snacks and emergency mortgage papers.`,
              ]
            : [
                `Hey ${senderName}! May the dice dodge my rent tiles.`,
                `Welcome to GreedStreet, ${senderName}! Let's trade smart.`,
              ];
      text = pickFreshLine(greetingOpts);
    } else if (isTease) {
      text = pickFreshLine(bank.tease.map((fn) => fn(senderName)));
    } else if (isTrade) {
      text = pickFreshLine(bank.trade.map((fn) => fn()));
    } else {
      const candidates =
        Math.random() < 0.3
          ? bank.joke.map((fn) => fn())
          : bank.general.map((fn) => fn(senderName));
      text = pickFreshLine(candidates);
    }

    if (ai.inJail && !isJailTopic && isTease && idx === 0) {
      text = `Hey ${senderName}, I'm dodging rent safely inside Jail right now — tactical genius 😎`;
    } else if (ai.money > 1800 && Math.random() < 0.25 && !text.includes(`$${ai.money}`)) {
      text += ` (Sitting comfortable on $${ai.money}!)`;
    }

    return {
      playerId: ai.id,
      playerName: ai.name,
      color: ai.color,
      text,
      delayMs: 800 + idx * 1050 + Math.floor(Math.random() * 450),
    };
  });
}
