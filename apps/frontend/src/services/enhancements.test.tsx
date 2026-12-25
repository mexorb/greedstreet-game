// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('lucide-react')>();
  return actual;
});
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  AIDifficulty,
  DEFAULT_RULES_CONFIG,
  GAME_CONSTANTS,
  GamePhase,
  HUMAN_EMOTES,
  PlayerAction,
  createInitialGameState,
  getEmoteAnimationClass,
  getEmoteLiveVariant,
  type GameState,
  type Player,
} from '@greedstreet/shared';
import { GameEngine } from '@greedstreet/game-engine';
import { AuctionModal } from '../components/game/AuctionModal';
import {
  Board,
  COUNTRY_LANDMARK_ART_MAP,
  PlaceCornerGraphic,
} from '@greedstreet/ui-components';
import { Layout } from '../components/shared/Layout';
import { Game } from '../pages/Game';
import { Play } from '../pages/Play';
import { Settings } from '../pages/Settings';
import { useGameStore } from '../store/gameStore';
import {
  AIEmoteTracker,
  createAIEmoteTracker,
  evaluateAIEmoteReactions,
} from './emotes';
import { getStoredAvatar, getStoredAvatarVersion } from './avatar';
import { parseAndValidateRoomEnvelope } from './roomProtocol';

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

  it('renders minimal Single Play Hub header across routes without repetitive nav tabs', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/play']}>
        <Layout>
          <div>Start Game Body</div>
        </Layout>
      </MemoryRouter>
    );
    expect(screen.queryAllByRole('link', { name: /PLAY NOW/i })).toHaveLength(0);
    expect(screen.queryByRole('navigation', { name: /Primary navigation/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open settings/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open rule book/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Switch theme/i })).toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter initialEntries={['/']}>
        <Layout>
          <div>Home Body</div>
        </Layout>
      </MemoryRouter>
    );
    expect(screen.queryByRole('navigation', { name: /Primary navigation/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open settings/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open rule book/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Switch theme/i })).toBeInTheDocument();
  });

  it('resets auction endsAt on Start Auction & Bid and renders synced remaining seconds in AuctionModal', () => {
    const s0 = makeTestState();
    const targetProp = s0.board.find((p) => p.boardPosition === 39)!;
    const expiredLikeEndsAt = Date.now() + 5000;
    const auctionState: GameState = {
      ...s0,
      phase: GamePhase.AUCTION,
      activeAuction: {
        id: 'auc-timer-test',
        propertyId: targetProp.id,
        currentBid: 0,
        currentBidderId: null,
        isOpenBidding: false,
        bidders: s0.players.map((p) => p.id),
        passedPlayerIds: [],
        startedAt: Date.now() - 25000,
        endsAt: expiredLikeEndsAt,
        status: 'active',
      },
    };
    const engine = new GameEngine(auctionState);
    const afterStart = engine.applyMove({
      id: 'mv-start-auc',
      playerId: s0.players[0].id,
      turn: 1,
      phase: GamePhase.AUCTION,
      action: PlayerAction.START_AUCTION,
      data: {},
      timestamp: Date.now(),
    });
    const afterStartEndsAt = afterStart.activeAuction!.endsAt;
    expect(afterStartEndsAt).toBeGreaterThan(expiredLikeEndsAt);

    // Placing a bid refreshes endsAt so all players get a fair synchronized window
    const afterBid = engine.applyMove({
      id: 'mv-bid-auc',
      playerId: s0.players[1].id,
      turn: 1,
      phase: GamePhase.AUCTION,
      action: PlayerAction.AUCTION_BID,
      data: { auctionId: 'auc-timer-test', amount: 50 },
      timestamp: Date.now(),
    });
    expect(afterBid.activeAuction!.endsAt).toBeGreaterThanOrEqual(
      Date.now() + GAME_CONSTANTS.AUCTION_TIMEOUT_MS - 1500
    );

    // Reopening AuctionModal with 5s remaining displays ~5s instead of resetting to full timeout
    const midAuctionState: GameState = {
      ...engine.getState(),
      activeAuction: {
        ...engine.getState().activeAuction!,
        endsAt: Date.now() + 5_000,
      },
    };
    render(
      <AuctionModal
        open={true}
        gameState={midAuctionState}
        currentPlayer={midAuctionState.players[0]}
        localPlayerId={midAuctionState.players[0].id}
        activeAuction={midAuctionState.activeAuction!}
        auctionOpenBidding={true}
        auctionPassedPlayerIds={[]}
        isMyTurn={true}
        glassButtonClass=""
        onMinimize={() => {}}
        onBuyProperty={() => {}}
        onStartOpenAuction={() => {}}
        onAuctionBid={() => {}}
        onPassAuction={() => {}}
      />
    );
    const countdownText = screen.getByText(/\d+s left/i).textContent || '';
    const displayedSeconds = parseInt(countdownText, 10);
    expect(displayedSeconds).toBeLessThanOrEqual(6);
    expect(displayedSeconds).toBeGreaterThanOrEqual(4);
  });

  it('collapses Step 2 • Board Theme / Edition by default and toggles via accessible accordion', () => {
    render(
      <MemoryRouter initialEntries={['/play']}>
        <Play />
      </MemoryRouter>
    );

    const trigger = screen.getByRole('button', { name: /Step 2 • Board Edition/i });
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
    expect(bubble?.parentElement?.classList.contains('gs-live-cry')).toBe(true);
    expect(getEmoteLiveVariant('😂')).toBe('laugh');
    expect(getEmoteLiveVariant('😭')).toBe('cry');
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

  it('previews HTTPS avatars before applying, leaves settings unchanged on cancel, and versions reset', async () => {
    const url = 'https://example.com/avatar.gif';
    const avatarPacket = (avatarUrl: string) => parseAndValidateRoomEnvelope(JSON.stringify({
      id: 'avatar-update', sender: 'c1',
      payload: { type: 'AVATAR_SYNC', senderClientId: 'c1', playerId: 'p1', avatarVersion: 2, avatarUrl },
    }));
    expect(avatarPacket(url)).not.toBeNull();
    expect(avatarPacket('data:image/gif;base64,R0lGODlh')).toBeNull();
    expect(avatarPacket('blob:https://example.com/123')).toBeNull();

    render(<MemoryRouter><Settings /></MemoryRouter>);
    const input = screen.getByLabelText('Avatar image URL');
    const apply = screen.getByRole('button', { name: 'Apply Avatar' });
    expect(screen.queryByLabelText('Choose a profile image from this device')).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'http://example.com/avatar.gif' } });
    expect(screen.getByRole('alert')).toHaveTextContent('valid HTTPS');
    expect(apply).toBeDisabled();
    fireEvent.change(input, { target: { value: url } });
    fireEvent.error(screen.getByAltText('Avatar preview'));
    // Second error after retrying without no-referrer shows the alert
    fireEvent.error(screen.getByAltText('Avatar preview'));
    expect(screen.getByRole('alert')).toHaveTextContent('Use a supported image');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(getStoredAvatar()).toBeNull();
    fireEvent.change(input, { target: { value: url } });
    const image = screen.getByAltText('Avatar preview');
    Object.defineProperty(image, 'naturalWidth', { value: 64 });
    Object.defineProperty(image, 'naturalHeight', { value: 64 });
    Object.defineProperty(image, 'decode', { value: vi.fn().mockResolvedValue(undefined) });
    fireEvent.load(image);
    await waitFor(() => expect(apply).toBeEnabled());
    fireEvent.click(apply);
    expect(getStoredAvatar()).toBe(url);
    const version = getStoredAvatarVersion();
    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    expect(getStoredAvatar()).toBeNull();
    expect(getStoredAvatarVersion()).toBe(version + 1);
  });

  it('keeps manually opened property & deck cards open when another player plays their turn and updates payment notifications past 150 transactions', async () => {
    const gameId = await useGameStore.getState().startLocalGame([
      { name: 'Alice', isAI: false, color: '#10B981' },
      { name: 'Bob', isAI: false, color: '#F59E0B' },
    ]);
    const initial = useGameStore.getState().gameState!;
    const prop = initial.board.find((p) => p.boardPosition === 1)!;
    const seededTransactions = Array.from({ length: 150 }, (_, idx) => ({
      id: `old-tx-${idx}`,
      from: 'BANK' as const,
      to: initial.players[0].id,
      requestedAmount: 10,
      actualAmount: 10,
      debtCreated: 0,
      status: 'completed' as const,
      reason: 'go_salary' as const,
      description: 'Seeded',
      turn: 1,
      timestamp: 1000 + idx,
      completedAt: 1000 + idx,
    }));
    useGameStore.getState().applyRemoteGameState({
      ...initial,
      stateVersion: (initial.stateVersion ?? 0) + 1,
      transactions: seededTransactions,
    });

    render(
      <MemoryRouter initialEntries={[`/game/${gameId}`]}>
        <Routes>
          <Route path="/game/:gameId" element={<Game />} />
        </Routes>
      </MemoryRouter>
    );

    // Manually open a property card and a Chance card
    fireEvent.click(screen.getByText(prop.name).closest('button')!);
    expect(screen.getByText('TITLE DEED:')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Tap to flip Chance card'));
    expect(screen.getByRole('region', { name: 'Card description' })).toBeInTheDocument();

    // Another player (Bob) plays their turn, draws a Chance card, and pays Alice $50 (pushing transactions past 150 cap!)
    const sNow = useGameStore.getState().gameState!;
    const newTx = {
      id: 'tx-after-150',
      from: sNow.players[1].id,
      to: sNow.players[0].id,
      requestedAmount: 50,
      actualAmount: 50,
      debtCreated: 0,
      status: 'completed' as const,
      reason: 'card_penalty' as const,
      description: 'Chance: Elected Chairman of the Board — pay each player $50',
      turn: 2,
      timestamp: Date.now(),
      completedAt: Date.now(),
    };
    useGameStore.getState().applyRemoteGameState({
      ...sNow,
      stateVersion: (sNow.stateVersion ?? 0) + 1,
      turn: 2,
      currentPlayerIndex: 1,
      diceRoll: { die1: 1, die2: 2, total: 3, isDouble: false },
      chanceDiscard: [
        ...sNow.chanceDiscard,
        { id: 'c15', type: 'chance', text: 'Elected Chairman of the Board — pay each player $50', action: { type: 'payEachPlayer', amount: 50 } },
      ],
      transactions: [...sNow.transactions!.slice(1), newTx],
      players: sNow.players.map((p, idx) =>
        idx === 0 ? { ...p, money: p.money + 50 } : { ...p, money: p.money - 50 }
      ),
    });

    // Manually opened PropertyDetail & Chance card must NOT close when another player plays
    expect(screen.getByText('TITLE DEED:')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Card description' })).toBeInTheDocument();

    // Payment notification still updates even when transactions array is capped at 150
    await waitFor(() => {
      expect(
        screen.getByText(/Bob paid \$50 to Alice/i)
      ).toBeInTheDocument();
    });
  });
});
