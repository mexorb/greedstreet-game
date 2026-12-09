// Centralized Mock Data for Offline Development
// ============================================
// Single source of truth for all mock data used in development

import { 
  Lobby, 
  LobbyPlayer, 
  LobbyStatus, 
  RulesConfig, 
  UUID, 
  GameState, 
  Player,
  Property,
  Card,
  DiceRoll,
  DEFAULT_RULES_CONFIG,
  createUUID,
  PropertyType,
  PropertyGroup,
  GamePhase,
  CardAction,
  TradeOffer,
  Auction,
} from '@monopoly/shared';

// Fixed UUIDs for mock lobbies (so they can be accessed directly via URL)
const MOCK_LOBBY_IDS = {
  CLASSIC: 'f313562a-2bfd-4e89-963c-a7f674c89746' as UUID,
  SPEED_RUN: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' as UUID,
  PRIVATE: '12345678-1234-1234-1234-123456789012' as UUID,
};

const MOCK_PLAYER_IDS = {
  PLAYER1: 'p1p1p1p1-p1p1-p1p1-p1p1-p1p1p1p1p1p1' as UUID,
  PLAYER2: 'p2p2p2p2-p2p2-p2p2-p2p2-p2p2p2p2p2p2' as UUID,
  PLAYER3: 'p3p3p3p3-p3p3-p3p3-p3p3-p3p3p3p3p3p3' as UUID,
  PLAYER4: 'p4p4p4p4-p4p4-p4p4-p4p4-p4p4p4p4p4p4' as UUID,
  SPEED_RUNNER: 'sr1sr1sr1-sr1s-r1sr-sr1s-r1sr1sr1sr1sr' as UUID,
  HOST: 'h0h0h0h0-h0h0-h0h0-h0h0-h0h0h0h0h0h0' as UUID,
  FRIEND1: 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1' as UUID,
  FRIEND2: 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2' as UUID,
  FRIEND3: 'f3f3f3f3-f3f3-f3f3-f3f3-f3f3f3f3f3f3' as UUID,
};

const MOCK_USER_IDS = {
  USER1: 'u1u1u1u1-u1u1-u1u1-u1u1-u1u1u1u1u1u1' as UUID,
  USER2: 'u2u2u2u2-u2u2-u2u2-u2u2-u2u2u2u2u2u2' as UUID,
  USER3: 'u3u3u3u3-u3u3-u3u3-u3u3-u3u3u3u3u3u3' as UUID,
  USER4: 'u4u4u4u4-u4u4-u4u4-u4u4-u4u4u4u4u4u4' as UUID,
  SPEED_USER: 'sususu1-susu-susu-susu-susususususu' as UUID,
  HOST_USER: 'hu1hu1hu1-hu1h-u1hu-hu1h-hu1hu1hu1hu1' as UUID,
  FRIEND1_USER: 'fu1fu1fu1-fu1f-u1fu-fu1f-fu1fu1fu1fu1' as UUID,
  FRIEND2_USER: 'fu2fu2fu2-fu2f-u2fu-fu2f-fu2fu2fu2fu2' as UUID,
  FRIEND3_USER: 'fu3fu3fu3-fu3f-u3fu-fu3f-fu3fu3fu3fu3' as UUID,
};

// ============================================
// Mock Lobbies
// ============================================

