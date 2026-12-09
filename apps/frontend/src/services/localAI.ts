import {
  GamePhase,
  PlayerAction,
  PropertyType,
  hasMonopoly,
  type GameState,
  type Player,
  type UUID,
} from '@monopoly/shared';

export interface AIDecision {
  type:
    | 'rollDice'
    | 'buyProperty'
    | 'passAuction'
    | 'buildHouse'
    | 'payJailBail'
    | 'useGOOJF'
    | 'acceptTrade'
    | 'rejectTrade'
    | 'endTurn'
    | 'declareBankruptcy';
  propertyId?: UUID;
  tradeId?: UUID;
}

/**
 * Compute the next move for an AI player in local browser mode.
 */
export function decideAIMove(state: GameState, aiPlayer: Player): AIDecision | null {
  if (state.phase === GamePhase.GAME_OVER || aiPlayer.isBankrupt) {
    return null;
  }

  // Handle pending trade directed at this AI player
  if (state.phase === GamePhase.TRADING && state.activeTrade?.toPlayerId === aiPlayer.id) {
    const trade = state.activeTrade;
    const offeredValue = trade.offeredMoney + trade.offeredProperties.length * 150;
    const requestedValue = trade.requestedMoney + trade.requestedProperties.length * 150;
    if (offeredValue >= requestedValue * 0.9) {
      return { type: 'acceptTrade', tradeId: trade.id };
    }
    return { type: 'rejectTrade', tradeId: trade.id };
  }

  // Handle jail decision phase
  if (state.phase === GamePhase.JAIL_DECISION && state.pendingJailDecisionPlayerId === aiPlayer.id) {
    if (aiPlayer.getOutOfJailFreeCards > 0) {
      return { type: 'useGOOJF' };
    }
    if (aiPlayer.money >= state.rulesConfig.bailAmount) {
      return { type: 'payJailBail' };
    }
    return { type: 'declareBankruptcy' };
  }

  // Handle auction / buy-property decision
  if (state.phase === GamePhase.AUCTION && state.activeAuction) {
    const property = state.board.find((p) => p.id === state.activeAuction!.propertyId);
    if (property && property.ownerId === null) {
      const reserveCash = aiPlayer.aiDifficulty === 'hard' ? 200 : 100;
      if (aiPlayer.money - property.price >= reserveCash) {
        return { type: 'buyProperty', propertyId: property.id };
      }
    }
    return { type: 'passAuction' };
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

    // Optionally build a house if AI holds a monopoly and has spare cash
    const buildable = state.board.find(
      (prop) =>
        prop.ownerId === aiPlayer.id &&
        prop.type === PropertyType.STREET &&
        !prop.isMortgaged &&
        prop.houses < 5 &&
        prop.group &&
        hasMonopoly(state.board, aiPlayer.id, prop.group) &&
        aiPlayer.money >= prop.houseCost + 250
    );

    if (buildable) {
      return { type: 'buildHouse', propertyId: buildable.id };
    }

    return { type: 'endTurn' };
  }

  if (state.phase === GamePhase.TURN_END) {
    return { type: 'endTurn' };
  }

  return null;
}

export function getMoveDescription(action: PlayerAction): string {
  return action.replace(/([A-Z])/g, ' $1').toLowerCase();
}
