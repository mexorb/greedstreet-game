import { describe, it, expect } from 'vitest';
import { DEFAULT_RULES_CONFIG, GamePhase, createInitialGameState, generateUUID } from '@greedstreet/shared';
import { BUILTIN_HOUSE_RULES } from './builtin';
import { createRuleProcessor } from './processor';

describe('RuleProcessor & RuleEngine Integrity', () => {
  it('instantiates cleanly without duplicate rule errors and gates disabled rules properly', async () => {
    const customRules = BUILTIN_HOUSE_RULES.map((r) =>
      r.id === 'snake-eyes-bonus' ? { ...r, enabled: true } : { ...r, enabled: false }
    );
    const rulesConfig = { ...DEFAULT_RULES_CONFIG, customRules };
    const processor = createRuleProcessor(rulesConfig);

    const player = {
      id: generateUUID(),
      name: 'Tester',
      color: '#10B981',
      money: 1500,
      netWorth: 1500,
      properties: [],
      position: 0,
      inJail: false,
      jailTurns: 0,
      getOutOfJailFreeCards: 0,
      isAI: false,
      isBankrupt: false,
    };
    const state = createInitialGameState(generateUUID(), undefined, [player], rulesConfig);
    state.phase = GamePhase.PLAYING;
    state.turn = 1;

    // Non-snake-eyes roll does NOT trigger bonus
    await processor.processTrigger(
      { type: 'onRoll', diceRoll: { die1: 2, die2: 2, total: 4, isDouble: true } },
      { gameState: state, currentPlayer: player, trigger: { type: 'onRoll' }, timestamp: Date.now() }
    );
    expect(player.money).toBe(1500);

    // Snake eyes triggers $500 bonus cleanly once enabled
    await processor.processTrigger(
      { type: 'onRoll', diceRoll: { die1: 1, die2: 1, total: 2, isDouble: true } },
      { gameState: state, currentPlayer: player, trigger: { type: 'onRoll' }, timestamp: Date.now() }
    );
    expect(player.money).toBe(2000);
  });
});