export const MOCK_LOBBIES: Lobby[] = [
  {
    id: MOCK_LOBBY_IDS.CLASSIC,
    code: 'ABC123',
    hostId: MOCK_USER_IDS.USER1,
    name: 'Classic Monopoly',
    isPrivate: false,
    maxPlayers: 4,
    rulesConfig: DEFAULT_RULES_CONFIG,
    status: LobbyStatus.WAITING,
    players: [
      {
        id: MOCK_PLAYER_IDS.PLAYER1,
        userId: MOCK_USER_IDS.USER1,
        name: 'Player1',
        color: '#FF0000',
        playerIndex: 0,
        isReady: true,
        isAI: false,
        joinedAt: Date.now() - 300000,
      },
      {
        id: MOCK_PLAYER_IDS.PLAYER2,
        userId: MOCK_USER_IDS.USER2,
        name: 'Player2',
        color: '#0000FF',
        playerIndex: 1,
        isReady: true,
        isAI: false,
        joinedAt: Date.now() - 240000,
      },
    ],
    createdAt: Date.now() - 360000,
    updatedAt: Date.now() - 240000,
  },
  {
    id: MOCK_LOBBY_IDS.SPEED_RUN,
    code: 'XYZ789',
    hostId: MOCK_USER_IDS.SPEED_USER,
    name: 'Speed Run (House Rules)',
    isPrivate: false,
    maxPlayers: 6,
    rulesConfig: {
      ...DEFAULT_RULES_CONFIG,
      startingMoney: 2000,
      freeParkingJackpot: true,
      auctionOnDecline: false,
    },
    status: LobbyStatus.WAITING,
    players: [
      {
        id: MOCK_PLAYER_IDS.SPEED_RUNNER,
        userId: MOCK_USER_IDS.SPEED_USER,
        name: 'SpeedRunner',
        color: '#00FF00',
        playerIndex: 0,
        isReady: true,
        isAI: false,
        joinedAt: Date.now() - 180000,
      },
    ],
    createdAt: Date.now() - 200000,
    updatedAt: Date.now() - 180000,
  },
  {
    id: MOCK_LOBBY_IDS.PRIVATE,
    code: 'VIP456',
    hostId: MOCK_USER_IDS.HOST_USER,
    name: 'Private Game - Friends Only',
    isPrivate: true,
    maxPlayers: 4,
    rulesConfig: DEFAULT_RULES_CONFIG,
    status: LobbyStatus.IN_GAME,
    players: [
      {
        id: MOCK_PLAYER_IDS.HOST,
        userId: MOCK_USER_IDS.HOST_USER,
        name: 'Host',
        color: '#FF0000',
        playerIndex: 0,
        isReady: true,
        isAI: false,
        joinedAt: Date.now() - 600000,
      },
      {
        id: MOCK_PLAYER_IDS.FRIEND1,
        userId: MOCK_USER_IDS.FRIEND1_USER,
        name: 'Friend1',
        color: '#0000FF',
        playerIndex: 1,
        isReady: true,
        isAI: false,
        joinedAt: Date.now() - 540000,
      },
      {
        id: MOCK_PLAYER_IDS.FRIEND2,
        userId: MOCK_USER_IDS.FRIEND2_USER,
        name: 'Friend2',
        color: '#00FF00',
        playerIndex: 2,
        isReady: true,
        isAI: false,
        joinedAt: Date.now() - 480000,
      },
      {
        id: MOCK_PLAYER_IDS.FRIEND3,
        userId: MOCK_USER_IDS.FRIEND3_USER,
        name: 'Friend3',
        color: '#FFFF00',
        playerIndex: 3,
        isReady: true,
        isAI: false,
        joinedAt: Date.now() - 420000,
      },
    ],
    gameId: 'g1g1g1g1-g1g1-g1g1-g1g1-g1g1g1g1g1g1' as UUID,
    createdAt: Date.now() - 720000,
    updatedAt: Date.now() - 420000,
  },
];

// ============================================
// Mock Game State
// ============================================

export const createMockGameState = (lobby: Lobby): GameState => {
  const players: Player[] = lobby.players.map((lp, index) => ({
    id: lp.id,
    userId: lp.userId,
    name: lp.name,
    color: lp.color,
    money: DEFAULT_RULES_CONFIG.startingMoney,
    position: 0,
    properties: [],
    netWorth: DEFAULT_RULES_CONFIG.startingMoney,
    inJail: false,
    jailTurns: 0,
    getOutOfJailFreeCards: 0,
    isBankrupt: false,
    isAI: lp.isAI,
    aiDifficulty: lp.aiDifficulty,
  }));

  return {
    id: lobby.gameId || createUUID(),
    lobbyId: lobby.id,
    players,
    currentPlayerIndex: 0,
    turn: 1,
    phase: GamePhase.PLAYING,
    board: createMockBoard(),
    rulesConfig: lobby.rulesConfig,
    moveLog: [],
    activeTrade: undefined,
    activeAuction: undefined,
    winnerId: undefined,
    createdAt: Date.now(),
    startedAt: Date.now(),
    endedAt: undefined,
    diceRoll: undefined,
    doublesCount: 0,
    chanceDeck: MOCK_CHANCE_CARDS,
    communityChestDeck: MOCK_COMMUNITY_CHEST_CARDS,
    chanceDiscard: [],
    communityChestDiscard: [],
    freeParkingJackpot: 0,
    pendingJailDecisionPlayerId: undefined,
  };
};

// ============================================
// Mock Board (using actual Property type from shared)
// ============================================

