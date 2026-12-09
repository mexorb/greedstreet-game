// Authentic Monopoly Board Components

import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Dice1,
  Dice2,
  Dice3,
  Dice4,
  Dice5,
  Dice6,
  Lock,
  Train,
  Zap,
  Droplets,
  HelpCircle,
  Package,
  Car,
  Gem,
  Coins,
  ArrowLeft,
  ShieldAlert,
} from 'lucide-react';
import type { Property, Player, GameState, PropertyGroup, UUID } from '@monopoly/shared';
import {
  PropertyType as PropertyTypeEnum,
  PropertyGroup as PropertyGroupEnum,
  formatMoney,
} from '@monopoly/shared';
import './board.css';

interface BoardProps {
  gameState: GameState;
  currentPlayer: Player;
  onPropertyClick?: (property: Property) => void;
  onActionClick?: (action: string, data?: unknown) => void;
  highlightedProperties?: UUID[];
  showAnimations?: boolean;
}

const GROUP_COLORS: Record<PropertyGroup, string> = {
  [PropertyGroupEnum.BROWN]: '#8B4513',
  [PropertyGroupEnum.LIGHT_BLUE]: '#7CC9F2',
  [PropertyGroupEnum.PINK]: '#D93870',
  [PropertyGroupEnum.ORANGE]: '#F28C28',
  [PropertyGroupEnum.RED]: '#D92B2B',
  [PropertyGroupEnum.YELLOW]: '#F2D024',
  [PropertyGroupEnum.GREEN]: '#1E8E4E',
  [PropertyGroupEnum.DARK_BLUE]: '#1E3A8A',
  [PropertyGroupEnum.RAILROAD]: '#1F2937',
  [PropertyGroupEnum.UTILITY]: '#475569',
};

const GROUP_TEXT_COLORS: Record<PropertyGroup, string> = {
  [PropertyGroupEnum.BROWN]: '#FFFFFF',
  [PropertyGroupEnum.LIGHT_BLUE]: '#0F172A',
  [PropertyGroupEnum.PINK]: '#FFFFFF',
  [PropertyGroupEnum.ORANGE]: '#0F172A',
  [PropertyGroupEnum.RED]: '#FFFFFF',
  [PropertyGroupEnum.YELLOW]: '#0F172A',
  [PropertyGroupEnum.GREEN]: '#FFFFFF',
  [PropertyGroupEnum.DARK_BLUE]: '#FFFFFF',
  [PropertyGroupEnum.RAILROAD]: '#FFFFFF',
  [PropertyGroupEnum.UTILITY]: '#FFFFFF',
};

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

function getSpecialIcon(property: Property) {
  const name = property.name.toLowerCase();
  if (property.type === PropertyTypeEnum.RAILROAD) {
    return <Train className="space-icon space-icon-railroad" size={16} />;
  }
  if (property.type === PropertyTypeEnum.UTILITY) {
    return name.includes('electric') ? (
      <Zap className="space-icon space-icon-electric" size={16} />
    ) : (
      <Droplets className="space-icon space-icon-water" size={16} />
    );
  }
  if (name.includes('chance')) {
    return <HelpCircle className="space-icon space-icon-chance" size={18} />;
  }
  if (name.includes('community')) {
    return <Package className="space-icon space-icon-chest" size={16} />;
  }
  if (name.includes('luxury')) {
    return <Gem className="space-icon space-icon-tax" size={16} />;
  }
  if (name.includes('income')) {
    return <Coins className="space-icon space-icon-tax" size={16} />;
  }
  return null;
}

interface BoardTileProps {
  property: Property;
  edge: BoardEdge;
  playersOnSpace: Player[];
  allPlayers: Player[];
  currentPlayerId: UUID;
  freeParkingJackpot: number;
  highlighted: boolean;
  onClick: () => void;
}

