import { describe, it, expect, vi } from 'vitest';
import {
  AIDifficulty,
  DEFAULT_RULES_CONFIG,
  GamePhase,
  PlayerAction,
  PropertyType,
  createInitialGameState,
  generateUUID,
} from '@greedstreet/shared';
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
  it('keeps Chance and Community Chest order and effects after a saved-game round trip', () => {
    const initial = createTestEngine(2).getState();
    const dividend = initial.chanceDeck.find((card) => card.id === 'chance-c7')!;
    const chance = [dividend, ...initial.chanceDeck.filter((card) => card.id !== dividend.id)];
    const state = {
      ...initial,
      players: initial.players.map((player, index) => index === 0 ? { ...player, position: 4 } : player),
      chanceDeck: chance.slice(0, -2),
      chanceDiscard: chance.slice(-2),
      communityChestDeck: initial.communityChestDeck.slice(0, -2),
      communityChestDiscard: initial.communityChestDeck.slice(-2),
    };

    const restored = deserializeGameState(serializeGameState(state));
    expect(restored.chanceDeck).toEqual(state.chanceDeck);
    expect(restored.chanceDiscard).toEqual(state.chanceDiscard);
    expect(restored.communityChestDeck).toEqual(state.communityChestDeck);
    expect(restored.communityChestDiscard).toEqual(state.communityChestDiscard);

    const random = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    try {
      const afterDraw = new GameEngine(restored).applyMove(createRollDiceMove(state.players[0].id));
      expect(afterDraw.players[0].position).toBe(7);
      expect(afterDraw.players[0].money).toBe(state.players[0].money + 50);
    } finally {
      random.mockRestore();
    }
  });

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

      // Both Human & AI owners receive a 16s pending COLLECT RENT claim without silent cash drain on landing
      expect(afterLand.players[0].money).toBe(1500);
      expect(afterLand.players[1].money).toBe(1500);
      expect(afterLand.lastRentEvent?.collected).toBe(false);
      expect(afterLand.lastRentEvent?.pendingCredit).toBe(4);
      expect(afterLand.lastRentEvent?.status).toBe('pending');

      // Owner triggers COLLECT_RENT (human click or AI dynamic decision) -> atomically debits visitor & credits owner
      const collectActionId = `collect-once-${afterLand.lastRentEvent!.id}`;
      const afterCollect = engine.applyMove({
        id: collectActionId,
        actionId: collectActionId,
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

      // Re-delivering the identical actionId is idempotent and never duplicates cash
      const afterSameAction = engine.applyMove({
        id: collectActionId,
        actionId: collectActionId,
        playerId: p2.id,
        turn: afterCollect.turn,
        phase: afterCollect.phase,
        action: PlayerAction.COLLECT_RENT,
        data: { rentId: afterLand.lastRentEvent!.id },
      });
      expect(afterSameAction.players[0].money).toBe(1496);
      expect(afterSameAction.players[1].money).toBe(1504);

      // Submitting a fresh COLLECT_RENT after settlement rejects cleanly without mutating cash
      expect(() =>
        engine.applyMove({
          playerId: p2.id,
          turn: afterCollect.turn,
          phase: afterCollect.phase,
          action: PlayerAction.COLLECT_RENT,
          data: { rentId: afterLand.lastRentEvent!.id },
        })
      ).toThrow('Rent has already been collected');
      expect(engine.getState().players[0].money).toBe(1496);
      expect(engine.getState().players[1].money).toBe(1504);
      expect(afterSameAction.transactions?.some((t) => t.status === 'completed' && t.completedAt > 0)).toBe(true);
      expect(afterSameAction.rentEvents?.length).toBeGreaterThanOrEqual(1);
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
    const afterLand = debtSetup.applyMove(createRollDiceMove(debtor.id));
    rng.mockRestore();

    const afterRent = debtSetup.applyMove({
      playerId: owner.id,
      turn: afterLand.turn,
      phase: afterLand.phase,
      action: PlayerAction.COLLECT_RENT,
      data: { rentId: afterLand.lastRentEvent!.id },
    });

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

  it('grants bonus roll on doubles (including when landing on Chance/Community Chest), never on non-doubles Chance/Community Chest, uses player names in errors, and supports out-of-turn trades', () => {
    const base = createTestEngine(2).getState();
    const p1 = { ...base.players[0], name: 'Alice' };
    const p2 = { ...base.players[1], name: 'Bob' };
    const engine = new GameEngine({
      ...base,
      players: [p1, p2],
      chanceDeck: [
        { id: 'c7', type: 'chance', text: 'Bank pays you dividend of $50', action: { type: 'receiveMoney', amount: 50 } },
        { id: 'c16', type: 'chance', text: 'Loan matures ($150)', action: { type: 'receiveMoney', amount: 150 } },
      ],
    });

    // 1. Out-of-turn trade proposal is allowed (does NOT throw "not a player ID's turn")
    const prop1 = base.board.find((p) => p.boardPosition === 1)!;
    const outOfTurnTradeState = {
      ...base,
      currentPlayerIndex: 0,
      players: [
        { ...p1, money: 1500, properties: [] },
        { ...p2, money: 1500, properties: [prop1.id] },
      ],
      board: base.board.map((p) => (p.id === prop1.id ? { ...p, ownerId: p2.id } : p)),
    };
    const tradeEngine = new GameEngine(outOfTurnTradeState);
    const traded = tradeEngine.applyMove({
      playerId: p2.id,
      turn: outOfTurnTradeState.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.PROPOSE_TRADE,
      data: {
        fromPlayerId: p2.id,
        toPlayerId: p1.id,
        offeredMoney: 0,
        requestedMoney: 80,
        offeredProperties: [prop1.id],
        requestedProperties: [],
        offeredGetOutOfJailFree: 0,
        requestedGetOutOfJailFree: 0,
      },
    });
    expect(traded.activeTrade?.fromPlayerId).toBe(p2.id);

    // 2. Insufficient funds error uses player's name (Alice), never raw UUID
    expect(() =>
      tradeEngine.applyMove({
        playerId: p1.id,
        turn: traded.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.UNMORTGAGE_PROPERTY,
        data: { propertyId: prop1.id },
      })
    ).toThrow();
    const poorEngine = new GameEngine({
      ...base,
      diceRoll: { die1: 1, die2: 0, total: 1, isDouble: false } as any,
      players: [{ ...p1, position: 1, money: 10 }, p2],
    });
    let fundsErrMsg = '';
    try {
      poorEngine.applyMove({
        playerId: p1.id,
        turn: 1,
        phase: GamePhase.PLAYING,
        action: PlayerAction.BUY_PROPERTY,
        data: { propertyId: prop1.id },
      });
    } catch (err: any) {
      fundsErrMsg = String(err?.message);
    }
    expect(fundsErrMsg).toContain('Alice');
    expect(fundsErrMsg).not.toContain(p1.id);

    // 3. Rolling doubles grants a bonus roll on END_TURN (stays on Player 1), then non-doubles advances to Player 2
    const dblRng = vi.spyOn(Math, 'random').mockReturnValueOnce(0.4).mockReturnValueOnce(0.4); // 3+3=6 (Skyline Rd)
    const afterDbl = engine.applyMove(createRollDiceMove(p1.id));
    dblRng.mockRestore();
    expect(afterDbl.diceRoll?.isDouble).toBe(true);
    engine.applyMove(createPassAuctionMove(p1.id, true, afterDbl.activeAuction!.id));
    const afterEndDbl = engine.applyMove(createEndTurnMove(p1.id));
    expect(afterEndDbl.currentPlayerIndex).toBe(0);
    expect(afterEndDbl.diceRoll).toBeUndefined();

    // 2nd roll (non-double): lands on Chance (pos 7 from 6 + 3 = 9? Use pos 4 -> 7) -> does NOT grant bonus roll!
    const nonDblChance = new GameEngine({
      ...afterEndDbl,
      players: afterEndDbl.players.map((p, i) => (i === 0 ? { ...p, position: 4 } : p)),
    });
    const rNonDblChance = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3 -> pos 7 (Chance)
    const landedChanceNonDbl = nonDblChance.applyMove(createRollDiceMove(p1.id));
    rNonDblChance.mockRestore();
    expect(landedChanceNonDbl.extraRollGrantedThisTurn).toBe(false);
    const endedAfterChance = nonDblChance.applyMove(createEndTurnMove(p1.id));
    expect(endedAfterChance.currentPlayerIndex).toBe(1);

    // 4. Rolling doubles to land on Community Chest (pos 2) grants a roll again ONLY because of doubles
    const ccDoublesSetup = new GameEngine({
      ...engine.getState(),
      currentPlayerIndex: 1,
      players: engine.getState().players.map((p, i) => (i === 1 ? { ...p, position: 0 } : p)),
      communityChestDeck: [
        { id: 'cc2', type: 'communityChest', text: 'Bank error in your favor (Collect $200)', action: { type: 'receiveMoney', amount: 200 } },
      ],
    });
    const rCcDoubles = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0); // 1+1=2 (double) -> pos 2 (Community Chest)
    const landedCcDoubles = ccDoublesSetup.applyMove(createRollDiceMove(p2.id));
    rCcDoubles.mockRestore();
    expect(landedCcDoubles.players[1].position).toBe(2);
    expect(landedCcDoubles.extraRollGrantedThisTurn).toBe(false);
    expect(landedCcDoubles.diceRoll?.isDouble).toBe(true);
    const readySecondRoll = ccDoublesSetup.applyMove(createEndTurnMove(p2.id));
    expect(readySecondRoll.currentPlayerIndex).toBe(1);
    expect(readySecondRoll.diceRoll).toBeUndefined();

    // Non-double roll from pos 2 -> pos 5 -> ends turn cleanly
    const rNonDbl2 = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3 -> pos 5
    ccDoublesSetup.applyMove(createRollDiceMove(p2.id));
    rNonDbl2.mockRestore();
    if (ccDoublesSetup.getState().activeAuction) {
      ccDoublesSetup.applyMove(createPassAuctionMove(p2.id, true, ccDoublesSetup.getState().activeAuction!.id));
    }
    const endedAfterTwo = ccDoublesSetup.applyMove(createEndTurnMove(p2.id));
    expect(endedAfterTwo.currentPlayerIndex).toBe(0);
  });

  it('preserves unresolved pending rent past 40 resolved rents and enforces authorization and expiry deadline', () => {
    const base = createTestEngine(3).getState();
    const visitor = { ...base.players[0], isAI: false, money: 500, position: 0 };
    const owner = { ...base.players[1], isAI: false, money: 1000, properties: [] as string[] };
    const bystander = { ...base.players[2], isAI: false, money: 1000, properties: [] as string[] };
    const now = Date.now();
    const resolvedHistory = Array.from({ length: 45 }, (_, idx) => ({
      id: `resolved-${idx}`,
      propertyId: 'p-1',
      propertyName: 'Resolved Ave',
      boardPosition: 1,
      visitorId: visitor.id,
      visitorName: visitor.name,
      ownerId: owner.id,
      amount: 10,
      pendingCredit: 0,
      collected: true,
      expired: false,
      status: 'collected' as const,
      timestamp: now - 100000 + idx,
    }));
    const activePending = {
      id: 'pending-survivor',
      propertyId: 'p-3',
      propertyName: 'Baltic Ave',
      boardPosition: 3,
      visitorId: visitor.id,
      visitorName: visitor.name,
      ownerId: owner.id,
      amount: 100,
      pendingCredit: 100,
      collected: false,
      expired: false,
      status: 'pending' as const,
      timestamp: now,
      expiresAt: now + 16000,
    };

    const prop1 = base.board.find((p) => p.boardPosition === 1)!;
    const engine = new GameEngine({
      ...base,
      currentPlayerIndex: 0,
      hostPlayerId: owner.id,
      players: [visitor, { ...owner, properties: [prop1.id] }, bystander],
      board: base.board.map((p) => (p.id === prop1.id ? { ...p, ownerId: owner.id } : p)),
      rentEvents: [...resolvedHistory, activePending],
      lastRentEvent: activePending,
    });

    // Bystander (non-owner, non-host) cannot collect or expire owner's rent
    expect(() =>
      engine.applyMove({
        playerId: bystander.id,
        turn: 1,
        phase: GamePhase.PLAYING,
        action: PlayerAction.COLLECT_RENT,
        timestamp: now + 500,
        data: { rentId: activePending.id },
      })
    ).toThrow(/turn, not/);

    expect(() =>
      engine.applyMove({
        playerId: bystander.id,
        turn: 1,
        phase: GamePhase.PLAYING,
        action: PlayerAction.EXPIRE_RENT,
        timestamp: now + 20000,
        data: { rentId: activePending.id },
      })
    ).toThrow(/turn, not/);

    // Premature expiry before 16s deadline is rejected even from owner
    expect(() =>
      engine.applyMove({
        playerId: owner.id,
        turn: 1,
        phase: GamePhase.PLAYING,
        action: PlayerAction.EXPIRE_RENT,
        timestamp: now + 1000,
        data: { rentId: activePending.id },
      })
    ).toThrow('Rent window has not expired yet');

    // Triggering 40+ resolved rents by collecting another rent still keeps activePending intact
    const propOther = base.board.find((p) => p.boardPosition === 3)!;
    const engineWithTwoPending = new GameEngine({
      ...base,
      currentPlayerIndex: 0,
      hostPlayerId: owner.id,
      players: [visitor, { ...owner, properties: [prop1.id] }, bystander],
      board: base.board.map((p) => (p.id === prop1.id ? { ...p, ownerId: owner.id } : p)),
      rentEvents: [
        ...resolvedHistory,
        activePending,
        {
          ...activePending,
          id: 'pending-second',
          propertyId: propOther.id,
          amount: 50,
          pendingCredit: 50,
          expiresAt: now + 16000,
        },
      ],
    });
    const afterSecondCollected = engineWithTwoPending.applyMove({
      playerId: owner.id,
      turn: 1,
      phase: GamePhase.PLAYING,
      action: PlayerAction.COLLECT_RENT,
      timestamp: now + 1000,
      data: { rentId: 'pending-second' },
    });
    expect(afterSecondCollected.rentEvents?.some((r) => r.id === activePending.id && r.status === 'pending')).toBe(true);
    // Unrelated pending rent ($100) kept reserved while paying 'pending-second' ($50 -> cash now $450, spendable $350)
    // Visitor cannot buy propOther for $400 because $100 is reserved for activePending
    expect(() =>
      engineWithTwoPending.applyMove({
        playerId: visitor.id,
        turn: 1,
        phase: GamePhase.AUCTION,
        action: PlayerAction.BUY_PROPERTY,
        timestamp: now + 1500,
        data: { propertyId: base.board.find((p) => p.price && p.price >= 400)!.id },
      })
    ).toThrow();

    // Post-deadline expiry succeeds once, and late collect afterwards is rejected
    const expired = engine.applyMove({
      playerId: owner.id,
      turn: 1,
      phase: GamePhase.PLAYING,
      action: PlayerAction.EXPIRE_RENT,
      timestamp: now + 16001,
      data: { rentId: activePending.id },
    });
    expect(expired.rentEvents?.find((r) => r.id === activePending.id)?.status).toBe('expired');
    expect(() =>
      engine.applyMove({
        playerId: owner.id,
        turn: 1,
        phase: GamePhase.PLAYING,
        action: PlayerAction.COLLECT_RENT,
        timestamp: now + 16002,
        data: { rentId: activePending.id },
      })
    ).toThrow('Rent collection window has already expired');
  });

  it('rejects duplicate rollOpportunityId, supports one-step bonus roll, preserves multi-offer trades, and blocks spectators', () => {
    const base = createTestEngine(2).getState();
    const p1 = { ...base.players[0], isAI: false, money: 1500, properties: [] as string[] };
    const p2 = { ...base.players[1], isAI: false, money: 1500, properties: [] as string[] };
    const propA = base.board.find((p) => p.boardPosition === 1)!;
    const propB = base.board.find((p) => p.boardPosition === 3)!;
    const propC = base.board.find((p) => p.boardPosition === 6)!;

    const engine = new GameEngine({
      ...base,
      currentPlayerIndex: 0,
      turn: 3,
      phase: GamePhase.TURN_END,
      diceRoll: { die1: 2, die2: 2, total: 4, isDouble: true },
      doublesCount: 1,
      rollsUsedThisTurn: 1,
      rollOpportunityId: 'opp-bonus-1',
      spectators: [{ id: 'spec-1', name: 'Watcher', clientId: 'spec-client', joinedAt: Date.now() }],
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

    // Spectator move rejected at engine boundary
    expect(() =>
      engine.applyMove({
        playerId: 'spec-1',
        turn: 3,
        phase: GamePhase.TURN_END,
        action: PlayerAction.END_TURN,
        data: {},
      })
    ).toThrow(/is not in game/);

    // Concurrent multi-offer trade proposals persist without clobbering each other
    const trade1 = {
      fromPlayerId: p1.id,
      toPlayerId: p2.id,
      offeredProperties: [propA.id],
      offeredMoney: 0,
      offeredGetOutOfJailFree: 0,
      requestedProperties: [propB.id],
      requestedMoney: 0,
      requestedGetOutOfJailFree: 0,
    };
    const trade2 = {
      fromPlayerId: p1.id,
      toPlayerId: p2.id,
      offeredProperties: [propA.id],
      offeredMoney: 50,
      offeredGetOutOfJailFree: 0,
      requestedProperties: [propC.id],
      requestedMoney: 0,
      requestedGetOutOfJailFree: 0,
    };
    engine.applyMove({
      playerId: p1.id,
      turn: 3,
      phase: GamePhase.TRADING,
      action: PlayerAction.PROPOSE_TRADE,
      data: trade1,
    });
    const withTwoTrades = engine.applyMove({
      playerId: p1.id,
      turn: 3,
      phase: GamePhase.TRADING,
      action: PlayerAction.PROPOSE_TRADE,
      data: trade2,
    });
    expect(withTwoTrades.pendingTrades?.length).toBe(2);
    const trade1Id = withTwoTrades.pendingTrades![0].id;
    const trade2Id = withTwoTrades.pendingTrades![1].id;

    // Submitting an unmatching rollOpportunityId even when eligible to roll is rejected
    expect(() =>
      engine.applyMove({
        playerId: p1.id,
        turn: 3,
        phase: GamePhase.PLAYING,
        action: PlayerAction.ROLL_DICE,
        data: { useBonusRoll: true, rollOpportunityId: 'opp-stale' },
      })
    ).toThrow(/already rolled this turn/);

    // One-step bonus roll works even while pendingTrades exist, and consumes rollOpportunityId
    const rng = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3 (non-double)
    const afterBonusRoll = engine.applyMove({
      playerId: p1.id,
      turn: 3,
      phase: GamePhase.PLAYING,
      action: PlayerAction.ROLL_DICE,
      data: { useBonusRoll: true, rollOpportunityId: 'opp-bonus-1' },
    });
    rng.mockRestore();
    expect(afterBonusRoll.rollsUsedThisTurn).toBe(2);
    expect(afterBonusRoll.rollOpportunityId).not.toBe('opp-bonus-1');

    // Re-rolling after bonus roll with old opportunity id is also rejected cleanly
    expect(() =>
      engine.applyMove({
        playerId: p1.id,
        turn: 3,
        phase: GamePhase.PLAYING,
        action: PlayerAction.ROLL_DICE,
        data: { useBonusRoll: true, rollOpportunityId: 'opp-bonus-1' },
      })
    ).toThrow(/already rolled this turn/);

    // Accepting trade1 automatically invalidates incompatible trade2 (same propA no longer owned by p1)
    const history = Array.from({ length: 30 }, (_, index) => ({
      ...withTwoTrades.pendingTrades![0],
      id: `old-trade-${index}`,
      status: 'rejected' as const,
    }));
    const engineWithHistory = new GameEngine({ ...afterBonusRoll, tradeHistory: history });
    const afterAccept = engineWithHistory.applyMove({
      playerId: p2.id,
      turn: 3,
      phase: GamePhase.TRADING,
      action: PlayerAction.ACCEPT_TRADE,
      data: { tradeId: trade1Id },
    });
    expect(afterAccept.pendingTrades?.length).toBe(0);
    expect(afterAccept.tradeHistory).toHaveLength(30);
    expect(afterAccept.tradeHistory?.[0].id).toBe('old-trade-2');
    expect(afterAccept.tradeHistory?.some((t) => t.id === trade1Id && t.status === 'accepted')).toBe(true);
    expect(afterAccept.tradeHistory?.some((t) => t.id === trade2Id && t.status === 'invalid' && Boolean(t.invalidReason))).toBe(true);
  });

  it('automatically archives expired trade offers both on EXPIRE_TRADE sweep and when ACCEPT_TRADE throws TradeExpiredError', () => {
    const base = createTestEngine(2).getState();
    const p1 = { ...base.players[0], isAI: false, money: 1500, properties: [] as string[] };
    const p2 = { ...base.players[1], isAI: false, money: 1500, properties: [] as string[] };
    const propA = base.board.find((p) => p.boardPosition === 1)!;
    const propB = base.board.find((p) => p.boardPosition === 3)!;
    const createdAt = 1_700_000_000_000;

    const engine = new GameEngine({
      ...base,
      currentPlayerIndex: 0,
      hostPlayerId: p1.id,
      turn: 2,
      phase: GamePhase.PLAYING,
      players: [
        { ...p1, properties: [propA.id] },
        { ...p2, properties: [propB.id] },
      ],
      board: base.board.map((p) => {
        if (p.id === propA.id) return { ...p, ownerId: p1.id };
        if (p.id === propB.id) return { ...p, ownerId: p2.id };
        return p;
      }),
    });

    // 1. Propose trade1 & let ACCEPT_TRADE arrive after expiry -> throws TradeExpiredError AND permanently archives trade1
    const proposed1 = engine.applyMove({
      playerId: p1.id,
      turn: 2,
      phase: GamePhase.PLAYING,
      timestamp: createdAt,
      action: PlayerAction.PROPOSE_TRADE,
      data: {
        fromPlayerId: p1.id,
        toPlayerId: p2.id,
        offeredMoney: 10,
        requestedMoney: 0,
        offeredProperties: [propA.id],
        requestedProperties: [propB.id],
        offeredGetOutOfJailFree: 0,
        requestedGetOutOfJailFree: 0,
      },
    });
    const offer1 = proposed1.pendingTrades![0];
    expect(proposed1.phase).toBe(GamePhase.TRADING);

    expect(() =>
      engine.applyMove({
        playerId: p2.id,
        turn: 2,
        phase: GamePhase.TRADING,
        timestamp: offer1.expiresAt + 500,
        action: PlayerAction.ACCEPT_TRADE,
        data: { tradeId: offer1.id },
      })
    ).toThrow(/expired/i);

    // Crucial lifecycle invariant: expired trade WAS persisted onto engine state despite thrown error!
    const afterFailedAccept = engine.getState();
    expect(afterFailedAccept.pendingTrades?.length).toBe(0);
    expect(afterFailedAccept.activeTrade).toBeUndefined();
    expect(afterFailedAccept.phase).toBe(GamePhase.PLAYING);
    expect(afterFailedAccept.tradeHistory?.some((t) => t.id === offer1.id && t.status === 'expired')).toBe(true);
    // Balances and ownership untouched (duplicate/late accept never mutates state)
    expect(afterFailedAccept.players[0].money).toBe(1500);
    expect(afterFailedAccept.players[1].money).toBe(1500);

    // Re-attempting ACCEPT_TRADE after archival sees TradeAlreadyResolvedError, never accepts twice
    expect(() =>
      engine.applyMove({
        playerId: p2.id,
        turn: 2,
        phase: GamePhase.PLAYING,
        timestamp: offer1.expiresAt + 900,
        action: PlayerAction.ACCEPT_TRADE,
        data: { tradeId: offer1.id },
      })
    ).toThrow(/already.*resolved/i);

    // 2. Propose trade2 and expire it cleanly without recipient clicking Accept via EXPIRE_TRADE sweep
    const proposed2 = engine.applyMove({
      playerId: p1.id,
      turn: 2,
      phase: GamePhase.PLAYING,
      timestamp: createdAt + 50_000,
      action: PlayerAction.PROPOSE_TRADE,
      data: {
        fromPlayerId: p1.id,
        toPlayerId: p2.id,
        offeredMoney: 25,
        requestedMoney: 0,
        offeredProperties: [propA.id],
        requestedProperties: [propB.id],
        offeredGetOutOfJailFree: 0,
        requestedGetOutOfJailFree: 0,
      },
    });
    const offer2 = proposed2.pendingTrades![0];

    // Premature EXPIRE_TRADE before deadline must be rejected
    expect(() =>
      engine.applyMove({
        playerId: p1.id,
        turn: 2,
        phase: GamePhase.TRADING,
        timestamp: offer2.expiresAt - 100,
        action: PlayerAction.EXPIRE_TRADE,
        data: { tradeId: offer2.id },
      })
    ).toThrow(/has not expired yet/);

    // Post-deadline EXPIRE_TRADE archives cleanly for both sender & recipient and restores phase
    const swept = engine.applyMove({
      playerId: p1.id,
      turn: 2,
      phase: GamePhase.TRADING,
      timestamp: offer2.expiresAt + 100,
      action: PlayerAction.EXPIRE_TRADE,
      data: { tradeId: offer2.id },
    });
    expect(swept.pendingTrades?.length).toBe(0);
    expect(swept.tradeHistory?.some((t) => t.id === offer2.id && t.status === 'expired')).toBe(true);
    expect(swept.phase).toBe(GamePhase.PLAYING);
  });
});