export const createMockBoard = (): Property[] => [
  { 
    id: createUUID(), 
    boardPosition: 0, 
    name: 'GO', 
    type: PropertyType.SPECIAL, 
    group: null, 
    price: 0, 
    mortgageValue: 0,
    rent: [0, 0, 0, 0, 0, 0], 
    houseCost: 0,
    ownerId: null, 
    houses: 0, 
    isMortgaged: false 
  },
  { 
    id: createUUID(), 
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
    isMortgaged: false 
  },
  { 
    id: createUUID(), 
    boardPosition: 2, 
    name: 'Community Chest', 
    type: PropertyType.SPECIAL, 
    group: null, 
    price: 0, 
    mortgageValue: 0,
    rent: [0, 0, 0, 0, 0, 0], 
    houseCost: 0,
    ownerId: null, 
    houses: 0, 
    isMortgaged: false 
  },
  { 
    id: createUUID(), 
    boardPosition: 3, 
    name: 'Baltic Avenue', 
    type: PropertyType.STREET, 
    group: PropertyGroup.BROWN, 
    price: 60, 
    mortgageValue: 30,
    rent: [4, 20, 60, 180, 320, 450], 
    houseCost: 50,
    ownerId: null, 
    houses: 0, 
    isMortgaged: false 
  },
  { 
    id: createUUID(), 
    boardPosition: 4, 
    name: 'Income Tax', 
    type: PropertyType.SPECIAL, 
    group: null, 
    price: 0, 
    mortgageValue: 0,
    rent: [0, 0, 0, 0, 0, 0], 
    houseCost: 0,
    ownerId: null, 
    houses: 0, 
    isMortgaged: false 
  },
  { 
    id: createUUID(), 
    boardPosition: 5, 
    name: 'Reading Railroad', 
    type: PropertyType.RAILROAD, 
    group: PropertyGroup.RAILROAD, 
    price: 200, 
    mortgageValue: 100,
    rent: [25, 50, 100, 200, 0, 0], 
    houseCost: 0,
    ownerId: null, 
    houses: 0, 
    isMortgaged: false 
  },
  { 
    id: createUUID(), 
    boardPosition: 6, 
    name: 'Oriental Avenue', 
    type: PropertyType.STREET, 
    group: PropertyGroup.LIGHT_BLUE, 
    price: 100, 
    mortgageValue: 50,
    rent: [6, 30, 90, 270, 400, 550], 
    houseCost: 50,
    ownerId: null, 
    houses: 0, 
    isMortgaged: false 
  },
  { 
    id: createUUID(), 
    boardPosition: 7, 
    name: 'Chance', 
    type: PropertyType.SPECIAL, 
    group: null, 
    price: 0, 
    mortgageValue: 0,
    rent: [0, 0, 0, 0, 0, 0], 
    houseCost: 0,
    ownerId: null, 
    houses: 0, 
    isMortgaged: false 
  },
  { 
    id: createUUID(), 
    boardPosition: 8, 
    name: 'Vermont Avenue', 
    type: PropertyType.STREET, 
    group: PropertyGroup.LIGHT_BLUE, 
    price: 100, 
    mortgageValue: 50,
    rent: [6, 30, 90, 270, 400, 550], 
    houseCost: 50,
    ownerId: null, 
    houses: 0, 
    isMortgaged: false 
  },
  { 
    id: createUUID(), 
    boardPosition: 9, 
    name: 'Connecticut Avenue', 
    type: PropertyType.STREET, 
    group: PropertyGroup.LIGHT_BLUE, 
    price: 120, 
    mortgageValue: 60,
    rent: [8, 40, 100, 300, 450, 600], 
    houseCost: 50,
    ownerId: null, 
    houses: 0, 
    isMortgaged: false 
  },
  { 
    id: createUUID(), 
    boardPosition: 10, 
    name: 'Jail / Just Visiting', 
    type: PropertyType.SPECIAL, 
    group: null, 
    price: 0, 
    mortgageValue: 0,
    rent: [0, 0, 0, 0, 0, 0], 
    houseCost: 0,
    ownerId: null, 
    houses: 0, 
    isMortgaged: false 
  },
  // ... add remaining 30 properties for a complete board
];

// ============================================
// Mock Cards (using actual CardAction type from shared)
// ============================================

