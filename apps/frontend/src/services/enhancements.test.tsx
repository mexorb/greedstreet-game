// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('lucide-react')>();
  return actual;
});
import { MemoryRouter } from 'react-router-dom';
import {
  AIDifficulty,
  DEFAULT_RULES_CONFIG,
  GamePhase,
  HUMAN_EMOTES,
  PlayerAction,
  createInitialGameState,
  getEmoteAnimationClass,
  type GameState,
  type Player,
} from '@monopoly/shared';
import {
  Board,
  COUNTRY_LANDMARK_ART_MAP,
  PlaceCornerGraphic,
} from '@monopoly/ui-components';
import { Layout } from '../components/shared/Layout';
import { Play } from '../pages/Play';
import { Settings } from '../pages/Settings';
import {
  AIEmoteTracker,
  createAIEmoteTracker,
  evaluateAIEmoteReactions,
} from './emotes';
import {
  compressAvatarFile,
  detectAvatarMagicBytes,
  getStoredAvatar,
} from './avatar';
import {
  MAX_AVATAR_DATA_CHARS,
  parseAndValidateRoomEnvelope,
} from './roomProtocol';

// Minimal valid 1x1 GIF89a binary bytes
const TINY_GIF_BYTES = new Uint8Array([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00, 0x00,
  0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0x21, 0xf9, 0x04, 0x01, 0x00, 0x00, 0x00,
  0x00, 0x2c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02,
  0x44, 0x01, 0x00, 0x3b,
]);

function makePlayer(id: string, name: string, color: string, isAI: boolean, aiDifficulty?: AIDifficulty): Player {
  return {
    id,
    name,
    color,
    money: 1500,
    position: 0,
    properties: [],
    inJail: false,
    jailTurns: 0,
    getOutOfJailFreeCards: 0,
    isBankrupt: false,
    isAI,
    aiDifficulty,
    netWorth: 1500,
  };
}

function makeTestState(): GameState {
  const base = createInitialGameState(
    'test-enhance-game',
    undefined,
    [
      makePlayer('p-human', 'Human', '#10B981', false),
      makePlayer('p-bot-1', 'Bot Alpha', '#EF4444', true, AIDifficulty.MEDIUM),
      makePlayer('p-bot-2', 'Bot Beta', '#3B82F6', true, AIDifficulty.HARD),
    ],
    { ...DEFAULT_RULES_CONFIG, boardEdition: 'indian' }
  );
  return {
    ...base,
    phase: GamePhase.PLAYING,
  };
}

