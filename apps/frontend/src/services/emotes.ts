import {
  HUMAN_EMOTES,
  PropertyType,
  PlayerAction,
  getEmoteAnimationClass,
  type EmoteOption,
  type GameState,
  type Player,
} from '@greedstreet/shared';

export { HUMAN_EMOTES, getEmoteAnimationClass, type EmoteOption };

export const STANDARD_AI_EMOTE_COOLDOWN_MS = 8500;
export const CRITICAL_SUPERSEDE_MIN_GAP_MS = 1200;
export const MAX_AI_EMOTES_PER_BATCH = 2;

export interface AIEmoteReaction {
  playerId: string;
  playerName: string;
  emoji: string;
  ts: number;
  priority: number;
  reason: string;
}

interface AIPlayerFlags {
  inCriticalCash: boolean;
  inDebt: boolean;
  mortgagedCount: number;
  inJail: boolean;
  bankruptReacted: boolean;
}

export interface AIEmoteTracker {
  perPlayerLastTs: Record<string, number>;
  perPlayerLastPriority: Record<string, number>;
  perPlayerFlags: Record<string, AIPlayerFlags>;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickPersonalityEmoji(
  player: Pick<Player, 'id' | 'name' | 'aiDifficulty'>,
  pool: readonly string[],
  salt: number
): string {
  const diffOffset =
    player.aiDifficulty === 'expert'
      ? 3
      : player.aiDifficulty === 'hard'
        ? 2
        : player.aiDifficulty === 'medium'
          ? 1
          : 0;
  const idx = (hashSeed(`${player.id}:${player.name}`) + diffOffset + salt) % pool.length;
  return pool[idx];
}

function isPlayerInDebt(state: GameState, player: Player): boolean {
  if (player.money < 0) return true;
  if (
    state.activeDebt &&
    state.activeDebt.debtorId === player.id &&
    state.activeDebt.status === 'active' &&
    state.activeDebt.remainingAmount > 0
  ) {
    return true;
  }
  return Boolean(
    state.pendingDebts?.some(
      (d) => d.debtorId === player.id && d.status === 'active' && d.remainingAmount > 0
    )
  );
}

function countMortgagedProperties(state: GameState, playerId: string): number {
  let count = 0;
  for (const prop of state.board) {
    if (prop.ownerId === playerId && prop.isMortgaged) count += 1;
  }
  return count;
}

function hasCompletedColorSet(state: GameState, playerId: string, propertyId: string): boolean {
  const target = state.board.find((p) => p.id === propertyId);
  if (!target || target.type !== PropertyType.STREET || !target.group) return false;
  const siblings = state.board.filter((p) => p.group === target.group);
  return siblings.length > 0 && siblings.every((p) => p.ownerId === playerId);
}

function buildFlags(state: GameState, player: Player, prevBankruptReacted = false): AIPlayerFlags {
  const inDebt = isPlayerInDebt(state, player);
  return {
    inCriticalCash: !inDebt && !player.isBankrupt && player.money >= 0 && player.money < 100,
    inDebt,
    mortgagedCount: countMortgagedProperties(state, player.id),
    inJail: player.inJail,
    bankruptReacted: prevBankruptReacted || player.isBankrupt,
  };
}

export function createAIEmoteTracker(initialState?: GameState | null): AIEmoteTracker {
  const perPlayerFlags: Record<string, AIPlayerFlags> = {};
  if (initialState) {
    for (const p of initialState.players) {
      if (p.isAI) {
        perPlayerFlags[p.id] = buildFlags(initialState, p, p.isBankrupt);
      }
    }
  }
  return {
    perPlayerLastTs: {},
    perPlayerLastPriority: {},
    perPlayerFlags,
  };
}

/**
 * Pure transition-driven AI emote evaluator.
 * Never mutates GameState. Compares prevState -> nextState plus deduplicating tracker
 * so ongoing conditions (such as low cash < $100) trigger once on entry rather than looping.
 */
export function evaluateAIEmoteReactions(
  prevState: GameState | null,
  nextState: GameState,
  tracker: AIEmoteTracker,
  now = Date.now()
): AIEmoteReaction[] {
  const candidates: AIEmoteReaction[] = [];
  const prevMovesLen = prevState?.moveLog.length ?? 0;
  const newMoves = nextState.moveLog.slice(prevMovesLen);
  const prevTxLen = prevState?.transactions?.length ?? 0;
  const newTx = (nextState.transactions ?? []).slice(prevTxLen);
  const prevTradeIds = new Set(prevState?.tradeHistory?.map((trade) => trade.id));
  const newTradeEvents = (nextState.tradeHistory ?? []).filter((trade) => !prevTradeIds.has(trade.id));

  for (const player of nextState.players) {
    if (!player.isAI) continue;

    const prevPlayer = prevState?.players.find((p) => p.id === player.id) ?? null;
    const prevFlags: AIPlayerFlags =
      tracker.perPlayerFlags[player.id] ??
      (prevPlayer
        ? buildFlags(prevState!, prevPlayer, prevPlayer.isBankrupt)
        : buildFlags(nextState, player, player.isBankrupt));

    const inDebtNow = isPlayerInDebt(nextState, player);
    const mortgagedNow = countMortgagedProperties(nextState, player.id);
    const inCriticalCashNow = !inDebtNow && !player.isBankrupt && player.money >= 0 && player.money < 100;

    let best: { emoji: string; priority: number; reason: string } | null = null;
    const consider = (emoji: string, priority: number, reason: string) => {
      if (!best || priority > best.priority) {
        best = { emoji, priority, reason };
      }
    };

    // 1. Financial distress & lifecycle priorities (highest)
    if (player.isBankrupt && !prevFlags.bankruptReacted) {
      consider('💀', 100, 'bankrupt');
    } else if (!player.isBankrupt) {
      if (inDebtNow && !prevFlags.inDebt) {
        consider('😭', 90, 'entered_debt');
      } else if (mortgagedNow > prevFlags.mortgagedCount) {
        consider('😭', 82, 'mortgaged_under_pressure');
      } else if (inCriticalCashNow && !prevFlags.inCriticalCash) {
        consider('😭', 75, 'low_cash_under_100');
      } else if ((prevFlags.inDebt || prevFlags.inCriticalCash) && !inDebtNow && player.money >= 150) {
        consider(
          pickPersonalityEmoji(player, ['🥳', '🤑', '😅'], nextState.turn),
          65,
          'financial_recovery'
        );
      }

      // 2. Jail state transitions
      if (player.inJail && !prevFlags.inJail) {
        consider(
          pickPersonalityEmoji(player, ['😱', '🤦', '😡'], nextState.turn),
          58,
          'sent_to_jail'
        );
      } else if (!player.inJail && prevFlags.inJail && nextState.gotOutOfJailWithDoubles) {
        consider(
          pickPersonalityEmoji(player, ['🥳', '😎'], nextState.turn),
          56,
          'escaped_jail_doubles'
        );
      }

      // 3. Financial transactions in this step (rent, cards)
      for (const tx of newTx) {
        if (tx.from === player.id && tx.reason === 'rent') {
          const preCash = prevPlayer?.money ?? player.money + tx.actualAmount;
          if (tx.actualAmount >= 120 || (preCash > 0 && tx.actualAmount >= preCash * 0.25)) {
            consider(
              pickPersonalityEmoji(player, ['😡', '💸', '🫠'], tx.turn),
              54,
              'paid_high_rent'
            );
          }
        } else if (tx.to === player.id && tx.reason === 'rent' && tx.actualAmount >= 100) {
          consider(
            pickPersonalityEmoji(player, ['🤑', '😏', '😎'], tx.turn),
            52,
            'collected_high_rent'
          );
        } else if (tx.to === player.id && tx.reason === 'card_reward' && tx.actualAmount >= 100) {
          consider(
            pickPersonalityEmoji(player, ['🥳', '🤑'], tx.turn),
            48,
            'card_reward'
          );
        } else if (tx.from === player.id && tx.reason === 'card_penalty' && tx.actualAmount >= 100) {
          consider(
            pickPersonalityEmoji(player, ['🤦', '😅'], tx.turn),
            48,
            'card_penalty'
          );
        }
      }

      // 4. Move log actions (property purchases, doubles)
      for (const mv of newMoves) {
        if (mv.playerId !== player.id) continue;
        if (mv.action === PlayerAction.BUY_PROPERTY) {
          const propId = typeof mv.data?.propertyId === 'string' ? mv.data.propertyId : '';
          const prop = nextState.board.find((p) => p.id === propId);
          if (prop && (hasCompletedColorSet(nextState, player.id, prop.id) || prop.price >= 260)) {
            consider(
              pickPersonalityEmoji(player, ['😎', '🔥', '🤑'], mv.turn),
              52,
              'major_property_acquisition'
            );
          }
        }
      }

      if (
        nextState.diceRoll?.isDouble &&
        nextState.doublesCount >= 2 &&
        nextState.players[nextState.currentPlayerIndex]?.id === player.id &&
        nextState.turn === prevState?.turn &&
        nextState.doublesCount > (prevState?.doublesCount ?? 0)
      ) {
        consider(
          pickPersonalityEmoji(player, ['🔥', '😎'], nextState.doublesCount),
          50,
          'doubles_streak'
        );
      }

      // 5. Auction victory
      if (
        nextState.lastAuctionResult &&
        nextState.lastAuctionResult.id !== prevState?.lastAuctionResult?.id &&
        nextState.lastAuctionResult.winnerId === player.id
      ) {
        consider(
          pickPersonalityEmoji(player, ['🥳', '😎'], nextState.turn),
          52,
          'auction_win'
        );
      }

      // 6. Trade acceptance / rejection
      for (const tr of newTradeEvents) {
        if (tr.fromPlayerId !== player.id && tr.toPlayerId !== player.id) continue;
        if (tr.status === 'accepted') {
          consider(
            pickPersonalityEmoji(player, ['🤝', '🥳'], nextState.turn),
            51,
            'trade_accepted'
          );
        } else if (tr.status === 'rejected' && tr.toPlayerId === player.id) {
          consider(
            pickPersonalityEmoji(player, ['🙅', '😏'], nextState.turn),
            49,
            'trade_rejected'
          );
        }
      }
    }

    // Always advance snapshot flags so conditions never continuously re-trigger across renders
    tracker.perPlayerFlags[player.id] = {
      inCriticalCash: inCriticalCashNow,
      inDebt: inDebtNow,
      mortgagedCount: mortgagedNow,
      inJail: player.inJail,
      bankruptReacted: prevFlags.bankruptReacted || player.isBankrupt,
    };

    if (!best) continue;
    const picked = best as { emoji: string; priority: number; reason: string };

    const lastTs = tracker.perPlayerLastTs[player.id] ?? 0;
    const lastPriority = tracker.perPlayerLastPriority[player.id] ?? 0;
    const elapsed = now - lastTs;
    const canSupersede =
      picked.priority >= 75 &&
      picked.priority > lastPriority &&
      elapsed >= CRITICAL_SUPERSEDE_MIN_GAP_MS;

    if (lastTs > 0 && elapsed < STANDARD_AI_EMOTE_COOLDOWN_MS && !canSupersede) {
      continue;
    }

    tracker.perPlayerLastTs[player.id] = now;
    tracker.perPlayerLastPriority[player.id] = picked.priority;
    candidates.push({
      playerId: player.id,
      playerName: player.name,
      emoji: picked.emoji,
      ts: now,
      priority: picked.priority,
      reason: picked.reason,
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates.slice(0, MAX_AI_EMOTES_PER_BATCH);
}