export const MOCK_CHANCE_CARDS: Card[] = [
  { id: createUUID(), type: 'chance', text: 'Advance to GO (Collect $200)', action: { type: 'advanceTo', target: 0, collectGo: true } },
  { id: createUUID(), type: 'chance', text: 'Advance to Illinois Ave', action: { type: 'advanceTo', target: 24 } },
  { id: createUUID(), type: 'chance', text: 'Advance to St. Charles Place', action: { type: 'advanceTo', target: 11 } },
  { id: createUUID(), type: 'chance', text: 'Advance to nearest Utility', action: { type: 'advanceToNearest', targetType: PropertyType.UTILITY, multiplier: 10 } },
  { id: createUUID(), type: 'chance', text: 'Advance to nearest Railroad', action: { type: 'advanceToNearest', targetType: PropertyType.RAILROAD, multiplier: 2 } },
  { id: createUUID(), type: 'chance', text: 'Bank pays you dividend of $50', action: { type: 'receiveMoney', amount: 50 } },
  { id: createUUID(), type: 'chance', text: 'Get Out of Jail Free', action: { type: 'getOutOfJailFree' } },
  { id: createUUID(), type: 'chance', text: 'Go back 3 spaces', action: { type: 'moveRelative', spaces: -3 } },
  { id: createUUID(), type: 'chance', text: 'Go to Jail', action: { type: 'goToJail' } },
  { id: createUUID(), type: 'chance', text: 'Make general repairs on all your property', action: { type: 'payPerHouseHotel', perHouse: 25, perHotel: 100 } },
  { id: createUUID(), type: 'chance', text: 'Pay poor tax of $15', action: { type: 'payMoney', amount: 15 } },
  { id: createUUID(), type: 'chance', text: 'Take a trip to Reading Railroad', action: { type: 'advanceTo', target: 5 } },
  { id: createUUID(), type: 'chance', text: 'Take a walk on the Boardwalk', action: { type: 'advanceTo', target: 39 } },
  { id: createUUID(), type: 'chance', text: 'You have been elected Chairman of the Board', action: { type: 'payEachPlayer', amount: 50 } },
  { id: createUUID(), type: 'chance', text: 'Your building loan matures', action: { type: 'receiveMoney', amount: 150 } },
  { id: createUUID(), type: 'chance', text: 'You have won a crossword competition', action: { type: 'receiveMoney', amount: 100 } },
];

export const MOCK_COMMUNITY_CHEST_CARDS: Card[] = [
  { id: createUUID(), type: 'communityChest', text: 'Advance to GO (Collect $200)', action: { type: 'advanceTo', target: 0, collectGo: true } },
  { id: createUUID(), type: 'communityChest', text: 'Bank error in your favor', action: { type: 'receiveMoney', amount: 200 } },
  { id: createUUID(), type: 'communityChest', text: "Doctor's fee", action: { type: 'payMoney', amount: 50 } },
  { id: createUUID(), type: 'communityChest', text: 'From sale of stock you get $50', action: { type: 'receiveMoney', amount: 50 } },
  { id: createUUID(), type: 'communityChest', text: 'Get Out of Jail Free', action: { type: 'getOutOfJailFree' } },
  { id: createUUID(), type: 'communityChest', text: 'Go to Jail', action: { type: 'goToJail' } },
  { id: createUUID(), type: 'communityChest', text: "Grand Opera Night", action: { type: 'payEachPlayer', amount: 50 } },
  { id: createUUID(), type: 'communityChest', text: 'Holiday Fund matures', action: { type: 'receiveMoney', amount: 100 } },
  { id: createUUID(), type: 'communityChest', text: 'Income tax refund', action: { type: 'receiveMoney', amount: 20 } },
  { id: createUUID(), type: 'communityChest', text: 'It is your birthday', action: { type: 'receiveFromEachPlayer', amount: 10 } },
  { id: createUUID(), type: 'communityChest', text: 'Life insurance matures', action: { type: 'receiveMoney', amount: 100 } },
  { id: createUUID(), type: 'communityChest', text: 'Pay hospital fees', action: { type: 'payMoney', amount: 100 } },
  { id: createUUID(), type: 'communityChest', text: 'Pay school fees', action: { type: 'payMoney', amount: 50 } },
  { id: createUUID(), type: 'communityChest', text: 'Receive $25 consultancy fee', action: { type: 'receiveMoney', amount: 25 } },
  { id: createUUID(), type: 'communityChest', text: 'You are assessed for street repairs', action: { type: 'payPerHouseHotel', perHouse: 40, perHotel: 115 } },
  { id: createUUID(), type: 'communityChest', text: 'You have won second prize in a beauty contest', action: { type: 'receiveMoney', amount: 10 } },
  { id: createUUID(), type: 'communityChest', text: 'You inherit $100', action: { type: 'receiveMoney', amount: 100 } },
];

// ============================================
// Helper Functions
// ============================================

export const getMockLobbyById = (lobbyId: UUID): Lobby | undefined => {
  return MOCK_LOBBIES.find(l => l.id === lobbyId);
};

export const getMockLobbyByCode = (code: string): Lobby | undefined => {
  return MOCK_LOBBIES.find(l => l.code === code.toUpperCase());
};

export const getMockLobbies = (): Lobby[] => {
  return [...MOCK_LOBBIES];
};

export const createMockPlayer = (name: string, lobby: Lobby): LobbyPlayer => ({
  id: createUUID(),
  userId: createUUID(),
  name,
  color: ['#FF0000', '#0000FF', '#00FF00', '#FFFF00', '#FF00FF', '#00FFFF'][lobby.players.length % 6],
  playerIndex: lobby.players.length,
  isReady: true,
  isAI: false,
  joinedAt: Date.now(),
});