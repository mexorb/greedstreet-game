// GREEDSTREET - Exact 1990s Painted 2.5D Board Components

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { Property, Player, GameState, PropertyGroup, UUID, BoardEdition } from '@greedstreet/shared';
import {
  PropertyType as PropertyTypeEnum,
  PropertyGroup as PropertyGroupEnum,
  WORLD_EDITIONS,
  formatMoney,
  getMortgageControl,
  getEmoteAnimationClass,
  getEmoteLiveVariant,
} from '@greedstreet/shared';
import { PlaceCornerGraphic } from './landmarkArt';
import {
  CubeDice3D,
  MiniHouse3D,
  MiniHotel3D,
  TreasureChestSVG,
  SteamTrainSVG,
  ElectricBulbSVG,
  WaterFaucetSVG,
  ChanceQuestionSVG,
  IncomeTaxDiamondSVG,
  JailCartoonSVG,
  GoToJailOfficerSVG,
  FreeParkingCarSVG,
  LuxuryTaxRingSVG,
} from './greedstreet-art';
import './board.css';

export type FlippedBoardCardType = 'chance' | 'communityChest' | 'incomeTax' | 'luxuryTax';

export type BoardThemeId =
  | 'mint-classic'
  | 'mint-glass'
  | 'frost-glass'
  | 'midnight-glass'
  | 'sapphire-glass'
  | 'royal-emerald'
  | 'sunset-vertical'
  | 'sakura-pastel'
  | 'obsidian-gold';

export const BOARD_THEMES: Array<{
  id: BoardThemeId;
  name: string;
  tag: string;
  description: string;
  swatch: string;
}> = [
    {
      id: 'mint-classic',
      name: 'Mint Classic',
      tag: 'Classic',
      description: 'Warm mint-cream felt & ivory tiles',
      swatch: 'linear-gradient(135deg, #eefaf4 0%, #6ee7b7 100%)',
    },
    {
      id: 'mint-glass',
      name: 'Mint Frost Glass',
      tag: 'Glass',
      description: 'Translucent mint-emerald frosted glass cards',
      swatch: 'linear-gradient(135deg, #d1fae5 0%, #34d399 100%)',
    },
    {
      id: 'frost-glass',
      name: 'iPhone Frost Glass',
      tag: 'Glass',
      description: 'Translucent icy frosted glass tiles',
      swatch: 'linear-gradient(135deg, #f0f9ff 0%, #7dd3fc 100%)',
    },
    {
      id: 'midnight-glass',
      name: 'Midnight Neon Glass',
      tag: 'Glass',
      description: 'Smoked indigo glass with cyan highlights',
      swatch: 'linear-gradient(135deg, #0f172a 0%, #0284c7 100%)',
    },
    {
      id: 'sapphire-glass',
      name: 'Sapphire Ocean Glass',
      tag: 'Glass',
      description: 'Cool ocean-blue frosted glass tiles & center',
      swatch: 'linear-gradient(135deg, #1d4ed8 0%, #38bdf8 100%)',
    },
    {
      id: 'royal-emerald',
      name: 'Royal Emerald',
      tag: 'Luxury',
      description: 'Deep velvet emerald center & warm gold trim',
      swatch: 'linear-gradient(135deg, #065f46 0%, #facc15 100%)',
    },
    {
      id: 'sunset-vertical',
      name: 'Sunset Aurora',
      tag: 'Animated',
      description: 'Vertical animated warm rose-gold shimmer',
      swatch: 'linear-gradient(180deg, #fb923c 0%, #f43f5e 50%, #fbbf24 100%)',
    },
    {
      id: 'sakura-pastel',
      name: 'Sakura Blossom',
      tag: 'Pastel',
      description: 'Soft rose-petal cream tiles & spring felt',
      swatch: 'linear-gradient(135deg, #fff1f2 0%, #f9a8d4 100%)',
    },
    {
      id: 'obsidian-gold',
      name: 'Obsidian Gold',
      tag: 'Luxury',
      description: 'Sleek dark charcoal tiles with brushed gold trim',
      swatch: 'linear-gradient(135deg, #18181b 0%, #eab308 100%)',
    },
  ];

export interface BoardRentAlert {
  id: string;
  propertyId: UUID;
  boardPosition: number;
  visitorName: string;
  ownerId?: string;
  ownerName: string;
  ownerIsAI?: boolean;
  collected?: boolean;
  amount: number;
  isExpiring?: boolean;
  canCollect?: boolean;
}

interface BoardProps {
  gameState: GameState;
  currentPlayer: Player;
  onPropertyClick?: (property: Property) => void;
  onActionClick?: (action: string, data?: unknown) => void;
  highlightedProperties?: UUID[];
  showAnimations?: boolean;
  diceRolling?: boolean;
  floatingCashEvents?: { id: string; text: string; tone?: 'gain' | 'loss' }[];
  externalFlippedDeck?: FlippedBoardCardType | null;
  onFlippedDeckChange?: (deck: FlippedBoardCardType | null) => void;
  animatedPositions?: Record<string, number>;
  canRollDice?: boolean;
  canEndTurn?: boolean;
  canPayBail?: boolean;
  bailAmount?: number;
  canUseJailCard?: boolean;
  canInspectProperty?: boolean;
  inspectPropertyLabel?: string;
  isMyTurn?: boolean;
  isSpectator?: boolean;
  boardNotification?: { id: string; text: string; tone: 'chance' | 'chest' | 'tax' } | null;
  onDismissNotification?: () => void;
  debtResolutionOverlay?: React.ReactNode;
  activeRentAlert?: BoardRentAlert | null;
  activeRentAlerts?: BoardRentAlert[];
  canCollectRent?: boolean;
  onDismissRentAlert?: (rentId?: string) => void;
  onCollectRent?: (rentId: string) => void;
  boardTheme?: BoardThemeId;
  activeEmotes?: Record<string, { emoji: string; ts: number }>;
}

const GROUP_COLORS: Record<PropertyGroup, string> = {
  [PropertyGroupEnum.BROWN]: '#7C3F1D',
  [PropertyGroupEnum.LIGHT_BLUE]: '#38BDF8',
  [PropertyGroupEnum.PINK]: '#EC4899',
  [PropertyGroupEnum.ORANGE]: '#F97316',
  [PropertyGroupEnum.RED]: '#EF4444',
  [PropertyGroupEnum.YELLOW]: '#FACC15',
  [PropertyGroupEnum.GREEN]: '#22C55E',
  [PropertyGroupEnum.DARK_BLUE]: '#1D6FB8',
  [PropertyGroupEnum.RAILROAD]: '#0F172A',
  [PropertyGroupEnum.UTILITY]: '#0EA5E9',
};

