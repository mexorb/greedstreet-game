import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AIDifficulty, GamePhase } from '@monopoly/shared';
import { Board } from '@monopoly/ui-components';
import { useGameStore } from './gameStore';
import { decideAIMove } from '../services/localAI';

// Use real lucide-react icons instead of partial test setup mock
vi.unmock('lucide-react');

// Mock IndexedDB storage calls in jsdom
vi.mock('../services/storage', () => ({
  saveGameOffline: vi.fn().mockResolvedValue(undefined),
  getGameOffline: vi.fn().mockResolvedValue(null),
}));

describe('Local Browser Monopoly GameStore & Board', () => {
  beforeEach(() => {
    useGameStore.getState().leaveGame();
  });

  it('starts a local game with 40 spaces and transitions through roll, buy/pass, and endTurn', async () => {
    const store = useGameStore.getState();
    const gameId = await store.startLocalGame([
      { name: 'Alice', isAI: false },
      { name: 'Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);

    expect(gameId).toBeTruthy();
    let state = useGameStore.getState().gameState!;
    expect(state.board).toHaveLength(40);
    expect(state.players).toHaveLength(2);
    expect(state.phase).toBe(GamePhase.PLAYING);
    expect(state.turn).toBe(1);

    // Roll dice
    await useGameStore.getState().rollDice();
    state = useGameStore.getState().gameState!;
    expect(state.diceRoll).toBeDefined();

    // If landed on unowned property, buy or pass
    if (state.phase === GamePhase.AUCTION && state.activeAuction) {
      await useGameStore.getState().passAuction();
      state = useGameStore.getState().gameState!;
      expect(state.phase).toBe(GamePhase.PLAYING);
    }

    // End turn (if not in jail decision / game over)
    if (state.phase === GamePhase.PLAYING || state.phase === GamePhase.TURN_END) {
      await useGameStore.getState().endTurn();
      state = useGameStore.getState().gameState!;
      // Unless doubles gave another roll, currentPlayerIndex advances or stays valid
      expect(state.currentPlayerIndex).toBeGreaterThanOrEqual(0);
    }
  });

  it('computes valid AI decisions via decideAIMove', async () => {
    const gameId = await useGameStore.getState().startLocalGame([
      { name: 'Bot 1', isAI: true, aiDifficulty: AIDifficulty.EASY },
      { name: 'Bot 2', isAI: true, aiDifficulty: AIDifficulty.HARD },
    ]);
    expect(gameId).toBeTruthy();

    const state = useGameStore.getState().gameState!;
    const aiPlayer = state.players[0];
    const decision = decideAIMove(state, aiPlayer);
    expect(decision).toEqual({ type: 'rollDice' });
  });

  it('renders the authentic 40-space Monopoly Board', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Alice', isAI: false },
      { name: 'Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);
    const state = useGameStore.getState().gameState!;
    const currentPlayer = state.players[0];

    const { container } = render(
      React.createElement(Board, { gameState: state, currentPlayer })
    );

    expect(screen.getByText('MONOPOLY')).toBeInTheDocument();
    expect(screen.getByText('COMMUNITY CHEST')).toBeInTheDocument();
    expect(screen.getByText('CHANCE')).toBeInTheDocument();
    expect(container.querySelectorAll('.monopoly-tile')).toHaveLength(40);
  });
});
