import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AuctionModal } from './AuctionModal';
import {
  DEFAULT_RULES_CONFIG,
  GamePhase,
  PropertyGroup,
  PropertyType,
  type Auction,
  type GameState,
  type Player,
  type Property,
} from '@greedstreet/shared';

const player: Player = {
  id: 'player-1',
  name: 'Player One',
  color: '#10B981',
  money: 1500,
  position: 0,
  properties: [],
  inJail: false,
  jailTurns: 0,
  getOutOfJailFreeCards: 0,
  isBankrupt: false,
  isAI: false,
  netWorth: 1500,
};

const property: Property = {
  id: 'property-1',
  boardPosition: 1,
  name: 'Mediterranean Avenue',
  type: PropertyType.STREET,
  group: PropertyGroup.BROWN,
  price: 60,
  mortgageValue: 30,
  rent: [2, 10, 30, 90, 160, 250],
  houseCost: 50,
  ownerId: null,
  houses: 0,
  isMortgaged: false,
};

const auction: Auction = {
  id: 'auction-1',
  propertyId: property.id,
  currentBid: 0,
  currentBidderId: null,
  bidders: [player.id],
  isOpenBidding: false,
  startedAt: Date.now(),
  endsAt: Date.now() + 30_000,
  status: 'active',
};

const gameState: GameState = {
  id: 'game-1',
  phase: GamePhase.AUCTION,
  rulesConfig: { ...DEFAULT_RULES_CONFIG },
  board: [property],
  players: [player],
  currentPlayerIndex: 0,
  turn: 1,
  doublesCount: 0,
  chanceDeck: [],
  communityChestDeck: [],
  chanceDiscard: [],
  communityChestDiscard: [],
  freeParkingJackpot: 0,
  moveLog: [],
  createdAt: Date.now(),
  activeAuction: auction,
};

describe('AuctionModal countdown', () => {
  it('uses the 30-second auction timeout by default', () => {
    render(
      <AuctionModal
        open
        gameState={gameState}
        currentPlayer={player}
        localPlayerId={player.id}
        activeAuction={auction}
        auctionOpenBidding={false}
        auctionPassedPlayerIds={[]}
        isMyTurn
        glassButtonClass=""
        onMinimize={() => {}}
        onBuyProperty={() => {}}
        onStartOpenAuction={() => {}}
        onAuctionBid={() => {}}
        onPassAuction={() => {}}
      />
    );

    expect(screen.getByText('30s left')).toBeInTheDocument();
  });

  it('allows any player who can afford a property to Leave / Skip instead of forcing an auction', () => {
    render(
      <AuctionModal
        open
        gameState={gameState}
        currentPlayer={player}
        localPlayerId={player.id}
        activeAuction={auction}
        auctionOpenBidding={false}
        auctionPassedPlayerIds={[]}
        isMyTurn
        glassButtonClass=""
        onMinimize={() => {}}
        onBuyProperty={() => {}}
        onStartOpenAuction={() => {}}
        onAuctionBid={() => {}}
        onPassAuction={() => {}}
      />
    );

    expect(screen.getByRole('button', { name: /BUY NOW FOR/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Leave \/ Skip Property/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Live Auction/i })).toBeInTheDocument();
  });
});