const GROUP_TEXT_COLORS: Record<PropertyGroup, string> = {
  [PropertyGroupEnum.BROWN]: '#FFFFFF',
  [PropertyGroupEnum.LIGHT_BLUE]: '#0F172A',
  [PropertyGroupEnum.PINK]: '#FFFFFF',
  [PropertyGroupEnum.ORANGE]: '#FFFFFF',
  [PropertyGroupEnum.RED]: '#FFFFFF',
  [PropertyGroupEnum.YELLOW]: '#0F172A',
  [PropertyGroupEnum.GREEN]: '#FFFFFF',
  [PropertyGroupEnum.DARK_BLUE]: '#FFFFFF',
  [PropertyGroupEnum.RAILROAD]: '#FFFFFF',
  [PropertyGroupEnum.UTILITY]: '#FFFFFF',
};

function getContrastTextColor(hex: string): string {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return '#ffffff';
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68 ? '#0f172a' : '#ffffff';
}

/**
 * Exact (x%, y%) center coordinates inside the 1.55fr + 9*1fr + 1.55fr grid (total 12.1 units)
 * so persistent overlay pawns glide smoothly from space to space without DOM unmounting.
 */
function getTokenBoardPercent(
  pos: number,
  inJail: boolean,
  stackIndex: number,
  stackTotal: number
): { xPct: number; yPct: number } {
  const TOTAL = 12.1;
  const CORNER_CENTER = 0.775;
  const cornerLow = (CORNER_CENTER / TOTAL) * 100; // ~6.40%
  const cornerHigh = 100 - cornerLow; // ~93.60%
  const slotPct = (slot: number) => ((1.55 + (slot - 0.5)) / TOTAL) * 100;

  let xPct = cornerHigh;
  let yPct = cornerHigh;

  if (pos === 0) {
    xPct = cornerHigh;
    yPct = cornerHigh;
  } else if (pos > 0 && pos < 10) {
    xPct = slotPct(10 - pos);
    yPct = cornerHigh;
  } else if (pos === 10) {
    // Keep prisoners centered inside the orange .jail-box (left:3.46%, top:87.57%, w:8.97%, h:8.58%)
    // and keep Just Visiting pawns strictly inside the outer L-lane
    xPct = inJail ? 7.94 : 1.9;
    yPct = inJail ? 91.86 : 97.6;
  } else if (pos > 10 && pos < 20) {
    xPct = cornerLow;
    yPct = slotPct(20 - pos);
  } else if (pos === 20) {
    xPct = cornerLow;
    yPct = cornerLow;
  } else if (pos > 20 && pos < 30) {
    xPct = slotPct(pos - 20);
    yPct = cornerLow;
  } else if (pos === 30) {
    xPct = cornerHigh;
    yPct = cornerLow;
  } else {
    xPct = cornerHigh;
    yPct = slotPct(pos - 30);
  }

  if (stackTotal > 1) {
    const angle = (stackIndex / stackTotal) * Math.PI * 2 - Math.PI / 4;
    const radius =
      pos === 10 && inJail
        ? stackTotal > 2
          ? 1.1
          : 0.85
        : pos === 10
          ? 0.9
          : stackTotal > 3
            ? 1.55
            : 1.2;
    xPct += Math.cos(angle) * radius;
    yPct += Math.sin(angle) * radius;
  }

  return { xPct, yPct };
}

type BoardEdge = 'bottom' | 'left' | 'top' | 'right' | 'corner';

function getGridPlacement(pos: number): {
  gridColumn: number;
  gridRow: number;
  edge: BoardEdge;
} {
  if (pos === 0) return { gridColumn: 11, gridRow: 11, edge: 'corner' };
  if (pos > 0 && pos < 10) return { gridColumn: 11 - pos, gridRow: 11, edge: 'bottom' };
  if (pos === 10) return { gridColumn: 1, gridRow: 11, edge: 'corner' };
  if (pos > 10 && pos < 20) return { gridColumn: 1, gridRow: 11 - (pos - 10), edge: 'left' };
  if (pos === 20) return { gridColumn: 1, gridRow: 1, edge: 'corner' };
  if (pos > 20 && pos < 30) return { gridColumn: 1 + (pos - 20), gridRow: 1, edge: 'top' };
  if (pos === 30) return { gridColumn: 11, gridRow: 1, edge: 'corner' };
  return { gridColumn: 11, gridRow: 1 + (pos - 30), edge: 'right' };
}

function getSpecialIcon(property: Property, edge: BoardEdge) {
  const name = property.name.toLowerCase();
  if (property.type === PropertyTypeEnum.RAILROAD) {
    return <SteamTrainSVG className="tile-fluid-icon" />;
  }
  if (property.type === PropertyTypeEnum.UTILITY) {
    return name.includes('power') || name.includes('electric') ? (
      <ElectricBulbSVG className="tile-fluid-icon" />
    ) : (
      <WaterFaucetSVG className="tile-fluid-icon" />
    );
  }
  if (name.includes('chance')) {
    const chanceColor =
      edge === 'bottom'
        ? '#ec4899'
        : edge === 'top'
          ? '#0284c7'
          : '#f97316';
    return <ChanceQuestionSVG color={chanceColor} className="tile-fluid-icon" />;
  }
  if (name.includes('community')) {
    return <TreasureChestSVG className="tile-fluid-icon" />;
  }
  if (name.includes('luxury')) {
    return <LuxuryTaxRingSVG className="tile-fluid-icon" />;
  }
  if (name.includes('income')) {
    return <IncomeTaxDiamondSVG className="tile-fluid-icon" />;
  }
  return null;
}

interface BoardTileProps {
  property: Property;
  edge: BoardEdge;
  ownerColor?: string;
  ownerName?: string;
  freeParkingJackpot: number;
  highlighted: boolean;
  isStanding: boolean;
  boardTheme: BoardThemeId;
  boardEdition?: BoardEdition;
  onSelect: (property: Property) => void;
}