describe('GREEDSTREET Complete UI, Emote, Menu, Artwork & GIF Enhancements', () => {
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

  it('audits updated landmark artwork mappings and renders edge-aware upright SVGs cleanly', () => {
    expect(Object.keys(COUNTRY_LANDMARK_ART_MAP)).toHaveLength(132);
    expect(COUNTRY_LANDMARK_ART_MAP['france:8'].id).toBe('france-petite-france');
    expect(COUNTRY_LANDMARK_ART_MAP['france:19'].id).toBe('france-place-comedie');
    expect(COUNTRY_LANDMARK_ART_MAP['usa:23'].id).toBe('usa-hollywood-sign');
    expect(COUNTRY_LANDMARK_ART_MAP['japan:6'].id).toBe('japan-toshogu-shrine');
    expect(COUNTRY_LANDMARK_ART_MAP['indian:34'].id).toBe('indian-marina-beach');

    const streetProp = makeTestState().board.find((p) => p.boardPosition === 34)!;
    for (const edge of ['bottom', 'left', 'top', 'right'] as const) {
      const { container } = render(
        <PlaceCornerGraphic property={streetProp} boardEdition="indian" edge={edge} />
      );
      const svg = container.querySelector('svg.tile-corner-place-art');
      expect(svg).not.toBeNull();
      expect(svg?.classList.contains(`landmark-edge-${edge}`)).toBe(true);
      expect(svg?.getAttribute('data-landmark-edge')).toBe(edge);
    }

    // Legacy city edition preserved without crashing
    const { container: legacyContainer } = render(
      <PlaceCornerGraphic
        property={{ ...streetProp, name: 'MAYFAIR', landmark: 'Mayfair' }}
        boardEdition="london"
        edge="right"
      />
    );
    const legacySvg = legacyContainer.querySelector('svg.tile-corner-place-art');
    expect(legacySvg?.classList.contains('landmark-edge-right')).toBe(true);
  });

  it('marks long tile names with compact typography modifier so words never split mid-word', () => {
    const state = makeTestState();
    const { container } = render(
      <Board
        gameState={state}
        currentPlayer={state.players[0]}
        onPropertyClick={() => {}}
      />
    );
    const tileNames = Array.from(container.querySelectorAll('.tile-name'));
    const darjeeling = tileNames.find((el) => el.textContent === 'DARJEELING');
    const chennaiCentral = tileNames.find((el) => el.textContent === 'CHENNAI CENTRAL');
    const goa = tileNames.find((el) => el.textContent === 'GOA');

    expect(darjeeling?.classList.contains('is-long-name')).toBe(true);
    expect(chennaiCentral?.classList.contains('is-long-name')).toBe(true);
    expect(goa?.classList.contains('is-long-name')).toBe(false);
  });

  it('removes duplicate PLAY NOW button on /play header while preserving it on / Home', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/play']}>
        <Layout>
          <div>Start Game Body</div>
        </Layout>
      </MemoryRouter>
    );
    expect(screen.queryAllByRole('link', { name: /PLAY NOW/i })).toHaveLength(0);
    unmount();

    render(
      <MemoryRouter initialEntries={['/']}>
        <Layout>
          <div>Home Body</div>
        </Layout>
      </MemoryRouter>
    );
    expect(screen.queryAllByRole('link', { name: /PLAY NOW/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('collapses Step 2 • Board Theme / Edition by default and toggles via accessible accordion', () => {
    render(
      <MemoryRouter initialEntries={['/play']}>
        <Play />
      </MemoryRouter>
    );

    const trigger = screen.getByRole('button', { name: /Step 2 • Board Theme \/ Edition/i });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(document.getElementById('step2-edition-panel')).toBeNull();

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const panel = document.getElementById('step2-edition-panel');
    expect(panel).not.toBeNull();
    const country = screen.getByRole('button', { name: 'Country Editions' });
    const city = screen.getByRole('button', { name: 'City Editions' });
    const classic = screen.getByRole('button', { name: 'Classic Edition' });
    expect(country).toHaveAttribute('aria-expanded', 'true');
    expect(city).toHaveAttribute('aria-expanded', 'false');
    expect(classic).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Default')).toBeInTheDocument();
    fireEvent.click(city);
    fireEvent.click(classic);
    fireEvent.click(screen.getByRole('button', { name: /^🇬🇧 London\b/i }));
    expect(country).toHaveAttribute('aria-expanded', 'true');
    expect(city).toHaveAttribute('aria-expanded', 'true');
    expect(classic).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(document.getElementById('step2-edition-panel')).toBeNull();
    fireEvent.click(trigger);
    expect(screen.getByRole('button', { name: /^🇬🇧 London\b/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('provides all 20 human emotes with categorized animations and renders live pawn bubbles', () => {
    expect(HUMAN_EMOTES).toHaveLength(20);
    const expectedEmojis = [
      '😂', '🤣', '💀', '🤦', '😭', '😎', '😡', '🤔', '👀', '🔥',
      '👏', '🥳', '💸', '🤑', '🤝', '🫠', '😱', '😏', '😅', '🙅',
    ];
    for (const em of expectedEmojis) {
      expect(HUMAN_EMOTES.some((item) => item.emoji === em)).toBe(true);
      expect(getEmoteAnimationClass(em)).toMatch(/^gs-emote-(bounce|wobble|shake|float)$/);
    }

    const state = makeTestState();
    const botId = state.players[1].id;
    const { container } = render(
      <Board
        gameState={state}
        currentPlayer={state.players[0]}
        onPropertyClick={() => {}}
        activeEmotes={{ [botId]: { emoji: '😭', ts: 9999 } }}
      />
    );
    const bubble = container.querySelector(`[data-testid="pawn-emote-${botId}"]`);
    expect(bubble).not.toBeNull();
    expect(bubble?.textContent).toBe('😭');
    expect(bubble?.classList.contains('gs-emote-pill')).toBe(true);
    expect(bubble?.classList.contains('gs-emote-shake')).toBe(true);
  });

  it('evaluates AI context-aware emotes accurately, enforces priorities, and never spams low cash', () => {
    const s0 = makeTestState();
    const tracker: AIEmoteTracker = createAIEmoteTracker(s0);
    const botA = s0.players[1];

    // 1. Entering critical low cash (< $100) triggers crying 😭 once
    const sLowCash: GameState = {
      ...s0,
      players: s0.players.map((p) => (p.id === botA.id ? { ...p, money: 75 } : p)),
    };
    const rLow = evaluateAIEmoteReactions(s0, sLowCash, tracker, 10_000);
    expect(rLow).toHaveLength(1);
    expect(rLow[0].playerId).toBe(botA.id);
    expect(rLow[0].emoji).toBe('😭');
    expect(rLow[0].reason).toBe('low_cash_under_100');

    // 2. Staying below $100 across subsequent turns even well past cooldown must NOT spam 😭
    const sStillLow: GameState = {
      ...sLowCash,
      turn: 5,
      players: sLowCash.players.map((p) => (p.id === botA.id ? { ...p, money: 60 } : p)),
    };
    const rStillLow = evaluateAIEmoteReactions(sLowCash, sStillLow, tracker, 30_000);
    expect(rStillLow).toHaveLength(0);

    // 3. Recovery to >= $150 triggers celebratory reaction
    const sRecovered: GameState = {
      ...sStillLow,
      turn: 6,
      players: sStillLow.players.map((p) => (p.id === botA.id ? { ...p, money: 220 } : p)),
    };
    const rRecovered = evaluateAIEmoteReactions(sStillLow, sRecovered, tracker, 45_000);
    expect(rRecovered).toHaveLength(1);
    expect(['🥳', '🤑', '😅']).toContain(rRecovered[0].emoji);

    // 4. Higher-priority bankruptcy supersedes cooldown and never repeats once bankrupt
    const sBankrupt: GameState = {
      ...sRecovered,
      turn: 7,
      players: sRecovered.players.map((p) =>
        p.id === botA.id ? { ...p, money: 0, isBankrupt: true } : p
      ),
    };
    const rBankrupt = evaluateAIEmoteReactions(sRecovered, sBankrupt, tracker, 47_000);
    expect(rBankrupt).toHaveLength(1);
    expect(rBankrupt[0].emoji).toBe('💀');

    const rAfterBankrupt = evaluateAIEmoteReactions(sBankrupt, sBankrupt, tracker, 80_000);
    expect(rAfterBankrupt).toHaveLength(0);

    // 5. High-value property purchase reaction works cleanly without mutating state
    const botB = s0.players[2];
    const mumbai = s0.board.find((p) => p.boardPosition === 39)!;
    const sBuy: GameState = {
      ...s0,
      turn: 3,
      board: s0.board.map((p) => (p.id === mumbai.id ? { ...p, ownerId: botB.id } : p)),
      moveLog: [
        {
          id: 'mv-buy-1',
          playerId: botB.id,
          turn: 3,
          phase: GamePhase.PLAYING,
          action: PlayerAction.BUY_PROPERTY,
          data: { propertyId: mumbai.id },
          timestamp: 50_000,
        },
      ],
    };
    const rBuy = evaluateAIEmoteReactions(s0, sBuy, tracker, 50_000);
    expect(rBuy.some((r) => r.playerId === botB.id && ['😎', '🔥', '🤑'].includes(r.emoji))).toBe(true);
    expect(s0.board.find((p) => p.id === mumbai.id)?.ownerId).toBeNull();
  });

  it('validates GIF magic bytes, preserves animated GIF data URL without canvas flattening, and enforces room limits', async () => {
    expect(detectAvatarMagicBytes(TINY_GIF_BYTES)).toBe('gif');
    expect(detectAvatarMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('png');
    expect(detectAvatarMagicBytes(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull(); // EXE spoof rejected

    const originalImage = globalThis.Image;
    class MockImage {
      naturalWidth = 64;
      naturalHeight = 64;
      width = 64;
      height = 64;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    Object.defineProperty(globalThis, 'Image', { value: MockImage, configurable: true });

    try {
      const gifFile = new File([TINY_GIF_BYTES], 'funny.gif', { type: 'image/gif' });
      const dataUrl = await compressAvatarFile(gifFile);
      expect(dataUrl.startsWith('data:image/gif;base64,')).toBe(true);
      expect(dataUrl.startsWith('blob:')).toBe(false);

      // Spoofed executable disguised as .gif fails cleanly
      const fakeGif = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x01, 0x02])], 'malware.gif', {
        type: 'image/gif',
      });
      await expect(compressAvatarFile(fakeGif)).rejects.toThrow(/Unsupported or corrupt image file/i);

      // Reject > 5MB file
      const hugeBuf = new Uint8Array(5 * 1024 * 1024 + 10);
      hugeBuf.set(TINY_GIF_BYTES, 0);
      const hugeFile = new File([hugeBuf], 'huge.gif', { type: 'image/gif' });
      await expect(compressAvatarFile(hugeFile)).rejects.toThrow(/5 MB/i);

      // Room protocol accepts animated GIF within budget and rejects blob: URLs
      const okEnv = parseAndValidateRoomEnvelope(
        JSON.stringify({
          id: 'gif-sync-1',
          sender: 'c1',
          payload: {
            type: 'AVATAR_SYNC',
            senderClientId: 'c1',
            playerId: 'p1',
            avatarVersion: 2,
            avatarUrl: dataUrl,
          },
        })
      );
      expect(okEnv).not.toBeNull();

      const blobEnv = parseAndValidateRoomEnvelope(
        JSON.stringify({
          id: 'gif-blob-bad',
          sender: 'c1',
          payload: {
            type: 'AVATAR_SYNC',
            senderClientId: 'c1',
            playerId: 'p1',
            avatarVersion: 3,
            avatarUrl: 'blob:https://example.com/123',
          },
        })
      );
      expect(blobEnv).toBeNull();
      expect(MAX_AVATAR_DATA_CHARS).toBeGreaterThanOrEqual(700_000);

      // Settings upload preview -> confirm flow preserves data:image/gif
      render(
        <MemoryRouter>
          <Settings />
        </MemoryRouter>
      );
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      expect(input).not.toBeNull();
      fireEvent.change(input, { target: { files: [gifFile] } });

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Confirm Avatar/i })).toBeInTheDocument();
      });
      expect(getStoredAvatar()).toBeNull(); // not saved until confirmed

      fireEvent.click(screen.getByRole('button', { name: /Confirm Avatar/i }));
      expect(getStoredAvatar()?.startsWith('data:image/gif;base64,')).toBe(true);
    } finally {
      Object.defineProperty(globalThis, 'Image', { value: originalImage, configurable: true });
    }
  });
});
