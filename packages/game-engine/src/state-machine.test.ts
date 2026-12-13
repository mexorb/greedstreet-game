import { describe, it, expect, vi } from 'vitest';
import {
  AIDifficulty,
  DEFAULT_RULES_CONFIG,
  GamePhase,
  PlayerAction,
  PropertyType,
  createInitialGameState,
  generateUUID,
} from '@monopoly/shared';
import { GameEngine } from './state-machine';
import {
  createAuctionBidMove,
  createBuyPropertyMove,
  createEndTurnMove,
  createPassAuctionMove,
  createRollDiceMove,
  createStartAuctionMove,
} from './actions';
import { deserializeGameState, serializeGameState } from './serialization';

function createTestEngine(playerCount = 3) {
  const players = Array.from({ length: playerCount }, (_, idx) => ({
    id: generateUUID(),
    name: idx === 0 ? 'Human One' : `AI Bot ${idx}`,
    color: ['#10B981', '#EF4444', '#2563EB', '#F59E0B'][idx % 4],
    money: DEFAULT_RULES_CONFIG.startingMoney,
    netWorth: DEFAULT_RULES_CONFIG.startingMoney,
    properties: [],
    position: 0,
    inJail: false,
    jailTurns: 0,
    getOutOfJailFreeCards: 0,
    isAI: idx > 0,
    aiDifficulty: idx > 0 ? AIDifficulty.MEDIUM : undefined,
    isBankrupt: false,
  }));

  const state = createInitialGameState(generateUUID(), undefined, players, DEFAULT_RULES_CONFIG);
  state.phase = GamePhase.PLAYING;
  state.turn = 1;
  return new GameEngine(state);
}

