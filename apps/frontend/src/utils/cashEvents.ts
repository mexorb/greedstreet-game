import { formatMoney, type FinancialTransaction, type Player, type Property } from '@greedstreet/shared';

export interface FloatingCashEvent {
  id: string;
  text: string;
  tone: 'gain' | 'loss';
}

export interface ContextualCashResult {
  events: FloatingCashEvent[];
  playGainChime: boolean;
}

function summarizeCardText(description: string): string {
  return description.replace(/\s+/g, ' ').trim();
}

export function buildContextualCashEvents(params: {
  newTransactions: FinancialTransaction[];
  players: Player[];
  board: Property[];
  moneyDiffs: Array<{ player: Player; diff: number }>;
  localOwnerId?: string;
  recentLogs?: string[];
}): ContextualCashResult {
  const { newTransactions, players, board, moneyDiffs, localOwnerId, recentLogs = [] } = params;
  const playersById = new Map(players.map((p) => [p.id, p]));
  const boardById = new Map(board.map((p) => [p.id, p]));
  const events: FloatingCashEvent[] = [];
  let playGainChime = false;

  for (const tx of newTransactions) {
    if (tx.actualAmount <= 0 && tx.debtCreated <= 0) continue;
    const amt = formatMoney(tx.actualAmount);
    const owedAmt = formatMoney(tx.debtCreated);
    const debtNote = tx.debtCreated > 0 ? ` (${owedAmt} owed)` : '';
    const payer = tx.from !== 'BANK' && tx.from !== 'FREE_PARKING' ? playersById.get(tx.from) : undefined;
    const receiver = tx.to !== 'BANK' && tx.to !== 'FREE_PARKING' ? playersById.get(tx.to) : undefined;
    const partyFrom = payer?.name ?? (tx.from === 'FREE_PARKING' ? 'Free Parking' : 'Bank');
    const partyTo = receiver?.name ?? (tx.to === 'FREE_PARKING' ? 'Free Parking' : 'Bank');
    const propName = tx.propertyId ? boardById.get(tx.propertyId)?.name : undefined;

    if (receiver && receiver.id === localOwnerId && tx.actualAmount > 0) {
      playGainChime = true;
    }

    let text = '';
    let tone: 'gain' | 'loss' = 'gain';

    if (tx.actualAmount <= 0 && tx.debtCreated > 0) {
      tone = receiver && receiver.id === localOwnerId ? 'gain' : 'loss';
      switch (tx.reason) {
        case 'rent':
          text = `${payer?.name ?? partyFrom} owes ${owedAmt} rent to ${partyTo}${propName ? ` (${propName})` : ''}`;
          break;
        case 'income_tax':
          text = `${payer?.name ?? partyFrom} owes ${owedAmt} Income Tax to ${partyTo}`;
          break;
        case 'luxury_tax':
          text = `${payer?.name ?? partyFrom} owes ${owedAmt} Luxury Tax to ${partyTo}`;
          break;
        case 'card_repairs':
          text = `${payer?.name ?? partyFrom} owes ${owedAmt} to ${partyTo} for property repairs`;
          break;
        case 'mortgage_transfer_fee':
          text = `${payer?.name ?? partyFrom} owes ${owedAmt} mortgage fee to ${partyTo}${propName ? ` (${propName})` : ''}`;
          break;
        case 'card_reward':
        case 'card_penalty':
          text = `${payer?.name ?? partyFrom} owes ${owedAmt} to ${partyTo} (${summarizeCardText(tx.description)})`;
          break;
        default:
          text = `${payer?.name ?? partyFrom} owes ${owedAmt} to ${partyTo}`;
          break;
      }
      events.push({ id: `tx-${tx.id}`, text, tone });
      continue;
    }

    switch (tx.reason) {
      case 'property_purchase':
        text = `${payer?.name ?? 'Player'} purchased ${propName ?? 'property'} for ${amt}`;
        tone = 'loss';
        break;
      case 'auction_win':
        text = `${payer?.name ?? 'Player'} won auction for ${propName ?? 'property'} for ${amt}`;
        tone = 'loss';
        break;
      case 'rent':
        if (payer && receiver) {
          text = `${payer.name} paid ${amt} rent to ${receiver.name}${propName ? ` (${propName})` : ''}${debtNote}`;
          tone = payer.id === localOwnerId ? 'loss' : 'gain';
        } else if (receiver) {
          text = `${receiver.name} collected ${amt} rent${propName ? ` (${propName})` : ''}${debtNote}`;
          tone = 'gain';
        } else {
          text = `${payer?.name ?? 'Player'} paid ${amt} rent to ${partyTo}${propName ? ` (${propName})` : ''}${debtNote}`;
          tone = 'loss';
        }
        break;
      case 'build_house':
        text = `${payer?.name ?? 'Player'} built a house on ${propName ?? 'property'} for ${amt}`;
        tone = 'loss';
        break;
      case 'build_hotel':
        text = `${payer?.name ?? 'Player'} built a hotel on ${propName ?? 'property'} for ${amt}`;
        tone = 'loss';
        break;
      case 'sell_building':
        text = `${receiver?.name ?? 'Player'} sold a building on ${propName ?? 'property'} for ${amt}`;
        tone = 'gain';
        break;
      case 'mortgage':
        text = `${receiver?.name ?? 'Player'} mortgaged ${propName ?? 'property'} for ${amt}`;
        tone = 'gain';
        break;
      case 'unmortgage':
        text = `${payer?.name ?? 'Player'} unmortgaged ${propName ?? 'property'} for ${amt}`;
        tone = 'loss';
        break;
      case 'mortgage_transfer_fee':
        text = `${payer?.name ?? 'Player'} paid ${amt} mortgage fee to ${partyTo}${propName ? ` on ${propName}` : ''}${debtNote}`;
        tone = 'loss';
        break;
      case 'income_tax':
        text = `${payer?.name ?? 'Player'} paid ${amt} Income Tax to ${partyTo}${debtNote}`;
        tone = 'loss';
        break;
      case 'luxury_tax':
        text = `${payer?.name ?? 'Player'} paid ${amt} Luxury Tax to ${partyTo}${debtNote}`;
        tone = 'loss';
        break;
      case 'jail_bail':
        text = `${payer?.name ?? 'Player'} paid ${amt} Jail bail to ${partyTo}`;
        tone = 'loss';
        break;
      case 'go_salary':
        text = `${receiver?.name ?? 'Player'} passed GO and collected ${amt}`;
        tone = 'gain';
        break;
      case 'free_parking_jackpot':
        text = `${receiver?.name ?? 'Player'} won ${amt} Free Parking jackpot`;
        tone = 'gain';
        break;
      case 'card_reward':
        if (payer && receiver) {
          text = `${payer.name} paid ${amt} to ${receiver.name} (${summarizeCardText(tx.description)})${debtNote}`;
          tone = payer.id === localOwnerId && receiver.id !== localOwnerId ? 'loss' : 'gain';
        } else if (receiver) {
          text = `${receiver.name} got ${amt} from ${partyFrom} (${summarizeCardText(tx.description)})`;
          tone = 'gain';
        } else {
          text = `${partyFrom} paid ${amt} to ${partyTo} (${summarizeCardText(tx.description)})${debtNote}`;
          tone = 'loss';
        }
        break;
      case 'card_penalty':
        if (payer && receiver) {
          text = `${payer.name} paid ${amt} to ${receiver.name} (${summarizeCardText(tx.description)})${debtNote}`;
          tone = receiver.id === localOwnerId && payer.id !== localOwnerId ? 'gain' : 'loss';
        } else {
          text = `${payer?.name ?? partyFrom} paid ${amt} to ${partyTo} (${summarizeCardText(tx.description)})${debtNote}`;
          tone = 'loss';
        }
        break;
      case 'card_repairs':
        text = `${payer?.name ?? 'Player'} paid ${amt} to ${partyTo} for property repairs${debtNote}`;
        tone = 'loss';
        break;
      case 'trade':
        if (payer && receiver) {
          text = `${payer.name} paid ${amt} to ${receiver.name} in trade`;
          tone = receiver.id === localOwnerId ? 'gain' : 'loss';
        } else if (receiver) {
          text = `${receiver.name} received ${amt} in trade`;
          tone = 'gain';
        } else if (payer) {
          text = `${payer.name} paid ${amt} in trade`;
          tone = 'loss';
        }
        break;
      case 'debt_settlement':
        if (payer && receiver) {
          text = `${payer.name} paid ${amt} debt to ${receiver.name}`;
          tone = receiver.id === localOwnerId ? 'gain' : 'loss';
        } else if (receiver && receiver.id === localOwnerId) {
          text = `${receiver.name} collected ${amt} debt from ${partyFrom}`;
          tone = 'gain';
        } else {
          text = `${payer?.name ?? 'Player'} paid ${amt} debt to ${partyTo}`;
          tone = 'loss';
        }
        break;
      case 'bankruptcy_transfer':
        if (payer && receiver) {
          text = `${payer.name} forfeited ${amt} to ${receiver.name} (bankruptcy)`;
          tone = receiver.id === localOwnerId ? 'gain' : 'loss';
        } else if (receiver) {
          text = `${partyFrom} paid ${amt} liquidated assets to ${receiver.name} (bankruptcy)`;
          tone = 'gain';
        } else {
          text = `${payer?.name ?? 'Player'} forfeited ${amt} to ${partyTo} (bankruptcy)`;
          tone = 'loss';
        }
        break;
    }

    if (text) {
      events.push({ id: `tx-${tx.id}`, text, tone });
    }
  }

  if (events.length === 0 && moneyDiffs.length > 0) {
    const viewerLost = moneyDiffs.some((c) => c.player.id === localOwnerId && c.diff < 0);
    for (const { player, diff } of moneyDiffs) {
      if (viewerLost && player.isAI && diff > 0) continue;
      const tone: 'gain' | 'loss' = diff > 0 ? 'gain' : 'loss';
      const matchingLog = [...recentLogs]
        .reverse()
        .find((entry) => entry.toLowerCase().includes(player.name.toLowerCase()));
      const amountLabel = formatMoney(Math.abs(diff));
      const fallbackText = matchingLog
        ? `${matchingLog} (${diff > 0 ? `+${amountLabel}` : `-${amountLabel}`})`
        : diff > 0
          ? `${player.name} received ${amountLabel}`
          : `${player.name} paid ${amountLabel}`;
      events.push({
        id: `${player.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: fallbackText,
        tone,
      });
      if (diff > 0 && player.id === localOwnerId) {
        playGainChime = true;
      }
    }
  }

  return { events, playGainChime };
}
