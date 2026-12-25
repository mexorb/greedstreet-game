import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES_CONFIG,
  PropertyGroup,
  PropertyType,
  type FinancialTransaction,
  type Player,
  type Property,
} from '@greedstreet/shared';
import { buildContextualCashEvents } from './cashEvents';

const players: Player[] = [
  {
    id: 'p1',
    name: 'Aarav',
    color: '#10B981',
    money: 1440,
    position: 1,
    properties: ['prop-1'],
    inJail: false,
    jailTurns: 0,
    getOutOfJailFreeCards: 0,
    isBankrupt: false,
    isAI: false,
    netWorth: 1500,
  },
  {
    id: 'p2',
    name: 'Zara',
    color: '#F59E0B',
    money: 1524,
    position: 3,
    properties: ['prop-2'],
    inJail: false,
    jailTurns: 0,
    getOutOfJailFreeCards: 0,
    isBankrupt: false,
    isAI: true,
    netWorth: 1584,
  },
];

const board: Property[] = [
  {
    id: 'prop-1',
    boardPosition: 1,
    name: 'SRINAGAR',
    type: PropertyType.STREET,
    group: PropertyGroup.BROWN,
    price: 60,
    mortgageValue: 30,
    rent: [2, 10, 30, 90, 160, 250],
    houseCost: 50,
    ownerId: 'p1',
    houses: 0,
    isMortgaged: false,
  },
  {
    id: 'prop-2',
    boardPosition: 3,
    name: 'AMRITSAR',
    type: PropertyType.STREET,
    group: PropertyGroup.BROWN,
    price: 60,
    mortgageValue: 30,
    rent: [4, 20, 60, 180, 320, 450],
    houseCost: 50,
    ownerId: 'p2',
    houses: 0,
    isMortgaged: false,
  },
];

function makeTx(patch: Partial<FinancialTransaction>): FinancialTransaction {
  return {
    id: 'tx-1',
    from: 'p1',
    to: 'BANK',
    requestedAmount: 60,
    actualAmount: 60,
    debtCreated: 0,
    status: 'completed',
    reason: 'property_purchase',
    description: 'Purchased SRINAGAR',
    propertyId: 'prop-1',
    turn: 1,
    timestamp: 1000,
    completedAt: 1000,
    ...patch,
  };
}

describe('buildContextualCashEvents', () => {
  it('describes property purchases, rent collection, rent payment, and GO salary with context', () => {
    expect(DEFAULT_RULES_CONFIG.startingMoney).toBe(1500);

    const purchase = buildContextualCashEvents({
      newTransactions: [makeTx({ reason: 'property_purchase', from: 'p1', to: 'BANK', actualAmount: 60, propertyId: 'prop-1' })],
      players,
      board,
      moneyDiffs: [],
      localOwnerId: 'p1',
    });
    expect(purchase.events[0]).toMatchObject({
      text: 'Aarav purchased SRINAGAR for $60',
      tone: 'loss',
    });

    const rentCollected = buildContextualCashEvents({
      newTransactions: [makeTx({ id: 'tx-2', reason: 'rent', from: 'p2', to: 'p1', actualAmount: 24, propertyId: 'prop-1' })],
      players,
      board,
      moneyDiffs: [],
      localOwnerId: 'p1',
    });
    expect(rentCollected.events[0]).toMatchObject({
      text: 'Zara paid $24 rent to Aarav (SRINAGAR)',
      tone: 'gain',
    });
    expect(rentCollected.playGainChime).toBe(true);

    const rentPaidByLocal = buildContextualCashEvents({
      newTransactions: [makeTx({ id: 'tx-3', reason: 'rent', from: 'p1', to: 'p2', actualAmount: 24, propertyId: 'prop-2' })],
      players,
      board,
      moneyDiffs: [],
      localOwnerId: 'p1',
    });
    expect(rentPaidByLocal.events[0]).toMatchObject({
      text: 'Aarav paid $24 rent to Zara (AMRITSAR)',
      tone: 'loss',
    });

    const goSalary = buildContextualCashEvents({
      newTransactions: [makeTx({ id: 'tx-4', reason: 'go_salary', from: 'BANK', to: 'p1', actualAmount: 200, propertyId: undefined })],
      players,
      board,
      moneyDiffs: [],
      localOwnerId: 'p1',
    });
    expect(goSalary.events[0]).toMatchObject({
      text: 'Aarav passed GO and collected $200',
      tone: 'gain',
    });

    const fallbackDiff = buildContextualCashEvents({
      newTransactions: [],
      players,
      board,
      moneyDiffs: [{ player: players[0], diff: 150 }],
      localOwnerId: 'p1',
    });
    expect(fallbackDiff.events[0]).toMatchObject({
      text: 'Aarav received $150',
      tone: 'gain',
    });
  });

  it('clearly reports who paid whom for card penalties/rewards, taxes, debt, partial rent, and $0-cash debt creation', () => {
    const cardPay = buildContextualCashEvents({
      newTransactions: [
        makeTx({
          id: 'tx-c1',
          reason: 'card_penalty',
          from: 'p1',
          to: 'p2',
          actualAmount: 50,
          description: 'Chance: Elected Chairman of the Board — pay each player $50',
          propertyId: undefined,
        }),
      ],
      players,
      board,
      moneyDiffs: [],
      localOwnerId: 'p2',
    });
    expect(cardPay.events[0]).toMatchObject({
      text: 'Aarav paid $50 to Zara (Chance: Elected Chairman of the Board — pay each player $50)',
      tone: 'gain',
    });
    expect(cardPay.playGainChime).toBe(true);

    const taxToParking = buildContextualCashEvents({
      newTransactions: [
        makeTx({
          id: 'tx-tax1',
          reason: 'income_tax',
          from: 'p1',
          to: 'FREE_PARKING',
          actualAmount: 200,
          description: 'Income Tax ($200)',
          propertyId: undefined,
        }),
      ],
      players,
      board,
      moneyDiffs: [],
      localOwnerId: 'p1',
    });
    expect(taxToParking.events[0]).toMatchObject({
      text: 'Aarav paid $200 Income Tax to Free Parking',
      tone: 'loss',
    });

    const partialRent = buildContextualCashEvents({
      newTransactions: [
        makeTx({
          id: 'tx-rent-part',
          reason: 'rent',
          from: 'p1',
          to: 'p2',
          requestedAmount: 100,
          actualAmount: 40,
          debtCreated: 60,
          propertyId: 'prop-2',
        }),
      ],
      players,
      board,
      moneyDiffs: [],
      localOwnerId: 'p1',
    });
    expect(partialRent.events[0]).toMatchObject({
      text: 'Aarav paid $40 rent to Zara (AMRITSAR) ($60 owed)',
      tone: 'loss',
    });

    const zeroCashDebt = buildContextualCashEvents({
      newTransactions: [
        makeTx({
          id: 'tx-rent-zero',
          reason: 'rent',
          from: 'p1',
          to: 'p2',
          requestedAmount: 100,
          actualAmount: 0,
          debtCreated: 100,
          propertyId: 'prop-2',
        }),
      ],
      players,
      board,
      moneyDiffs: [],
      localOwnerId: 'p2',
    });
    expect(zeroCashDebt.events[0]).toMatchObject({
      text: 'Aarav owes $100 rent to Zara (AMRITSAR)',
      tone: 'gain',
    });
  });
});