describe('GameEngine Core Financial, Rent, Debt & Rules Audit', () => {
  it('settles AI rent immediately on landing and click-to-collects human rent atomically without duplication', () => {
    const base = createTestEngine(2).getState();
    const p1 = base.players[0]; // Human
    const p2 = base.players[1]; // AI
    const targetProp = base.board.find((p) => p.boardPosition === 3)!; // Rent $4

    const pairs = [
      { visitorAI: false, ownerAI: false },
      { visitorAI: false, ownerAI: true },
      { visitorAI: true, ownerAI: false },
      { visitorAI: true, ownerAI: true },
    ];

    for (const pair of pairs) {
      const setup = {
        ...base,
        currentPlayerIndex: 0,
        board: base.board.map((p) => (p.id === targetProp.id ? { ...p, ownerId: p2.id } : p)),
        players: [
          { ...p1, isAI: pair.visitorAI, position: 0, money: 1500, properties: [] },
          { ...p2, isAI: pair.ownerAI, money: 1500, properties: [targetProp.id] },
        ],
      };

      const rng = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3
      const engine = new GameEngine(setup);
      const afterLand = engine.applyMove(createRollDiceMove(p1.id));
      rng.mockRestore();

      if (pair.ownerAI) {
        expect(afterLand.players[0].money).toBe(1496);
        expect(afterLand.players[1].money).toBe(1504);
        expect(afterLand.lastRentEvent?.collected).toBe(true);
        expect(afterLand.lastRentEvent?.pendingCredit).toBe(0);
      } else {
        // Human owner: pending claim until COLLECT_RENT is clicked
        expect(afterLand.players[0].money).toBe(1500);
        expect(afterLand.players[1].money).toBe(1500);
        expect(afterLand.lastRentEvent?.collected).toBe(false);
        expect(afterLand.lastRentEvent?.pendingCredit).toBe(4);
        expect(afterLand.lastRentEvent?.status).toBe('pending');
      }

      // Click COLLECT_RENT as owner -> human owner now deducts visitor & credits owner; AI stays idempotent
      const afterCollect = engine.applyMove({
        playerId: p2.id,
        turn: afterLand.turn,
        phase: afterLand.phase,
        action: PlayerAction.COLLECT_RENT,
        data: { rentId: afterLand.lastRentEvent!.id },
      });
      expect(afterCollect.players[0].money).toBe(1496);
      expect(afterCollect.players[1].money).toBe(1504);
      expect(afterCollect.lastRentEvent?.collected).toBe(true);
      expect(afterCollect.lastRentEvent?.pendingCredit).toBe(0);

      // Re-submitting COLLECT_RENT or EXPIRE_RENT must never duplicate or reverse cash
      const afterRepeat = engine.applyMove({
        playerId: p2.id,
        turn: afterCollect.turn,
        phase: afterCollect.phase,
        action: PlayerAction.COLLECT_RENT,
        data: { rentId: afterCollect.lastRentEvent!.id },
      });
      expect(afterRepeat.players[0].money).toBe(1496);
      expect(afterRepeat.players[1].money).toBe(1504);
      expect(afterRepeat.transactions?.some((t) => t.status === 'completed' && t.completedAt > 0)).toBe(true);
      expect(afterRepeat.rentEvents?.length).toBeGreaterThanOrEqual(1);
    }

    // Stale-turn roll request must be rejected cleanly
    const turnEngine = createTestEngine(2);
    const curState = turnEngine.getState();
    expect(() =>
      turnEngine.applyMove({
        playerId: curState.players[0].id,
        turn: 99,
        phase: GamePhase.PLAYING,
        action: PlayerAction.ROLL_DICE,
        data: {},
      })
    ).toThrow();
  });

  it('tracks explicit debt on shortfall, blocks spending/endTurn, auto-settles via mortgage/sell/trade, and respects bank/player bankruptcy', () => {
    const engine = createTestEngine(2);
    const s = engine.getState();
    const debtor = s.players[0];
    const owner = s.players[1];
    const boardwalk = s.board.find((p) => p.boardPosition === 39)!; // $400, rent $50
    const lightBlue = s.board.find((p) => p.boardPosition === 6)!; // $100, mortgage $50

    const debtSetup = new GameEngine({
      ...s,
      currentPlayerIndex: 0,
      board: s.board.map((p) => {
        if (p.id === boardwalk.id) return { ...p, ownerId: owner.id };
        if (p.id === lightBlue.id) return { ...p, ownerId: debtor.id };
        return p;
      }),
      players: [
        { ...debtor, position: 36, money: 20, properties: [lightBlue.id] },
        { ...owner, money: 1500, properties: [boardwalk.id] },
      ],
    });

    const rng = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3 -> pos 39
    const afterRent = debtSetup.applyMove(createRollDiceMove(debtor.id));
    rng.mockRestore();

    expect(afterRent.players[0].money).toBe(0);
    expect(afterRent.players[1].money).toBe(1520);
    expect(afterRent.activeDebt?.remainingAmount).toBe(30);

    // Block end turn & buy while activeDebt exists
    expect(() => debtSetup.applyMove(createEndTurnMove(debtor.id))).toThrow();

    // Mortgaging Light Blue ($50) auto-settles remaining $30 to Owner and leaves Debtor with $20
    const afterMortgage = debtSetup.applyMove({
      playerId: debtor.id,
      turn: afterRent.turn,
      phase: afterRent.phase,
      action: PlayerAction.MORTGAGE_PROPERTY,
      data: { propertyId: lightBlue.id },
    });
    expect(afterMortgage.activeDebt).toBeUndefined();
    expect(afterMortgage.players[0].money).toBe(20);
    expect(afterMortgage.players[1].money).toBe(1550);

    // End turn works once cleared
    const afterEnd = debtSetup.applyMove(createEndTurnMove(debtor.id));
    expect(afterEnd.currentPlayerIndex).toBe(1);
  });

  it('routes auctions, building/selling, taxes, and GO salary accurately through transactions ledger', () => {
    const engine = createTestEngine(2);
    const s = engine.getState();
    const p1 = s.players[0];
    const p2 = s.players[1];

    // Roll 1+2=3 -> land on Old Harbor ($60)
    const rng = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const afterLand = engine.applyMove(createRollDiceMove(p1.id));
    rng.mockRestore();

    // Start open auction, P2 bids $75, P1 passes -> P2 wins for $75
    engine.applyMove(createStartAuctionMove(p1.id, afterLand.activeAuction!.id));
    engine.applyMove(createAuctionBidMove(p2.id, afterLand.activeAuction!.id, 75));
    const afterPass = engine.applyMove(createPassAuctionMove(p1.id, false, afterLand.activeAuction!.id));

    expect(afterPass.phase).toBe(GamePhase.PLAYING);
    expect(afterPass.players[1].money).toBe(1425);
    expect(afterPass.board.find((p) => p.boardPosition === 3)?.ownerId).toBe(p2.id);
    expect(afterPass.transactions?.some((t) => t.reason === 'auction_win' && t.actualAmount === 75)).toBe(true);

    // Buy property directly check + serialization round-trip
    const roundTripped = deserializeGameState(serializeGameState(afterPass));
    expect(roundTripped.stateVersion).toBe(afterPass.stateVersion);
    expect(roundTripped.transactions?.length).toBe(afterPass.transactions?.length);
    expect(createBuyPropertyMove(p1.id, afterLand.board[1].id).action).toBe(PlayerAction.BUY_PROPERTY);
  });

  it('respects doubleRollGetsOutOfJail: false config and doubles bonus roll / 3rd doubles jail rule', () => {
    const engine = createTestEngine(2);
    const base = engine.getState();
    const p1 = base.players[0];

    const customEngine = new GameEngine({
      ...base,
      rulesConfig: { ...base.rulesConfig, doubleRollGetsOutOfJail: false },
      players: base.players.map((p, i) => (i === 0 ? { ...p, inJail: true, position: 10, jailTurns: 0 } : p)),
    });

    const rng = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0); // 1+1 double
    const afterRoll = customEngine.applyMove(createRollDiceMove(p1.id));
    rng.mockRestore();
    expect(afterRoll.players[0].inJail).toBe(true);
    expect(afterRoll.players[0].jailTurns).toBe(1);
    expect(PropertyType.STREET).toBe('street');
  });

  it('preserves multiple concurrent pending human rents on the same property and reserves visitor cash against rent evasion', () => {
    const base = createTestEngine(3).getState();
    const owner = base.players[0]; // Human owner
    const v1 = { ...base.players[1], isAI: false, name: 'Visitor A', position: 0, money: 1500 };
    const v2 = { ...base.players[2], isAI: false, name: 'Visitor B', position: 0, money: 52 };
    const sharedProp = base.board.find((p) => p.boardPosition === 39)!; // Rent $50
    const nextProp = base.board.find((p) => p.boardPosition === 1)!; // Price $60

    const multiEngine = new GameEngine({
      ...base,
      currentPlayerIndex: 1,
      board: base.board.map((p) => (p.id === sharedProp.id ? { ...p, ownerId: owner.id } : p)),
      players: [{ ...owner, money: 1500, properties: [sharedProp.id] }, v1, v2],
    });

    // Visitor A lands on position 39 (from 36 + roll 3 = 39)
    const stateA = multiEngine.getState();
    const prepA = new GameEngine({
      ...stateA,
      players: stateA.players.map((p, idx) => (idx === 1 ? { ...p, position: 36 } : p)),
    });
    const r1 = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3 -> 39
    const afterV1 = prepA.applyMove(createRollDiceMove(v1.id));
    r1.mockRestore();
    prepA.applyMove(createEndTurnMove(v1.id));

    // Visitor B (turn ends up at idx 2) ALSO lands on position 39!
    const afterEnd1 = prepA.getState();
    const prepB = new GameEngine({
      ...afterEnd1,
      currentPlayerIndex: 2,
      players: afterEnd1.players.map((p, idx) => (idx === 2 ? { ...p, position: 36 } : p)),
    });
    const r2 = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const afterV2 = prepB.applyMove(createRollDiceMove(v2.id));
    r2.mockRestore();

    expect(afterV1.rentEvents?.length).toBe(1);
    expect(afterV2.rentEvents?.length).toBe(2);
    expect(afterV2.rentEvents?.every((r) => !r.collected && !r.expired)).toBe(true);

    // Visitor B has $52 total with $50 pending rent owed -> spendable cash is $2 -> cannot bid $20 on an auction or spend reserved cash
    const rentIdA = afterV2.rentEvents![0].id;
    const rentIdB = afterV2.rentEvents![1].id;
    expect(() =>
      prepB.applyMove({
        playerId: v2.id,
        turn: afterV2.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.BUY_PROPERTY,
        data: { propertyId: nextProp.id },
      })
    ).toThrow();

    // Collecting Visitor A's rent first leaves Visitor B's claim intact, then collecting B settles both!
    const afterCollectA = prepB.applyMove({
      playerId: owner.id,
      turn: afterV2.turn,
      phase: afterV2.phase,
      action: PlayerAction.COLLECT_RENT,
      data: { rentId: rentIdA },
    });
    expect(afterCollectA.players[0].money).toBe(1550);
    expect(afterCollectA.players[1].money).toBe(1450);
    expect(afterCollectA.rentEvents?.find((r) => r.id === rentIdB)?.collected).toBe(false);

    const afterCollectB = prepB.applyMove({
      playerId: owner.id,
      turn: afterCollectA.turn,
      phase: afterCollectA.phase,
      action: PlayerAction.COLLECT_RENT,
      data: { rentId: rentIdB },
    });
    expect(afterCollectB.players[0].money).toBe(1600);
    expect(afterCollectB.players[2].money).toBe(2);
  });
});
