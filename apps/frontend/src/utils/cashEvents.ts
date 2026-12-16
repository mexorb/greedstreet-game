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
  const cleaned = description.replace(/^(Chance|Community Chest):\s*/i, '').trim();
  if (cleaned.length <= 28) return cleaned;
  return `${cleaned.slice(0, 25).trimEnd()}…`;
}

export function buildContextualCashEvents(params: {
  newTransactions: FinancialTransaction[];
  players: Player[];
  board: Property[];
  moneyDiffs: Array<{ player: Player; diff: number }>;
  localOwnerId?: string;
}): ContextualCashResult {
  const { newTransactions, players, board, moneyDiffs, localOwnerId } = params;
  const playersById = new Map(players.map((p) => [p.id, p]));
  const boardById = new Map(board.map((p) => [p.id, p]));
  const events: FloatingCashEvent[] = [];
  let playGainChime = false;

  for (const tx of newTransactions) {
    if (tx.actualAmount <= 0) continue;
    const amt = formatMoney(tx.actualAmount);
    const payer = tx.from !== 'BANK' && tx.from !== 'FREE_PARKING' ? playersById.get(tx.from) : undefined;
    const receiver = tx.to !== 'BANK' && tx.to !== 'FREE_PARKING' ? playersById.get(tx.to) : undefined;
    const propName = tx.propertyId ? boardById.get(tx.propertyId)?.name : undefined;

    if (receiver && receiver.id === localOwnerId) {
      playGainChime = true;
    }

    let text = '';
    let tone: 'gain' | 'loss' = 'gain';

    switch (tx.reason) {
      case 'property_purchase':
        text = `${payer?.name ?? 'Player'} purchased ${propName ?? 'property'} (-${amt})`;
        tone = 'loss';
        break;
      case 'auction_win':
        text = `${payer?.name ?? 'Player'} won auction for ${propName ?? 'property'} (-${amt})`;
        tone = 'loss';
        break;
      case 'rent':
        if (payer && payer.id === localOwnerId && receiver?.id !== localOwnerId) {
          text = `${payer.name} paid ${amt} rent${propName ? ` on ${propName}` : ''}`;
          tone = 'loss';
        } else if (receiver) {
          text = `${receiver.name} collected ${amt} rent${propName ? ` on ${propName}` : ''}`;
          tone = 'gain';
        } else {
          text = `${payer?.name ?? 'Player'} paid ${amt} rent${propName ? ` on ${propName}` : ''}`;
          tone = 'loss';
        }
        break;
      case 'build_house':
        text = `${payer?.name ?? 'Player'} built house on ${propName ?? 'property'} (-${amt})`;
        tone = 'loss';
        break;
      case 'build_hotel':
        text = `${payer?.name ?? 'Player'} built hotel on ${propName ?? 'property'} (-${amt})`;
        tone = 'loss';
        break;
      case 'sell_building':
        text = `${receiver?.name ?? 'Player'} sold building on ${propName ?? 'property'} (+${amt})`;
        tone = 'gain';
        break;
      case 'mortgage':
        text = `${receiver?.name ?? 'Player'} mortgaged ${propName ?? 'property'} (+${amt})`;
        tone = 'gain';
        break;
      case 'unmortgage':
        text = `${payer?.name ?? 'Player'} unmortgaged ${propName ?? 'property'} (-${amt})`;
        tone = 'loss';
        break;
      case 'mortgage_transfer_fee':
        text = `${payer?.name ?? 'Player'} paid mortgage fee${propName ? ` on ${propName}` : ''} (-${amt})`;
        tone = 'loss';
        break;
      case 'income_tax':
        text = `${payer?.name ?? 'Player'} paid Income Tax (-${amt})`;
        tone = 'loss';
        break;
      case 'luxury_tax':
        text = `${payer?.name ?? 'Player'} paid Luxury Tax (-${amt})`;
        tone = 'loss';
        break;
      case 'jail_bail':
        text = `${payer?.name ?? 'Player'} paid Jail bail (-${amt})`;
        tone = 'loss';
        break;
      case 'go_salary':
        text = `${receiver?.name ?? 'Player'} passed GO (+${amt})`;
        tone = 'gain';
        break;
      case 'free_parking_jackpot':
        text = `${receiver?.name ?? 'Player'} won Free Parking (+${amt})`;
        tone = 'gain';
        break;
      case 'card_reward':
        if (payer && payer.id === localOwnerId && receiver?.id !== localOwnerId) {
          text = `${payer.name} paid ${amt} (${summarizeCardText(tx.description)})`;
          tone = 'loss';
        } else {
          text = `${receiver?.name ?? 'Player'} got ${amt} (${summarizeCardText(tx.description)})`;
          tone = 'gain';
        }
        break;
      case 'card_penalty':
        if (receiver && receiver.id === localOwnerId && payer?.id !== localOwnerId) {
          text = `${receiver.name} collected ${amt} (${summarizeCardText(tx.description)})`;
          tone = 'gain';
        } else {
          text = `${payer?.name ?? 'Player'} paid ${amt} (${summarizeCardText(tx.description)})`;
          tone = 'loss';
        }
        break;
      case 'card_repairs':
        text = `${payer?.name ?? 'Player'} paid repairs (-${amt})`;
        tone = 'loss';
        break;
      case 'trade':
        if (receiver && (!payer || receiver.id === localOwnerId)) {
          text = `${receiver.name} received ${amt} in trade`;
          tone = 'gain';
        } else if (payer) {
          text = `${payer.name} paid ${amt} in trade`;
          tone = 'loss';
        }
        break;
      case 'debt_settlement':
        if (receiver && receiver.id === localOwnerId) {
          text = `${receiver.name} collected ${amt} debt`;
          tone = 'gain';
        } else {
          text = `${payer?.name ?? 'Player'} settled ${amt} debt`;
          tone = 'loss';
        }
        break;
      case 'bankruptcy_transfer':
        if (receiver) {
          text = `${receiver.name} seized ${amt} (bankruptcy)`;
          tone = 'gain';
        } else {
          text = `${payer?.name ?? 'Player'} forfeited ${amt} (bankruptcy)`;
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
      const sign = diff > 0 ? '+' : '-';
      const tone: 'gain' | 'loss' = diff > 0 ? 'gain' : 'loss';
      events.push({
        id: `${player.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: `${player.name} ${sign}${formatMoney(Math.abs(diff))}`,
        tone,
      });
      if (diff > 0 && player.id === localOwnerId) {
        playGainChime = true;
      }
    }
  }

  return { events, playGainChime };
}
