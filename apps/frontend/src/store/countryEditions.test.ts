import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import {
  WORLD_EDITIONS,
  STANDARD_BOARD,
  DEFAULT_RULES_CONFIG,
  PropertyType,
  getBoardForEdition,
  createInitialGameState,
  type BoardEdition,
} from '@greedstreet/shared';
import {
  GameEngine,
  serializeGameState,
  deserializeGameState,
} from '@greedstreet/game-engine';
import {
  Board,
  BOARD_THEMES,
  COUNTRY_EDITION_IDS,
  COUNTRY_LANDMARK_ART_MAP,
  PlaceCornerGraphic,
  STREET_BOARD_POSITIONS,
  resolveCountryLandmarkKey,
} from '@greedstreet/ui-components';
import { useGameStore } from './gameStore';
import {
  TAB_CLIENT_ID,
  closeRoomChannel,
  markRoomHost,
  openRoomChannel,
} from '../services/friendLobby';

describe('Country Editions & Data-Driven Landmark Artwork', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
    };
    Object.defineProperty(window, 'localStorage', { value: mockStorage, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: mockStorage, configurable: true });
  });

  it('validates all 12 editions have 40 properly ordered spaces, preserved economy, and multi-city content', () => {
    expect(WORLD_EDITIONS).toHaveLength(12);
    expect(WORLD_EDITIONS.some((e) => e.id === 'indian' && e.category === 'country')).toBe(true);
    for (const id of ['usa', 'uk', 'japan', 'uae', 'france'] as const) {
      expect(WORLD_EDITIONS.some((e) => e.id === id && e.category === 'country')).toBe(true);
    }
    for (const id of ['london', 'tokyo', 'newyork', 'dubai', 'paris'] as const) {
      expect(WORLD_EDITIONS.some((e) => e.id === id && e.category === 'city')).toBe(true);
    }

    for (const ed of WORLD_EDITIONS) {
      const board = getBoardForEdition(ed.id);
      expect(board).toHaveLength(40);
      const positions = board.map((s) => s.position);
      expect(new Set(positions).size).toBe(40);
      expect(positions).toEqual(Array.from({ length: 40 }, (_, i) => i));

      board.forEach((space, idx) => {
        const base = STANDARD_BOARD[idx];
        expect(space.type).toBe(base.type);
        expect(space.group).toBe(base.group);
        expect(space.price).toBe(base.price);
        expect(space.rent).toEqual(base.rent);
        expect(space.houseCost).toBe(base.houseCost);
      });
    }

    // Verify multi-city distinct streets on India & 5 new country editions
    for (const cid of COUNTRY_EDITION_IDS) {
      const board = getBoardForEdition(cid);
      const streets = board.filter((s) => s.type === PropertyType.STREET);
      expect(streets).toHaveLength(22);
      const names = new Set(streets.map((s) => s.name));
      expect(names.size).toBe(22);
      for (const st of streets) {
        expect(typeof st.landmark).toBe('string');
        expect((st.landmark ?? '').trim().length).toBeGreaterThan(2);
      }
    }

    // Verify preserved existing city editions unchanged (sample checks)
    expect(getBoardForEdition('london').some((s) => s.name === 'MAYFAIR')).toBe(true);
    expect(getBoardForEdition('tokyo').some((s) => s.name === 'GINZA')).toBe(true);
    expect(getBoardForEdition('newyork').some((s) => s.name === 'FIFTH AVENUE')).toBe(true);
    expect(getBoardForEdition('dubai').some((s) => s.name === 'BURJ KHALIFA')).toBe(true);
    expect(getBoardForEdition('paris').some((s) => s.name === 'TOUR EIFFEL')).toBe(true);
  });

  it('defaults new games to India (indian), honors explicit selection, and preserves saved/multiplayer editions', async () => {
    expect(DEFAULT_RULES_CONFIG.boardEdition).toBe('indian');

    // New game without explicit override selects India ('indian')
    await useGameStore.getState().startLocalGame([
      { name: 'Host', isAI: false },
      { name: 'Bot', isAI: true },
    ]);
    const defaultState = useGameStore.getState().gameState!;
    expect(defaultState.rulesConfig.boardEdition).toBe('indian');
    expect(defaultState.board.some((p) => p.name === 'SRINAGAR')).toBe(true);
    expect(defaultState.board.some((p) => p.name === 'MUMBAI')).toBe(true);

    // Explicit country edition selection (e.g. 'japan')
    await useGameStore.getState().startLocalGame(
      [
        { name: 'Host', isAI: false },
        { name: 'Bot', isAI: true },
      ],
      { boardEdition: 'japan' }
    );
    const japanState = useGameStore.getState().gameState!;
    expect(japanState.rulesConfig.boardEdition).toBe('japan');
    expect(japanState.board.some((p) => p.name === 'KYOTO' && p.landmark === 'Kinkaku-ji')).toBe(true);
    expect(japanState.board.some((p) => p.name === 'TOKYO' && p.landmark === 'Tokyo Tower')).toBe(true);
    // Chance & Community Chest card destinations match the chosen edition (no NEON PLAZA / GREEDSTREET leak)
    expect(japanState.chanceDeck.find((c) => c.id === 'chance-c3')?.text).toBe(`Advance to ${japanState.board[11].name}`);
    expect(japanState.chanceDeck.find((c) => c.id === 'chance-c14')?.text).toBe('Take a walk on TOKYO');
    expect(japanState.chanceDeck.some((c) => /NEON PLAZA|GREEDSTREET/i.test(c.text))).toBe(false);

    // Serialization preserves boardEdition, property landmarks, and localized card text
    const roundTripped = deserializeGameState(serializeGameState(japanState));
    expect(roundTripped.rulesConfig.boardEdition).toBe('japan');
    expect(roundTripped.board[39].landmark).toBe('Tokyo Tower');
    expect(roundTripped.chanceDeck.find((c) => c.id === 'chance-c14')?.text).toBe('Take a walk on TOKYO');

    // Older saved game without boardEdition field (or explicit 'london') is NOT overwritten to 'indian'
    const legacyLondon = createInitialGameState(
      'legacy-save-1',
      undefined,
      japanState.players,
      { ...DEFAULT_RULES_CONFIG, boardEdition: 'london' }
    );
    const serializedLegacy = serializeGameState(legacyLondon);
    delete serializedLegacy.rules.boardEdition;
    const restoredLegacy = deserializeGameState(serializedLegacy);
    expect(restoredLegacy.rulesConfig.boardEdition).toBeUndefined();
    expect(restoredLegacy.board.some((p) => p.name === 'MAYFAIR')).toBe(true);

    // Multiplayer peer receives synced country edition cleanly
    useGameStore.getState().leaveGame();
    markRoomHost('RMCNTRY', false);
    const unsub = openRoomChannel('RMCNTRY', () => {}, { isHost: false });
    const frenchBoard = createInitialGameState(
      'mp-france-1',
      undefined,
      japanState.players.map((p, i) => ({
        ...p,
        clientId: i === 0 ? 'host-peer' : TAB_CLIENT_ID,
      })),
      { ...DEFAULT_RULES_CONFIG, boardEdition: 'france' }
    );
    frenchBoard.hostClientId = 'host-peer';
    frenchBoard.stateVersion = 1;
    useGameStore.getState().applyRemoteGameState(frenchBoard, 'host-peer');
    expect(useGameStore.getState().gameState!.rulesConfig.boardEdition).toBe('france');
    expect(useGameStore.getState().gameState!.board[39].name).toBe('PARIS');
    unsub();
    closeRoomChannel('RMCNTRY');

    // Keep unused imports exercised cleanly
    const engine = new GameEngine(roundTripped);
    expect(engine.getState().rulesConfig.boardEdition).toBe('japan');
  });

  it('resolves all 132 country street properties deterministically without affecting city/classic editions or special tiles', () => {
    const seenLandmarkIds = new Set<string>();

    for (const cid of COUNTRY_EDITION_IDS) {
      const board = getBoardForEdition(cid);
      for (const pos of STREET_BOARD_POSITIONS) {
        const space = board[pos];
        const key = resolveCountryLandmarkKey(cid, {
          boardPosition: space.position,
          type: space.type,
        });

        expect(key).toBe(`${cid}:${pos}`);
        const entry = COUNTRY_LANDMARK_ART_MAP[key!];
        expect(entry).toBeDefined();
        expect(seenLandmarkIds.has(entry.id)).toBe(false);
        seenLandmarkIds.add(entry.id);

        const { container } = render(
          React.createElement(PlaceCornerGraphic, {
            property: {
              id: `${cid}-${pos}`,
              boardPosition: space.position,
              name: space.name,
              landmark: space.landmark,
              type: space.type,
              group: space.group,
              price: space.price,
              mortgageValue: Math.floor(space.price / 2),
              rent: space.rent,
              houseCost: space.houseCost ?? 0,
              ownerId: null,
              houses: 0,
              isMortgaged: false,
            },
            boardEdition: cid,
          })
        );
        const svg = container.querySelector('svg.tile-corner-place-art');
        expect(svg).not.toBeNull();
        expect(svg?.getAttribute('data-landmark-id')).toBe(entry.id);
      }

      // Special, Railroad, and Utility tiles must never receive street landmark artwork
      for (const nonStreetPos of [0, 2, 4, 5, 7, 10, 12, 15, 17, 20, 22, 25, 28, 30, 33, 35, 36, 38]) {
        const nonStreet = board[nonStreetPos];
        expect(
          resolveCountryLandmarkKey(cid, {
            boardPosition: nonStreet.position,
            type: nonStreet.type,
          })
        ).toBeNull();
        const { container } = render(
          React.createElement(PlaceCornerGraphic, {
            property: {
              id: `${cid}-${nonStreetPos}`,
              boardPosition: nonStreet.position,
              name: nonStreet.name,
              landmark: nonStreet.landmark,
              type: nonStreet.type,
              group: nonStreet.group,
              price: nonStreet.price,
              mortgageValue: 0,
              rent: nonStreet.rent,
              houseCost: 0,
              ownerId: null,
              houses: 0,
              isMortgaged: false,
            },
            boardEdition: cid,
          })
        );
        expect(container.querySelector('svg')).toBeNull();
      }
    }

    expect(seenLandmarkIds.size).toBe(132);

    // The country resolver ignores City and Classic. Only Classic uses legacy artwork.
    for (const nonCountryEdition of ['classic', 'london', 'tokyo', 'newyork', 'dubai', 'paris'] as BoardEdition[]) {
      const board = getBoardForEdition(nonCountryEdition);
      const street = board[39];
      expect(
        resolveCountryLandmarkKey(nonCountryEdition, {
          boardPosition: street.position,
          type: street.type,
        })
      ).toBeNull();
      const { container } = render(
        React.createElement(PlaceCornerGraphic, {
          property: {
            id: `${nonCountryEdition}-39`,
            boardPosition: street.position,
            name: street.name,
            type: street.type,
            group: street.group,
            price: street.price,
            mortgageValue: 200,
            rent: street.rent,
            houseCost: 200,
            ownerId: null,
            houses: 0,
            isMortgaged: false,
          },
          boardEdition: nonCountryEdition,
        })
      );
      const svg = container.querySelector('svg.tile-corner-place-art');
      expect(svg).not.toBeNull();
      expect(svg?.getAttribute('data-landmark-id')).toBe(nonCountryEdition === 'classic' ? null : `${nonCountryEdition}-39`);
    }
  });

  it('renders distinct silhouettes for each City street with the correct edge anchoring', () => {
    const paths = new Set<string>();
    for (const { id } of WORLD_EDITIONS.filter((edition) => edition.category === 'city')) {
      const { board } = createInitialGameState(`city-${id}`, undefined, [], { ...DEFAULT_RULES_CONFIG, boardEdition: id });
      const { unmount, container } = render(React.createElement(React.Fragment, null,
        ...board.map((property) => React.createElement(PlaceCornerGraphic, {
          key: property.id,
          property,
          boardEdition: id,
          edge: property.boardPosition < 10 ? 'bottom' : property.boardPosition < 20 ? 'left' : property.boardPosition < 30 ? 'top' : 'right',
        })),
      ));
      const art = [...container.querySelectorAll('svg[data-landmark-id]')];
      expect(art).toHaveLength(22);
      expect(new Set(art.map((svg) => svg.getAttribute('data-landmark-edge'))).size).toBe(4);
      for (const svg of art) paths.add(svg.querySelector('path')?.getAttribute('d') ?? '');
      unmount();
    }
    expect(paths.size).toBe(110);
    expect(paths.has('')).toBe(false);
  });

  it('renders Board tiles cleanly across light and dark board themes with readable names and landmark SVGs', () => {
    const base = createInitialGameState(
      'theme-board-test',
      undefined,
      [
        {
          id: 'p1',
          name: 'Tester',
          money: 1500,
          position: 0,
          properties: [],
          inJail: false,
          jailTurns: 0,
          getOutOfJailFreeCards: 0,
          isBankrupt: false,
          isAI: false,
          color: '#10b981',
          netWorth: 1500,
        },
      ],
      { ...DEFAULT_RULES_CONFIG, boardEdition: 'usa' }
    );

    const lightAndDarkThemes = BOARD_THEMES.filter((t) =>
      ['mint-classic', 'sakura-pastel', 'midnight-glass', 'obsidian-gold'].includes(t.id)
    );
    expect(lightAndDarkThemes.length).toBeGreaterThanOrEqual(4);

    for (const theme of lightAndDarkThemes) {
      const { container } = render(
        React.createElement(Board, {
          gameState: base,
          currentPlayer: base.players[0],
          onPropertyClick: vi.fn(),
          boardTheme: theme.id,
        })
      );
      expect(container.querySelectorAll('svg.tile-corner-place-art')).toHaveLength(22);
      expect(container.textContent).toContain('SAN FRANCISCO');
      expect(container.textContent).toContain('NEW YORK CITY');
    }
  });
});