const BoardTile: React.FC<BoardTileProps> = React.memo(({
  property,
  edge,
  ownerColor,
  ownerName,
  freeParkingJackpot,
  highlighted,
  isStanding,
  boardTheme: _boardTheme,
  boardEdition,
  onSelect,
}) => {
  const groupColor = property.group ? GROUP_COLORS[property.group] : undefined;

  // Corner spaces
  if (edge === 'corner') {
    const pos = property.boardPosition;
    return (
      <button
        type="button"
        onClick={() => onSelect(property)}
        className={`gs-tile is-corner corner-${pos} ${pos === 10 ? 'is-jail-corner' : ''} ${highlighted ? 'is-highlighted' : ''
          } ${isStanding ? 'is-standing' : ''}`}
      >
        {pos === 0 && (
          <div className="corner-content corner-go">
            <span className="corner-sub">COLLECT $200</span>
            <span className="corner-go-title">GO</span>
            <ArrowLeft className="corner-go-arrow corner-fluid-svg" strokeWidth={3} />
          </div>
        )}
        {pos === 10 && (
          <div className="corner-content corner-jail">
            <span className="jail-side-label">JUST</span>
            <div className="jail-box">
              <JailCartoonSVG className="corner-jail-svg" />
            </div>
            <span className="jail-visiting">VISITING</span>
          </div>
        )}
        {pos === 20 && (
          <div className="corner-content corner-parking">
            <span className="corner-sub">FREE</span>
            <FreeParkingCarSVG className="corner-fluid-svg" />
            <span className="corner-sub">PARKING</span>
            {freeParkingJackpot > 0 && (
              <span className="jackpot-pill">{formatMoney(freeParkingJackpot)}</span>
            )}
          </div>
        )}
        {pos === 30 && (
          <div className="corner-content corner-gotojail">
            <span className="corner-sub">GO TO</span>
            <GoToJailOfficerSVG className="corner-fluid-svg" />
            <span className="corner-sub">JAIL</span>
          </div>
        )}
      </button>
    );
  }

  const isStreet = property.type === PropertyTypeEnum.STREET;
  const longestWordLen = property.name.split(/\s+/).reduce((max, w) => Math.max(max, w.length), 0);
  const isLongTileName = longestWordLen >= 8 || property.name.length >= 13;

  return (
    <button
      type="button"
      onClick={() => onSelect(property)}
      className={`gs-tile edge-${edge} ${ownerColor ? 'is-owned' : ''} ${property.isMortgaged ? 'is-mortgaged' : ''} ${highlighted ? 'is-highlighted' : ''
        } ${isStanding ? 'is-standing' : ''}`}
      style={
        ownerColor
          ? ({
              ['--owner-color' as string]: ownerColor,
              boxShadow: `inset 0 0 0 2.5px ${ownerColor}`,
            } as React.CSSProperties)
          : undefined
      }
    >
      {/* Bold Color Header with Crisp Wobble 2.5D Mini Houses / Hotel */}
      {isStreet && groupColor && (
        <div className="tile-color-bar" style={{ backgroundColor: groupColor }}>
          {property.houses > 0 && (
            <div
              className="tile-buildings"
              title={property.houses === 5 ? 'Hotel / Motel' : `${property.houses} House(s)`}
            >
              {property.houses === 5 ? (
                <span className="inline-flex items-center justify-center">
                  <MiniHotel3D className="tile-hotel-svg" />
                </span>
              ) : (
                <span className="tile-house-row">
                  {Array.from({ length: property.houses }, (_, idx) => (
                    <MiniHouse3D
                      key={idx}
                      className={`tile-house-svg ${property.houses >= 4 ? 'is-compact' : ''}`}
                    />
                  ))}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Owner Indicator Strip & Initial Badge */}
      {ownerColor && (
        <>
          <div
            className="tile-owner-strip"
            style={{ backgroundColor: ownerColor }}
            title={ownerName ? `Owned by ${ownerName}` : 'Owned'}
          />
          <span
            className="tile-owner-badge"
            style={{ backgroundColor: ownerColor }}
            title={ownerName ? `Owned by ${ownerName}` : 'Owned'}
            aria-label={ownerName ? `Owned by ${ownerName}` : 'Owned'}
          >
            {(ownerName || 'O').trim().charAt(0).toUpperCase()}
          </span>
        </>
      )}

      {isStreet && <PlaceCornerGraphic property={property} boardEdition={boardEdition} edge={edge} />}

      <div className="tile-inner">
        <span className={`tile-name${isLongTileName ? ' is-long-name' : ''}`}>{property.name}</span>

        {!isStreet && <div className="tile-icon-wrap">{getSpecialIcon(property, edge)}</div>}

        {property.price > 0 ? (
          <span className="tile-price">{formatMoney(property.price)}</span>
        ) : (
          property.landmark &&
          (property.name.includes('TAX') ? (
            <span className="tile-tax-amount">{property.landmark}</span>
          ) : null)
        )}

        {property.isMortgaged && <span className="tile-mortgaged-tag">MORTGAGED</span>}
      </div>
    </button>
  );
}, (prev, next) =>
  prev.property.id === next.property.id &&
  prev.property.name === next.property.name &&
  prev.property.ownerId === next.property.ownerId &&
  prev.property.houses === next.property.houses &&
  prev.property.isMortgaged === next.property.isMortgaged &&
  prev.ownerColor === next.ownerColor &&
  prev.ownerName === next.ownerName &&
  prev.freeParkingJackpot === next.freeParkingJackpot &&
  prev.highlighted === next.highlighted &&
  prev.isStanding === next.isStanding &&
  prev.boardTheme === next.boardTheme &&
  prev.boardEdition === next.boardEdition &&
  prev.edge === next.edge &&
  prev.onSelect === next.onSelect
);

export const Board: React.FC<BoardProps> = React.memo(({
  gameState,
  currentPlayer,
  onPropertyClick,
  onActionClick,
  highlightedProperties = [],
  diceRolling = false,
  floatingCashEvents = [],
  externalFlippedDeck,
  onFlippedDeckChange,
  animatedPositions,
  canRollDice = false,
  canEndTurn = false,
  canPayBail = false,
  bailAmount = 100,
  canUseJailCard = false,
  canInspectProperty = false,
  inspectPropertyLabel = 'VIEW DEED',
  isMyTurn = true,
  isSpectator = false,
  boardNotification = null,
  onDismissNotification,
  debtResolutionOverlay,
  activeRentAlert = null,
  activeRentAlerts,
  canCollectRent = true,
  onDismissRentAlert,
  onCollectRent,
  boardTheme = 'mint-classic',
  activeEmotes,
}) => {
  const [internalFlippedDeck, setInternalFlippedDeck] =
    useState<FlippedBoardCardType | null>(null);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, string>>({});

  const flippedDeck =
    externalFlippedDeck !== undefined ? externalFlippedDeck : internalFlippedDeck;

  const setFlippedDeck = (deck: FlippedBoardCardType | null) => {
    if (onFlippedDeckChange) {
      onFlippedDeckChange(deck);
    } else {
      setInternalFlippedDeck(deck);
    }
  };

  const placedSpaces = useMemo(
    () =>
      gameState.board.map((property) => ({
        property,
        ...getGridPlacement(property.boardPosition),
      })),
    [gameState.board]
  );

  const playersById = useMemo(() => {
    const map: Record<string, Player> = {};
    for (const pl of gameState.players) {
      map[pl.id] = pl;
    }
    return map;
  }, [gameState.players]);

  const pawns = useMemo(() => {
    const groups = new Map<number, number>();
    const seated = gameState.players.filter((player) => !player.isBankrupt).map((player) => {
      const position = animatedPositions?.[player.id] ?? player.position;
      const group = position * 2 + (player.inJail ? 1 : 0);
      const index = groups.get(group) ?? 0;
      groups.set(group, index + 1);
      return { player, position, group, index };
    });
    return seated.map(({ player, position, group, index }) => ({
      player,
      ...getTokenBoardPercent(position, player.inJail, index, groups.get(group) ?? 1),
    }));
  }, [gameState.players, animatedPositions]);
  const activePosition = animatedPositions?.[currentPlayer.id] ?? currentPlayer.position;

  const tileClickRef = React.useRef<(property: Property) => void>(() => { });
  tileClickRef.current = (property: Property) => {
    const lower = property.name.toLowerCase();
    if (lower.includes('community chest')) {
      setFlippedDeck(flippedDeck === 'communityChest' ? null : 'communityChest');
      return;
    }
    if (lower.includes('chance')) {
      setFlippedDeck(flippedDeck === 'chance' ? null : 'chance');
      return;
    }
    if (lower.includes('income tax')) {
      setFlippedDeck(flippedDeck === 'incomeTax' ? null : 'incomeTax');
      return;
    }
    if (lower.includes('luxury tax')) {
      setFlippedDeck(flippedDeck === 'luxuryTax' ? null : 'luxuryTax');
      return;
    }
    onPropertyClick?.(property);
  };
  const stableTileSelect = React.useCallback((property: Property) => {
    tileClickRef.current(property);
  }, []);

  const activeDeckCard =
    flippedDeck === 'chance'
      ? (gameState.chanceDiscard[gameState.chanceDiscard.length - 1] ?? gameState.chanceDeck[0])
      : flippedDeck === 'communityChest'
        ? (gameState.communityChestDiscard[gameState.communityChestDiscard.length - 1] ??
          gameState.communityChestDeck[0])
        : null;
  const isDrawDeck = flippedDeck === 'chance' || flippedDeck === 'communityChest';
  const drawDescription = activeDeckCard?.text ??
    (flippedDeck === 'chance' ? 'Bank pays you dividend of $50' : 'Advance to GO (Collect $200)');

  const die1 = gameState.diceRoll?.die1 ?? 5;
  const die2 = gameState.diceRoll?.die2 ?? 4;

  const hasAnyPrisoner = gameState.players.some((p) => !p.isBankrupt && p.inJail);
  const jailBarsElement = hasAnyPrisoner ? (
    <div className="board-jail-bars-front" aria-hidden="true" />
  ) : null;

  return (
    <div className={`gs-board-frame theme-${boardTheme}`}>
      <div className={`gs-board-grid ${hasAnyPrisoner ? 'has-jail-prisoners' : ''}`}>
        {/* Center Mint-Cream Felt matching Reference Screenshot */}
        <div className="gs-board-center">
          {/* Top-Left Tilted Blue Community Chest Card (Logo + Name) */}
          <button
            type="button"
            onClick={() =>
              setFlippedDeck(flippedDeck === 'communityChest' ? null : 'communityChest')
            }
            className="center-deck center-deck-chest"
            title="Tap to flip Community Chest card"
          >
            <div className="center-deck-inner-chest">
              <TreasureChestSVG size={22} />
              <span className="center-deck-label">COMMUNITY CHEST</span>
            </div>
          </button>

          <div className="center-brand-wrap">
            <div className="relative flex items-end justify-center gap-1 -mb-3 pointer-events-none">
              <div className="w-3 h-7 bg-pink-500 border-2 border-slate-950 rounded-t-sm" />
              <div className="w-3.5 h-10 bg-sky-500 border-2 border-slate-950 rounded-t-sm" />
              <div className="w-3 h-8 bg-amber-400 border-2 border-slate-950 rounded-t-sm" />
              <div className="w-3.5 h-9 bg-violet-500 border-2 border-slate-950 rounded-t-sm" />
            </div>

            <div className="relative flex items-center justify-center">
              <span className="absolute -left-5 -top-3 text-amber-400 text-xl drop-shadow-[0_1px_0_#0f172a] pointer-events-none">
                ★
              </span>
              <span className="absolute -right-5 -top-2 text-amber-400 text-xl drop-shadow-[0_1px_0_#0f172a] pointer-events-none">
                ★
              </span>
              <div className="center-brand-banner">
                <span className="center-brand-text">
                  {WORLD_EDITIONS.find((e) => e.id === gameState.rulesConfig.boardEdition)
                    ?.centerTitle ?? 'GREEDSTREET'}
                </span>
              </div>
              <span className="absolute -left-4 -bottom-3 text-amber-400 text-lg drop-shadow-[0_1px_0_#0f172a] pointer-events-none">
                ★
              </span>
              <span className="absolute -right-4 -bottom-3 text-amber-400 text-lg drop-shadow-[0_1px_0_#0f172a] pointer-events-none">
                ★
              </span>
            </div>

            {/* Real 6-Faced Shiny Dropping 3D Cube Dice */}
            <div className="flex items-center justify-center gap-5 my-2">
              <CubeDice3D
                value={die1}
                rolling={diceRolling}
                size={46}
                scatterX={-10}
                rollKey={`${gameState.turn}-${gameState.diceRoll?.die1 ?? 0}-${gameState.diceRoll?.die2 ?? 0}`}
              />
              <CubeDice3D
                value={die2}
                rolling={diceRolling}
                size={46}
                scatterX={10}
                rollKey={`${gameState.turn}-${gameState.diceRoll?.die2 ?? 0}-${gameState.diceRoll?.die1 ?? 0}`}
              />
            </div>

            {/* Center Board Turn Button: ROLL DICE / PAY BAIL / LIVE AUCTION / END TURN */}
            {!isSpectator && ((isMyTurn && (canRollDice || canEndTurn || canPayBail || canUseJailCard)) || canInspectProperty) ? (
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                {(!isMyTurn || !canRollDice) && canInspectProperty && (
                  <button
                    type="button"
                    disabled={diceRolling}
                    onClick={() => onActionClick?.('inspectCurrentProperty')}
                    className="center-turn-btn is-check disabled:opacity-60"
                    title="Reopen property card to buy or inspect"
                  >
                    {inspectPropertyLabel}
                  </button>
                )}
                {(canRollDice || canEndTurn) && (() => {
                  const isBonusRoll =
                    !canRollDice &&
                    Boolean(
                      (gameState.rulesConfig.chanceChestBonusRoll !== false &&
                        gameState.extraRollGrantedThisTurn &&
                        !currentPlayer.inJail &&
                        (gameState.rollsUsedThisTurn ?? 1) < 2) ||
                        (gameState.rulesConfig.doublesRollAgain &&
                          gameState.diceRoll?.isDouble &&
                          !currentPlayer.inJail &&
                          !gameState.gotOutOfJailWithDoubles)
                    );
                  return (
                    <button
                      type="button"
                      disabled={diceRolling}
                      onClick={() =>
                        onActionClick?.(
                          canRollDice ? 'rollDice' : isBonusRoll ? 'rollBonusDice' : 'endTurn'
                        )
                      }
                      className={`center-turn-btn ${
                        canRollDice || isBonusRoll ? 'is-roll' : 'is-end'
                      } disabled:opacity-60`}
                    >
                      {diceRolling
                        ? 'ROLLING...'
                        : canRollDice
                          ? currentPlayer.inJail
                            ? 'ROLL DOUBLES (JAIL)'
                            : 'ROLL DICE'
                          : isBonusRoll
                            ? 'ROLL AGAIN (BONUS!)'
                            : 'END TURN'}
                    </button>
                  );
                })()}
                {isMyTurn && currentPlayer.inJail && (canPayBail || (canRollDice && currentPlayer.money < bailAmount)) && (
                  <button
                    type="button"
                    disabled={diceRolling || !canPayBail}
                    onClick={() => onActionClick?.('payBail')}
                    className="center-turn-btn is-bail disabled:opacity-50"
                    title={
                      canPayBail
                        ? `Pay ${formatMoney(bailAmount)} bail to leave Jail immediately`
                        : `Need ${formatMoney(bailAmount)} cash for instant bail (sell/mortgage to raise funds)`
                    }
                  >
                    BAIL {formatMoney(bailAmount)}
                  </button>
                )}
                {isMyTurn && canUseJailCard && (
                  <button
                    type="button"
                    disabled={diceRolling}
                    onClick={() => onActionClick?.('useGOOJF')}
                    className="center-turn-btn is-check disabled:opacity-55"
                    title="Use Get Out of Jail Free card to leave Jail immediately"
                  >
                    FREE CARD
                  </button>
                )}
              </div>
            ) : (
              <div className="center-turn-status">
                {isSpectator
                  ? `Spectator View • ${currentPlayer.name}'s Turn`
                  : currentPlayer.isAI
                    ? `${currentPlayer.name} thinking...`
                    : `${currentPlayer.name}'s Turn`}
              </div>
            )}

            {/* Floating Cash Effects (green +gain, rose -loss stacked cleanly without hiding each other) */}
            {floatingCashEvents.length > 0 && (
              <div className="floating-cash-stack">
                {floatingCashEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className={`floating-cash-burst ${ev.tone === 'loss' ? 'is-loss' : 'is-gain'}`}
                  >
                    <Sparkles size={12} />
                    <span>{ev.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bottom-Right Tilted Orange Chance Card (Logo + Name) */}
          <button
            type="button"
            onClick={() => setFlippedDeck(flippedDeck === 'chance' ? null : 'chance')}
            className="center-deck center-deck-chance"
            title="Tap to flip Chance card"
          >
            <div className="center-deck-inner-chance">
              <span className="font-['Lilita_One',sans-serif] text-2xl leading-none text-white drop-shadow-[0_2px_0_#0f172a]">
                ?
              </span>
              <span className="center-deck-label">CHANCE</span>
            </div>
          </button>

          {/* Top Inner Overlay Stack: Debt Resolution + Event Notification Pill Above GREEDSTREET Logo */}
          {(debtResolutionOverlay || boardNotification) && (
            <div className="center-top-overlay-stack">
              {debtResolutionOverlay}
              {boardNotification && (
                <div
                  key={boardNotification.id}
                  className={`board-event-toast is-${boardNotification.tone}`}
                  role="status"
                >
                  <span className="truncate">{boardNotification.text}</span>
                  {onDismissNotification && (
                    <button
                      type="button"
                      onClick={onDismissNotification}
                      className="ml-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-white/20 hover:bg-white/35 text-white text-[10px] font-black leading-none shrink-0"
                      aria-label="Dismiss notification"
                    >
                      ×
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* In-Place Overturning Card (at Chest top-left, Chance bottom-right, or Tax top-right) */}
          {flippedDeck && (
            <div
              key={flippedDeck}
              className={`flipped-card-inplace ${flippedDeck === 'chance'
                ? 'is-chance'
                : flippedDeck === 'communityChest'
                  ? 'is-chest'
                  : 'is-tax'
                }`}
            >
              <div className="flipped-card-header">
                <span className="flipped-card-badge">
                  {flippedDeck === 'chance'
                    ? 'CHANCE'
                    : flippedDeck === 'communityChest'
                      ? 'COMMUNITY CHEST'
                      : flippedDeck === 'incomeTax'
                        ? 'INCOME TAX'
                        : 'LUXURY TAX'}
                </span>
                <button
                  type="button"
                  className="flipped-card-close"
                  onClick={() => setFlippedDeck(null)}
                  aria-label="Flip card back"
                >
                  <RotateCcw size={12} />
                </button>
              </div>

              {isDrawDeck ? (
                <div className="flipped-card-rule-lead flipped-card-description" role="region" aria-label="Card description" tabIndex={0}>
                  {drawDescription.split(/(\$\d[\d,]*(?:\.\d{2})?)/).map((part, index) =>
                    index % 2 === 0 ? part : <strong key={index} className="flipped-card-amount">{part}</strong>
                  )}
                </div>
              ) : (
                <p className="flipped-card-rule-lead">
                  {flippedDeck === 'incomeTax'
                    ? `Paid ${formatMoney(gameState.lastTaxPaid?.taxName === 'Income Tax' ? gameState.lastTaxPaid.amount : gameState.rulesConfig.incomeTaxAmount)} Income Tax to ${gameState.lastTaxPaid?.toFreeParking ? 'Free Parking Pot' : 'Bank'}`
                    : `Paid ${formatMoney(gameState.lastTaxPaid?.taxName === 'Luxury Tax' ? gameState.lastTaxPaid.amount : gameState.rulesConfig.luxuryTaxAmount)} Luxury Tax to ${gameState.lastTaxPaid?.toFreeParking ? 'Free Parking Pot' : 'Bank'}`}
                </p>
              )}

              <div className="flipped-card-meta">
                <span>
                  <strong>Player:</strong> {currentPlayer.name}
                </span>
                <span>
                  {flippedDeck === 'incomeTax' || flippedDeck === 'luxuryTax'
                    ? 'Auto-deducted'
                    : 'Resolved automatically'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 40 Board Spaces */}
        {placedSpaces.map(({ property, gridColumn, gridRow, edge }) => {
          const isStanding =
            property.boardPosition === activePosition ||
            gameState.activeAuction?.propertyId === property.id;
          const tileOwner = property.ownerId ? playersById[property.ownerId] : undefined;
          return (
            <div
              key={property.id}
              className="gs-grid-cell"
              style={{ gridColumn, gridRow }}
            >
              <BoardTile
                property={property}
                edge={edge}
                ownerColor={tileOwner?.color}
                ownerName={tileOwner?.name}
                freeParkingJackpot={property.boardPosition === 20 ? gameState.freeParkingJackpot : 0}
                highlighted={highlightedProperties.includes(property.id)}
                isStanding={isStanding}
                boardTheme={boardTheme}
                boardEdition={gameState.rulesConfig.boardEdition}
                onSelect={stableTileSelect}
              />
            </div>
          );
        })}

        {/* Persistent High-Contrast Smooth-Gliding Pawn Overlay (Zero unmount jitter!) */}
        <div className="board-tokens-overlay" aria-label="Player pawns">
          {pawns.map(({ player, xPct, yPct }) => {
              const isActive = player.id === currentPlayer.id;
              const textColor = getContrastTextColor(player.color);
              const emote = activeEmotes?.[player.id];

              return (
                <div
                  key={player.id}
                  className={`board-pawn-marker ${isActive ? 'is-active' : ''} ${player.inJail ? 'is-in-jail' : ''} ${emote ? 'has-emote' : ''}`}
                  style={{
                    left: `${xPct}%`,
                    top: `${yPct}%`,
                    transform: isActive ? 'scale(1.14)' : 'scale(1)',
                    backgroundColor: player.color,
                    color: textColor,
                  }}
                  title={`${player.name} • ${formatMoney(player.money)}${player.inJail ? ' (In Jail)' : ''}`}
                >
                  <span className="board-pawn-gloss" />
                  {player.avatarUrl && failedAvatars[player.id] !== player.avatarUrl ? (
                    <img
                      src={player.avatarUrl}
                      alt={player.name}
                      referrerPolicy="no-referrer"
                      decoding="async"
                      onError={() =>
                        setFailedAvatars((prev) => ({
                          ...prev,
                          [player.id]: player.avatarUrl!,
                        }))
                      }
                      className="w-full h-full rounded-full object-cover relative z-[1]"
                    />
                  ) : (
                    <span className="board-pawn-initial">
                      {player.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  {emote && (
                    <span
                      key={emote.ts}
                      className={`gs-emote-stage gs-live-${getEmoteLiveVariant(emote.emoji)} ${yPct < 10 ? 'is-below-pawn' : ''} ${xPct < 4 ? 'is-inset-left' : ''} select-none`}
                    >
                      <span
                        data-testid={`pawn-emote-${player.id}`}
                        className={`gs-emote-pill ${getEmoteAnimationClass(emote.emoji)}`}
                      >
                        {emote.emoji}
                      </span>
                      <span aria-hidden="true" className="gs-emote-fx gs-emote-fx-1" />
                      <span aria-hidden="true" className="gs-emote-fx gs-emote-fx-2" />
                      <span aria-hidden="true" className="gs-emote-fx gs-emote-fx-3" />
                    </span>
                  )}
                </div>
              );
            })}
          {jailBarsElement}
        </div>

        {/* 16s Yellow "COLLECT RENT" Popups (Multi-Visitor Stacked & Non-Overlapping) */}
        {(() => {
          const alertsToRender: BoardRentAlert[] =
            activeRentAlerts && activeRentAlerts.length > 0
              ? activeRentAlerts
              : activeRentAlert
                ? [activeRentAlert]
                : [];
          if (alertsToRender.length === 0) return null;

          const perTileCounts: Record<number, number> = {};
          return alertsToRender.map((alert) => {
            const pos = alert.boardPosition;
            const stackIdx = perTileCounts[pos] ?? 0;
            perTileCounts[pos] = stackIdx + 1;

            const { xPct, yPct } = getTokenBoardPercent(pos, false, 0, 1);
            const pointerDir =
              pos >= 0 && pos <= 10
                ? 'bottom'
                : pos > 10 && pos < 20
                  ? 'left'
                  : pos >= 20 && pos <= 30
                    ? 'top'
                    : 'right';

            const baseX =
              pointerDir === 'left'
                ? 20.5
                : pointerDir === 'right'
                  ? 79.5
                  : Math.min(82, Math.max(18, xPct));
            const baseY =
              pointerDir === 'bottom'
                ? 81.5
                : pointerDir === 'top'
                  ? 18.5
                  : Math.min(85, Math.max(15, yPct));

            // Stack multiple visitors on the same tile smoothly without hiding older cards
            const inwardX =
              pointerDir === 'left'
                ? Math.min(44, baseX + stackIdx * 4.5)
                : pointerDir === 'right'
                  ? Math.max(56, baseX - stackIdx * 4.5)
                  : baseX;
            const inwardY =
              pointerDir === 'bottom'
                ? Math.max(54, baseY - stackIdx * 6.8)
                : pointerDir === 'top'
                  ? Math.min(46, baseY + stackIdx * 6.8)
                  : baseY < 50
                    ? Math.min(82, baseY + stackIdx * 6.4)
                    : Math.max(18, baseY - stackIdx * 6.4);

            const itemCanCollect = !isSpectator && (alert.canCollect ?? canCollectRent);
            const ownerUpper = alert.ownerName.toUpperCase();
            const isAlreadyPaidViewer =
              !itemCanCollect && (alert.collected === true || alert.collected === undefined);

            return (
              <button
                key={alert.id}
                type="button"
                disabled={!itemCanCollect}
                onClick={() => {
                  if (!itemCanCollect) return;
                  if (onCollectRent) onCollectRent(alert.id);
                  else onDismissRentAlert?.(alert.id);
                }}
                style={{ left: `${inwardX}%`, top: `${inwardY}%`, zIndex: 36 + stackIdx }}
                className={`board-rent-popup is-dir-${pointerDir} ${alert.isExpiring ? 'is-expiring' : ''
                  } ${!itemCanCollect ? 'is-locked' : ''}`}
                title={
                  itemCanCollect
                    ? `Click to collect ${formatMoney(alert.amount)} rent from ${alert.visitorName}`
                    : isAlreadyPaidViewer
                      ? `Rent paid to ${alert.ownerName}`
                      : `Waiting for ${alert.ownerName} to decide on rent`
                }
              >
                <span className="board-rent-popup-tag">
                  {itemCanCollect
                    ? 'COLLECT RENT'
                    : isAlreadyPaidViewer
                      ? `PAID ${ownerUpper}`
                      : `COLLECT • ${ownerUpper}`}
                </span>
                <span className="board-rent-popup-detail">
                  {itemCanCollect ? '+' : isAlreadyPaidViewer ? '-' : ''}
                  {formatMoney(alert.amount)} • {alert.visitorName}
                </span>
              </button>
            );
          });
        })()}
      </div>
    </div>
  );
});

// ============================================
// Dice Display Component
// ============================================

interface DiceDisplayProps {
  diceRoll: { die1: number; die2: number; isDouble: boolean; total: number };
  rolling?: boolean;
}

export const DiceDisplay: React.FC<DiceDisplayProps> = ({ diceRoll, rolling = false }) => (
  <div className="dice-display">
    <div className="dice-pair">
      <CubeDice3D value={diceRoll.die1} rolling={rolling} size={28} />
      <CubeDice3D value={diceRoll.die2} rolling={rolling} size={28} />
    </div>
    <div className="dice-total">Total: {diceRoll.total}</div>
    {diceRoll.isDouble && <div className="double-badge">DOUBLES!</div>}
  </div>
);

// ============================================
// Property Detail Title Deed Card
// ============================================

interface PropertyDetailProps {
  property: Property;
  gameState: GameState;
  currentPlayer: Player;
  viewer?: Player;
  isSpectator?: boolean;
  onClose: () => void;
  onAction: (action: string, data?: unknown) => void;
}

export const PropertyDetail: React.FC<PropertyDetailProps> = ({
  property,
  gameState,
  currentPlayer,
  viewer = currentPlayer,
  isSpectator = false,
  onClose,
  onAction,
}) => {
  const owner = gameState.players.find((p) => p.id === property.ownerId);
  const isOwner = owner?.id === viewer.id && viewer.id === currentPlayer.id && !viewer.isAI;
  const canBuy = viewer.id === currentPlayer.id && !viewer.isAI &&
    !property.ownerId && viewer.money >= property.price && property.price > 0;
  const mortgage = getMortgageControl(gameState, property, viewer);
  const headerBg = property.group ? GROUP_COLORS[property.group] : '#1D6FB8';
  const headerText = property.group ? GROUP_TEXT_COLORS[property.group] : '#FFFFFF';
  const groupProps = property.group
    ? gameState.board.filter((p) => p.group === property.group)
    : [];
  const ownerGroupCount = owner
    ? groupProps.filter((p) => p.ownerId === owner.id).length
    : 0;
  const hasMonopolySet =
    owner !== undefined &&
    groupProps.length > 0 &&
    ownerGroupCount === groupProps.length;

  return (
    <div className="title-deed-card">
      <div
        className="title-deed-header relative overflow-hidden"
        style={{ backgroundColor: headerBg, color: headerText }}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Title Deed"
          className="absolute right-2 top-2 z-30 w-6 h-6 rounded-full bg-black/45 hover:bg-black/70 text-white text-xs font-black flex items-center justify-center cursor-pointer"
        >
          ✕
        </button>
        <span className="title-deed-subtitle relative z-10">TITLE DEED:</span>
        <h3 className="title-deed-name relative z-10">{property.name}</h3>
        {property.landmark && (
          <span className="block text-[10px] font-bold opacity-85 relative z-10 mt-0.5">
            {property.landmark}
          </span>
        )}
      </div>

      <div className="title-deed-body">
        {(() => {
          const visitorsHere = gameState.players.filter(
            (p) =>
              !p.isBankrupt &&
              p.id !== property.ownerId &&
              p.position === property.boardPosition
          );
          const activePropertyRents = (gameState.rentEvents ?? []).filter(
            (r) => r.propertyId === property.id && !r.collected && !r.expired
          );
          const recentRent =
            activePropertyRents[activePropertyRents.length - 1] ??
            (gameState.lastRentEvent?.propertyId === property.id && !gameState.lastRentEvent.expired
              ? gameState.lastRentEvent
              : undefined);
          if (visitorsHere.length === 0 && !recentRent) return null;
          return (
            <div className="rounded-lg bg-amber-300/90 border-2 border-slate-950 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 flex items-center justify-between gap-2 shadow">
              <span>
                Visitor:{' '}
                {visitorsHere.length > 0
                  ? visitorsHere.map((v) => v.name).join(', ')
                  : recentRent?.visitorName}
              </span>
              {recentRent && (
                <span className="px-1.5 py-0.5 rounded-full bg-slate-950 text-amber-300 text-[10px]">
                  {isOwner
                    ? recentRent.collected
                      ? `COLLECTED +${formatMoney(recentRent.amount)}`
                      : `COLLECT RENT +${formatMoney(recentRent.amount)}`
                    : recentRent.collected
                      ? `PAID RENT -${formatMoney(recentRent.amount)}`
                      : `RENT DUE ${formatMoney(recentRent.amount)}`}
                </span>
              )}
            </div>
          );
        })()}

        {groupProps.length > 0 && (
          <div className="flex items-center justify-between text-[10px] font-extrabold px-2 py-1 rounded-lg bg-amber-100/75 border border-amber-300/70 text-amber-950">
            <span>
              Set Progress: {owner ? `${ownerGroupCount}/${groupProps.length} Owned` : `0/${groupProps.length} Unowned`}
            </span>
            {hasMonopolySet && property.type === PropertyTypeEnum.STREET && (
              <span className="text-emerald-700 font-black">2× FULL SET!</span>
            )}
          </div>
        )}

        {property.type === PropertyTypeEnum.STREET ? (
          <div className="deed-rent-table">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-0.5">
              Official Rent Schedule
            </span>
            <div
              className={`deed-rent-row ${owner && property.houses === 0 && !property.isMortgaged ? 'is-current-tier' : ''
                }`}
            >
              <span>Base Rent (Unimproved)</span>
              <span>{formatMoney(property.rent[0])}</span>
            </div>
            <div className={`deed-rent-row ${property.houses === 1 ? 'is-current-tier' : ''}`}>
              <span className="flex items-center gap-1.5">
                With 1 House <MiniHouse3D size={11} />
              </span>
              <span>{formatMoney(property.rent[1])}</span>
            </div>
            <div className={`deed-rent-row ${property.houses === 2 ? 'is-current-tier' : ''}`}>
              <span className="flex items-center gap-1">
                With 2 Houses <MiniHouse3D size={11} />
                <MiniHouse3D size={11} />
              </span>
              <span>{formatMoney(property.rent[2])}</span>
            </div>
            <div className={`deed-rent-row ${property.houses === 3 ? 'is-current-tier' : ''}`}>
              <span className="flex items-center gap-1">
                With 3 Houses <MiniHouse3D size={11} />
                <MiniHouse3D size={11} />
                <MiniHouse3D size={11} />
              </span>
              <span>{formatMoney(property.rent[3])}</span>
            </div>
            <div className={`deed-rent-row ${property.houses === 4 ? 'is-current-tier' : ''}`}>
              <span className="flex items-center gap-1">
                With 4 Houses <MiniHouse3D size={11} />
                <MiniHouse3D size={11} />
                <MiniHouse3D size={11} />
                <MiniHouse3D size={11} />
              </span>
              <span>{formatMoney(property.rent[4])}</span>
            </div>
            <div className={`deed-rent-row is-hotel ${property.houses === 5 ? 'is-current-tier' : ''}`}>
              <span className="flex items-center gap-1">
                With HOTEL <MiniHotel3D size={13} />
              </span>
              <span>{formatMoney(property.rent[5])}</span>
            </div>
          </div>
        ) : property.type === PropertyTypeEnum.RAILROAD ? (
          <div className="deed-rent-table">
            <div className="deed-rent-row"><span>1 Railroad</span><span>$25</span></div>
            <div className="deed-rent-row"><span>2 Railroads</span><span>$50</span></div>
            <div className="deed-rent-row"><span>3 Railroads</span><span>$100</span></div>
            <div className="deed-rent-row"><span>4 Railroads</span><span>$200</span></div>
          </div>
        ) : property.type === PropertyTypeEnum.UTILITY ? (
          <div className="deed-rent-table">
            <div className="deed-rent-row"><span>1 Utility</span><span>4× Dice Roll</span></div>
            <div className="deed-rent-row"><span>2 Utilities</span><span>10× Dice Roll</span></div>
          </div>
        ) : (
          <div className="deed-rent-table">
            <div className="deed-rent-row"><span>Space Type</span><span>Special</span></div>
          </div>
        )}

        <div className="deed-stats-grid">
          <div className="deed-stat">
            <span>Price</span>
            <strong>{formatMoney(property.price)}</strong>
          </div>
          <div className="deed-stat">
            <span>Mortgage</span>
            <strong>{formatMoney(property.mortgageValue)}</strong>
          </div>
          {property.houseCost > 0 && (
            <div className="deed-stat">
              <span>House Cost</span>
              <strong>{formatMoney(property.houseCost)}</strong>
            </div>
          )}
          <div className="deed-stat">
            <span>Owner</span>
            <strong className="inline-flex items-center gap-1">
              {owner && (
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full border border-slate-900"
                  style={{ backgroundColor: owner.color }}
                />
              )}
              {owner ? owner.name : 'Bank'}
            </strong>
          </div>
        </div>

        {property.isMortgaged && (
          <div className="deed-mortgaged-banner">
            Mortgaged — no rent collected
          </div>
        )}
      </div>

      {isSpectator ? (
        <div className="px-3 py-2 text-center text-[11px] font-bold text-slate-600 bg-slate-100 border-t border-slate-200 rounded-b-xl">
          Spectator View — Inspect Only
        </div>
      ) : (
        <div className="title-deed-actions">
        <button
          type="button"
          className="deed-btn deed-btn-primary disabled:opacity-45"
          disabled={!canBuy || gameState.phase !== 'auction'}
          onClick={() => {
            onAction('buyProperty', { propertyId: property.id });
            onClose();
          }}
        >
          BUY
        </button>

        {isOwner && property.type === PropertyTypeEnum.STREET && !property.isMortgaged && property.houses < 5 && (() => {
          const groupProps = gameState.board.filter((p) => p.group === property.group);
          const ownedInGroup = groupProps.filter((p) => p.ownerId === property.ownerId).length;
          const ownsFullGroup =
            groupProps.length > 0 &&
            groupProps.every((p) => p.ownerId === property.ownerId && !p.isMortgaged);
          return (
            <button
              type="button"
              disabled={!ownsFullGroup}
              title={
                ownsFullGroup
                  ? 'Build house/hotel'
                  : `Need full color set (${ownedInGroup}/${groupProps.length}) to build`
              }
              className={`deed-btn deed-btn-success ${!ownsFullGroup ? 'opacity-40 grayscale cursor-not-allowed' : ''
                }`}
              onClick={() => onAction('buildHouse', { propertyId: property.id })}
            >
              {ownsFullGroup ? 'BUILD' : `BUILD (${ownedInGroup}/${groupProps.length})`}
            </button>
          );
        })()}

        <button
          type="button"
          className="deed-btn deed-btn-warning disabled:opacity-45"
          disabled={mortgage.disabled}
          onClick={() =>
            onAction(mortgage.unmortgage ? 'unmortgageProperty' : 'mortgageProperty', {
              propertyId: property.id,
            })
          }
        >
          {mortgage.unmortgage ? 'UNMORTGAGE' : 'MORTGAGE'}
        </button>
      </div>
      )}
    </div>
  );
};