const BoardTile: React.FC<BoardTileProps> = ({
  property,
  edge,
  playersOnSpace,
  allPlayers,
  currentPlayerId,
  freeParkingJackpot,
  highlighted,
  onClick,
}) => {
  const owner = property.ownerId
    ? allPlayers.find((p) => p.id === property.ownerId)
    : undefined;
  const groupColor = property.group ? GROUP_COLORS[property.group] : undefined;

  const renderTokens = () =>
    playersOnSpace.length > 0 && (
      <div className="tile-tokens">
        {playersOnSpace.map((player) => (
          <motion.div
            key={player.id}
            className={`tile-token ${player.id === currentPlayerId ? 'is-active' : ''}`}
            style={{ backgroundColor: player.color }}
            title={`${player.name} (${formatMoney(player.money)})`}
            initial={{ scale: 0.6 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
          >
            {player.name.charAt(0).toUpperCase()}
          </motion.div>
        ))}
      </div>
    );

  // Corner spaces
  if (edge === 'corner') {
    const pos = property.boardPosition;
    return (
      <button
        type="button"
        onClick={onClick}
        className={`monopoly-tile is-corner corner-${pos} ${highlighted ? 'is-highlighted' : ''}`}
      >
        {pos === 0 && (
          <div className="corner-content corner-go">
            <span className="corner-sub">COLLECT $200</span>
            <span className="corner-go-title">GO</span>
            <ArrowLeft className="corner-go-arrow" size={20} />
          </div>
        )}
        {pos === 10 && (
          <div className="corner-content corner-jail">
            <div className="jail-box">
              <Lock size={14} />
              <span>IN JAIL</span>
            </div>
            <span className="jail-visiting">JUST VISITING</span>
          </div>
        )}
        {pos === 20 && (
          <div className="corner-content corner-parking">
            <span className="corner-sub">FREE</span>
            <Car size={20} className="corner-parking-icon" />
            <span className="corner-sub">PARKING</span>
            {freeParkingJackpot > 0 && (
              <span className="jackpot-pill">{formatMoney(freeParkingJackpot)}</span>
            )}
          </div>
        )}
        {pos === 30 && (
          <div className="corner-content corner-gotojail">
            <span className="corner-sub">GO TO</span>
            <ShieldAlert size={20} className="corner-gotojail-icon" />
            <span className="corner-sub">JAIL</span>
          </div>
        )}
        {renderTokens()}
      </button>
    );
  }

  const isStreet = property.type === PropertyTypeEnum.STREET;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`monopoly-tile edge-${edge} ${property.isMortgaged ? 'is-mortgaged' : ''} ${
        highlighted ? 'is-highlighted' : ''
      }`}
    >
      {/* Color Band for Streets */}
      {isStreet && groupColor && (
        <div className="tile-color-bar" style={{ backgroundColor: groupColor }}>
          {property.houses > 0 && (
            <div className="tile-buildings">
              {property.houses === 5 ? (
                <span className="tile-hotel" title="Hotel" />
              ) : (
                Array.from({ length: property.houses }, (_, idx) => (
                  <span key={idx} className="tile-house" title="House" />
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Owner Indicator Strip */}
      {owner && (
        <div
          className="tile-owner-strip"
          style={{ backgroundColor: owner.color }}
          title={`Owned by ${owner.name}`}
        />
      )}

      <div className="tile-inner">
        <span className="tile-name">{property.name}</span>

        {!isStreet && <div className="tile-icon-wrap">{getSpecialIcon(property)}</div>}

        {property.price > 0 && (
          <span className="tile-price">{formatMoney(property.price)}</span>
        )}

        {property.isMortgaged && <span className="tile-mortgaged-tag">MORTGAGED</span>}
      </div>

      {renderTokens()}
    </button>
  );
};

export const Board: React.FC<BoardProps> = ({
  gameState,
  currentPlayer,
  onPropertyClick,
  highlightedProperties = [],
}) => {
  const placedSpaces = useMemo(
    () =>
      gameState.board.map((property) => ({
        property,
        ...getGridPlacement(property.boardPosition),
      })),
    [gameState.board]
  );

  return (
    <div className="monopoly-board-frame">
      <div className="monopoly-board-grid">
        {/* Center Felt */}
        <div className="monopoly-center">
          <div className="center-deck center-deck-chest">
            <Package size={20} />
            <span>COMMUNITY CHEST</span>
          </div>

          <div className="center-brand-wrap">
            <div className="center-brand-banner">
              <span className="center-brand-text">MONOPOLY</span>
            </div>
            <div className="center-hud">
              <span className="hud-pill">Turn {gameState.turn}</span>
              <span className="hud-pill hud-pill-active">
                {currentPlayer.name}&apos;s Turn
              </span>
              {gameState.rulesConfig.freeParkingJackpot &&
                gameState.freeParkingJackpot > 0 && (
                  <span className="hud-pill hud-pill-gold">
                    Jackpot: {formatMoney(gameState.freeParkingJackpot)}
                  </span>
                )}
            </div>
            {gameState.diceRoll && (
              <div className="center-dice-summary">
                <DiceDisplay diceRoll={gameState.diceRoll} />
              </div>
            )}
          </div>

          <div className="center-deck center-deck-chance">
            <HelpCircle size={20} />
            <span>CHANCE</span>
          </div>
        </div>

        {/* 40 Board Spaces */}
        {placedSpaces.map(({ property, gridColumn, gridRow, edge }) => {
          const playersOnSpace = gameState.players.filter(
            (p) => p.position === property.boardPosition && !p.isBankrupt
          );
          return (
            <div
              key={property.id}
              className="monopoly-grid-cell"
              style={{ gridColumn, gridRow }}
            >
              <BoardTile
                property={property}
                edge={edge}
                playersOnSpace={playersOnSpace}
                allPlayers={gameState.players}
                currentPlayerId={currentPlayer.id}
                freeParkingJackpot={gameState.freeParkingJackpot}
                highlighted={highlightedProperties.includes(property.id)}
                onClick={() => onPropertyClick?.(property)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================
// Dice Display Component
// ============================================

interface DiceDisplayProps {
  diceRoll: { die1: number; die2: number; isDouble: boolean; total: number };
}

export const DiceDisplay: React.FC<DiceDisplayProps> = ({ diceRoll }) => {
  const DiceIcons = [null, Dice1, Dice2, Dice3, Dice4, Dice5, Dice6];
  const Die1Icon = DiceIcons[diceRoll.die1];
  const Die2Icon = DiceIcons[diceRoll.die2];

  return (
    <div className="dice-display">
      <div className="dice-pair">
        {Die1Icon && <Die1Icon className="dice-icon" size={26} />}
        {Die2Icon && <Die2Icon className="dice-icon" size={26} />}
      </div>
      <div className="dice-total">Total: {diceRoll.total}</div>
      {diceRoll.isDouble && <div className="double-badge">DOUBLES!</div>}
    </div>
  );
};

// ============================================
// Property Detail Title Deed Card
// ============================================

interface PropertyDetailProps {
  property: Property;
  gameState: GameState;
  currentPlayer: Player;
  onClose: () => void;
  onAction: (action: string, data?: unknown) => void;
}

export const PropertyDetail: React.FC<PropertyDetailProps> = ({
  property,
  gameState,
  currentPlayer,
  onClose,
  onAction,
}) => {
  const owner = gameState.players.find((p) => p.id === property.ownerId);
  const isOwner = owner?.id === currentPlayer.id;
  const canBuy = !property.ownerId && currentPlayer.money >= property.price && property.price > 0;
  const headerBg = property.group ? GROUP_COLORS[property.group] : '#1E293B';
  const headerText = property.group ? GROUP_TEXT_COLORS[property.group] : '#FFFFFF';

  return (
    <div className="title-deed-card">
      <div
        className="title-deed-header"
        style={{ backgroundColor: headerBg, color: headerText }}
      >
        <span className="title-deed-subtitle">TITLE DEED</span>
        <h3 className="title-deed-name">{property.name}</h3>
      </div>

      <div className="title-deed-body">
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
            <strong>{owner ? owner.name : 'Unowned'}</strong>
          </div>
        </div>

        {property.type === PropertyTypeEnum.STREET && (
          <div className="deed-rent-table">
            <div className="deed-rent-row">
              <span>Rent</span>
              <span>{formatMoney(property.rent[0])}</span>
            </div>
            <div className="deed-rent-row">
              <span>With 1 House</span>
              <span>{formatMoney(property.rent[1])}</span>
            </div>
            <div className="deed-rent-row">
              <span>With 2 Houses</span>
              <span>{formatMoney(property.rent[2])}</span>
            </div>
            <div className="deed-rent-row">
              <span>With 3 Houses</span>
              <span>{formatMoney(property.rent[3])}</span>
            </div>
            <div className="deed-rent-row">
              <span>With 4 Houses</span>
              <span>{formatMoney(property.rent[4])}</span>
            </div>
            <div className="deed-rent-row is-hotel">
              <span>With HOTEL</span>
              <span>{formatMoney(property.rent[5])}</span>
            </div>
          </div>
        )}

        {property.type === PropertyTypeEnum.RAILROAD && (
          <div className="deed-rent-table">
            <div className="deed-rent-row"><span>1 Railroad</span><span>$25</span></div>
            <div className="deed-rent-row"><span>2 Railroads</span><span>$50</span></div>
            <div className="deed-rent-row"><span>3 Railroads</span><span>$100</span></div>
            <div className="deed-rent-row"><span>4 Railroads</span><span>$200</span></div>
          </div>
        )}

        {property.type === PropertyTypeEnum.UTILITY && (
          <div className="deed-rent-table">
            <div className="deed-rent-row"><span>1 Utility</span><span>4× Dice Roll</span></div>
            <div className="deed-rent-row"><span>2 Utilities</span><span>10× Dice Roll</span></div>
          </div>
        )}

        {property.isMortgaged && (
          <div className="deed-mortgaged-banner">
            <Lock size={14} /> Mortgaged — no rent collected
          </div>
        )}
      </div>

      <div className="title-deed-actions">
        {canBuy && gameState.phase === 'auction' && (
          <button
            className="deed-btn deed-btn-primary"
            onClick={() => {
              onAction('buyProperty', { propertyId: property.id });
              onClose();
            }}
          >
            Buy for {formatMoney(property.price)}
          </button>
        )}
        {isOwner && property.type === PropertyTypeEnum.STREET && !property.isMortgaged && (
          <>
            {property.houses < 5 && (
              <button
                className="deed-btn deed-btn-success"
                onClick={() => onAction('buildHouse', { propertyId: property.id })}
              >
                Build House ({formatMoney(property.houseCost)})
              </button>
            )}
            {property.houses > 0 && (
              <button
                className="deed-btn deed-btn-secondary"
                onClick={() => onAction('sellHouse', { propertyId: property.id })}
              >
                Sell House ({formatMoney(Math.floor(property.houseCost / 2))})
              </button>
            )}
          </>
        )}
        {isOwner && !property.isMortgaged && property.houses === 0 && (
          <button
            className="deed-btn deed-btn-warning"
            onClick={() => onAction('mortgageProperty', { propertyId: property.id })}
          >
            Mortgage ({formatMoney(property.mortgageValue)})
          </button>
        )}
        {isOwner && property.isMortgaged && (
          <button
            className="deed-btn deed-btn-primary"
            onClick={() => onAction('unmortgageProperty', { propertyId: property.id })}
          >
            Unmortgage ({formatMoney(Math.ceil(property.mortgageValue * 1.1))})
          </button>
        )}
        <button className="deed-btn deed-btn-ghost" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
};
