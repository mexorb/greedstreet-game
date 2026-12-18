// Game Constants

export const GAME_CONSTANTS = {
  // Board
  BOARD_SIZE: 40,
  GO_POSITION: 0,
  JAIL_POSITION: 10,
  FREE_PARKING_POSITION: 20,
  GO_TO_JAIL_POSITION: 30,

  // Money
  STARTING_MONEY: 1500,
  GO_SALARY: 200,
  INCOME_TAX: 200,
  LUXURY_TAX: 100,
  JAIL_BAIL: 100,

  // Jail
  MAX_JAIL_TURNS: 3,
  DOUBLE_ROLL_JAIL_FREE: true,

  // Building
  MAX_HOUSES: 32,
  MAX_HOTELS: 12,
  HOUSES_PER_HOTEL: 4,

  // Players
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 8,
  DEFAULT_PLAYER_COLORS: [
    '#FF0000', // Red
    '#0000FF', // Blue
    '#00FF00', // Green
    '#FFFF00', // Yellow
    '#FF00FF', // Magenta
    '#00FFFF', // Cyan
    '#FFA500', // Orange
    '#800080', // Purple
  ],

  // Game
  DOUBLES_MAX: 3,
  MAX_TURNS_PER_GAME: 1000, // Prevent infinite games
  TURN_TIMEOUT_MS: 60000, // 1 minute per turn
  TRADE_TIMEOUT_MS: 30000, // 30 seconds for trade response
  AUCTION_TIMEOUT_MS: 12000, // 12 seconds for live auction bidding

  // AI
  AI_MOVE_DELAY_MS: 500, // Minimum delay for AI moves (feel natural)
  AI_MAX_THINK_TIME_MS: 5000, // Maximum time AI can think

  // Networking
  RECONNECT_WINDOW_MS: 30000, // Time to reconnect before forfeit
  HEARTBEAT_INTERVAL_MS: 10000, // WebSocket heartbeat
  MAX_MESSAGE_SIZE: 1024 * 1024, // 1MB max message

  // Lobby
  LOBBY_CODE_LENGTH: 6,
  LOBBY_CODE_CHARS: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', // No confusing chars
  MAX_LOBBY_PLAYERS: 8,
  LOBBY_IDLE_TIMEOUT_MS: 300000, // 5 minutes

  // Tournament
  TOURNAMENT_MIN_PLAYERS: 4,
  TOURNAMENT_MAX_PLAYERS: 64,
  SWISS_ROUNDS: 5,

  // Rating
  INITIAL_RATING: 1200,
  INITIAL_RD: 350,
  INITIAL_VOLATILITY: 0.06,
} as const;

// Property Types
export enum PropertyType {
  STREET = 'street',
  RAILROAD = 'railroad',
  UTILITY = 'utility',
  SPECIAL = 'special', // Go, Jail, Free Parking, Go to Jail, Tax
}

// Property Groups (Color Groups)
export enum PropertyGroup {
  BROWN = 'brown',
  LIGHT_BLUE = 'lightBlue',
  PINK = 'pink',
  ORANGE = 'orange',
  RED = 'red',
  YELLOW = 'yellow',
  GREEN = 'green',
  DARK_BLUE = 'darkBlue',
  RAILROAD = 'railroad',
  UTILITY = 'utility',
}

// Card Types
export enum CardType {
  CHANCE = 'chance',
  COMMUNITY_CHEST = 'communityChest',
}

// Game Phases
export enum GamePhase {
  LOBBY = 'lobby',
  SETUP = 'setup',
  PLAYING = 'playing',
  AUCTION = 'auction',
  TRADING = 'trading',
  JAIL_DECISION = 'jailDecision',
  TURN_END = 'turnEnd',
  GAME_OVER = 'gameOver',
}

// Player Actions
export enum PlayerAction {
  ROLL_DICE = 'rollDice',
  BUY_PROPERTY = 'buyProperty',
  START_AUCTION = 'startAuction',
  PASS_AUCTION = 'passAuction',
  AUCTION_BID = 'auctionBid',
  PAY_JAIL_BAIL = 'payJailBail',
  USE_GET_OUT_OF_JAIL_FREE = 'useGetOutOfJailFree',
  BUILD_HOUSE = 'buildHouse',
  SELL_HOUSE = 'sellHouse',
  MORTGAGE_PROPERTY = 'mortgageProperty',
  UNMORTGAGE_PROPERTY = 'unmortgageProperty',
  PROPOSE_TRADE = 'proposeTrade',
  ACCEPT_TRADE = 'acceptTrade',
  REJECT_TRADE = 'rejectTrade',
  EXPIRE_TRADE = 'expireTrade',
  END_TURN = 'endTurn',
  DECLARE_BANKRUPTCY = 'declareBankruptcy',
  COLLECT_RENT = 'collectRent',
  EXPIRE_RENT = 'expireRent',
}

// Dice
export const DICE_SIDES = 6;
export const DOUBLES_MAX = 3; // 3 doubles = go to jail

// GREEDSTREET 40-space board layout (0-indexed)
export const STANDARD_BOARD = [
  { position: 0, name: 'GO', landmark: 'Collect $200', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 1, name: 'SUNSET AVE', landmark: 'Brown District', type: PropertyType.STREET, group: PropertyGroup.BROWN, price: 60, rent: [2, 10, 30, 90, 160, 250], houseCost: 50 },
  { position: 2, name: 'COMMUNITY CHEST', landmark: 'Draw Card', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 3, name: 'OLD HARBOR', landmark: 'Brown District', type: PropertyType.STREET, group: PropertyGroup.BROWN, price: 60, rent: [4, 20, 60, 180, 320, 450], houseCost: 50 },
  { position: 4, name: 'INCOME TAX', landmark: 'Pay $200', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 5, name: 'HARBOR RAIL', landmark: 'City Transit', type: PropertyType.RAILROAD, group: PropertyGroup.RAILROAD, price: 200, rent: [25, 50, 100, 200, 0, 0] },
  { position: 6, name: 'SKYLINE RD', landmark: 'Sky Blue Row', type: PropertyType.STREET, group: PropertyGroup.LIGHT_BLUE, price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { position: 7, name: 'CHANCE', landmark: 'Draw Card', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 8, name: 'METRO LANE', landmark: 'Sky Blue Row', type: PropertyType.STREET, group: PropertyGroup.LIGHT_BLUE, price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { position: 9, name: 'BAYVIEW BLVD', landmark: 'Sky Blue Row', type: PropertyType.STREET, group: PropertyGroup.LIGHT_BLUE, price: 120, rent: [8, 40, 100, 300, 450, 600], houseCost: 50 },
  { position: 10, name: 'JAIL', landmark: 'Just Visiting', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 11, name: 'NEON PLAZA', landmark: 'Magenta Quarter', type: PropertyType.STREET, group: PropertyGroup.PINK, price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { position: 12, name: 'POWER GRID', landmark: 'Electric Utility', type: PropertyType.UTILITY, group: PropertyGroup.UTILITY, price: 150, rent: [0, 0, 0, 0, 0, 0] },
  { position: 13, name: 'VELVET ST', landmark: 'Magenta Quarter', type: PropertyType.STREET, group: PropertyGroup.PINK, price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { position: 14, name: 'STARLIGHT AVE', landmark: 'Magenta Quarter', type: PropertyType.STREET, group: PropertyGroup.PINK, price: 160, rent: [12, 60, 180, 500, 700, 900], houseCost: 100 },
  { position: 15, name: 'MIDTOWN RAIL', landmark: 'City Transit', type: PropertyType.RAILROAD, group: PropertyGroup.RAILROAD, price: 200, rent: [25, 50, 100, 200, 0, 0] },
  { position: 16, name: 'MIDTOWN', landmark: 'Orange Strip', type: PropertyType.STREET, group: PropertyGroup.ORANGE, price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { position: 17, name: 'COMMUNITY CHEST', landmark: 'Draw Card', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 18, name: 'BRICKYARD', landmark: 'Orange Strip', type: PropertyType.STREET, group: PropertyGroup.ORANGE, price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { position: 19, name: 'UPTOWN SQ', landmark: 'Orange Strip', type: PropertyType.STREET, group: PropertyGroup.ORANGE, price: 200, rent: [16, 80, 220, 600, 800, 1000], houseCost: 100 },
  { position: 20, name: 'FREE PARKING', landmark: 'Rest & Jackpot', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 21, name: 'RUBY ROW', landmark: 'Red Avenue', type: PropertyType.STREET, group: PropertyGroup.RED, price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { position: 22, name: 'CHANCE', landmark: 'Draw Card', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 23, name: 'CRIMSON AVE', landmark: 'Red Avenue', type: PropertyType.STREET, group: PropertyGroup.RED, price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { position: 24, name: 'APEX BLVD', landmark: 'Red Avenue', type: PropertyType.STREET, group: PropertyGroup.RED, price: 240, rent: [20, 100, 300, 750, 925, 1100], houseCost: 150 },
  { position: 25, name: 'CENTRAL RAIL', landmark: 'City Transit', type: PropertyType.RAILROAD, group: PropertyGroup.RAILROAD, price: 200, rent: [25, 50, 100, 200, 0, 0] },
  { position: 26, name: 'SOLAR PKWY', landmark: 'Gold Mile', type: PropertyType.STREET, group: PropertyGroup.YELLOW, price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { position: 27, name: 'AMBER WALK', landmark: 'Gold Mile', type: PropertyType.STREET, group: PropertyGroup.YELLOW, price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { position: 28, name: 'WATER WORKS', landmark: 'Water Utility', type: PropertyType.UTILITY, group: PropertyGroup.UTILITY, price: 150, rent: [0, 0, 0, 0, 0, 0] },
  { position: 29, name: 'GOLD TOWER', landmark: 'Gold Mile', type: PropertyType.STREET, group: PropertyGroup.YELLOW, price: 280, rent: [24, 120, 360, 850, 1025, 1200], houseCost: 150 },
  { position: 30, name: 'GO TO JAIL', landmark: 'Lockup', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 31, name: 'EMERALD ST', landmark: 'Emerald Park', type: PropertyType.STREET, group: PropertyGroup.GREEN, price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { position: 32, name: 'CROWN HILL', landmark: 'Emerald Park', type: PropertyType.STREET, group: PropertyGroup.GREEN, price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { position: 33, name: 'COMMUNITY CHEST', landmark: 'Draw Card', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 34, name: 'ROYAL CREST', landmark: 'Emerald Park', type: PropertyType.STREET, group: PropertyGroup.GREEN, price: 320, rent: [28, 150, 450, 1000, 1200, 1400], houseCost: 200 },
  { position: 35, name: 'EXPRESS RAIL', landmark: 'City Transit', type: PropertyType.RAILROAD, group: PropertyGroup.RAILROAD, price: 200, rent: [25, 50, 100, 200, 0, 0] },
  { position: 36, name: 'CHANCE', landmark: 'Draw Card', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 37, name: 'DIAMOND ROW', landmark: 'Prestige District', type: PropertyType.STREET, group: PropertyGroup.DARK_BLUE, price: 350, rent: [35, 175, 500, 1100, 1300, 1500], houseCost: 200 },
  { position: 38, name: 'LUXURY TAX', landmark: 'Pay $100', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 39, name: 'GREEDSTREET', landmark: 'Prestige District', type: PropertyType.STREET, group: PropertyGroup.DARK_BLUE, price: 400, rent: [50, 200, 600, 1200, 1600, 2000], houseCost: 200 },
];

// Standard Chance Cards
export const STANDARD_CHANCE_CARDS = [
  { id: 'c1', text: 'Advance to GO (Collect $200)', action: { type: 'advanceTo' as const, target: 0, collectGo: true } },
  { id: 'c2', text: 'Advance to APEX BLVD', action: { type: 'advanceTo' as const, target: 24 } },
  { id: 'c3', text: 'Advance to NEON PLAZA', action: { type: 'advanceTo' as const, target: 11 } },
  { id: 'c4', text: 'Advance to nearest Utility (Power / Water)', action: { type: 'advanceToNearest' as const, targetType: PropertyType.UTILITY, multiplier: 10 } },
  { id: 'c5', text: 'Advance to nearest Railroad', action: { type: 'advanceToNearest' as const, targetType: PropertyType.RAILROAD, multiplier: 2 } },
  { id: 'c6', text: 'Advance to nearest Railroad', action: { type: 'advanceToNearest' as const, targetType: PropertyType.RAILROAD, multiplier: 2 } },
  { id: 'c7', text: 'Bank pays you dividend of $50', action: { type: 'receiveMoney' as const, amount: 50 } },
  { id: 'c8', text: 'Get Out of Jail Free', action: { type: 'getOutOfJailFree' as const } },
  { id: 'c9', text: 'Go Back 3 Spaces', action: { type: 'moveRelative' as const, spaces: -3 } },
  { id: 'c10', text: 'Go to Jail', action: { type: 'goToJail' as const } },
  { id: 'c11', text: 'Make general repairs on all your property ($25/house, $100/hotel)', action: { type: 'payPerHouseHotel' as const, perHouse: 25, perHotel: 100 } },
  { id: 'c12', text: 'Pay speeding fine of $15', action: { type: 'payMoney' as const, amount: 15 } },
  { id: 'c13', text: 'Take a trip to HARBOR RAIL', action: { type: 'advanceTo' as const, target: 5 } },
  { id: 'c14', text: 'Take a walk on GREEDSTREET', action: { type: 'advanceTo' as const, target: 39 } },
  { id: 'c15', text: 'Elected Chairman of the Board — pay each player $50', action: { type: 'payEachPlayer' as const, amount: 50 } },
  { id: 'c16', text: 'Your building loan matures (Collect $150)', action: { type: 'receiveMoney' as const, amount: 150 } },
];

// Standard Community Chest Cards
export const STANDARD_COMMUNITY_CHEST_CARDS = [
  { id: 'cc1', text: 'Advance to GO (Collect $200)', action: { type: 'advanceTo' as const, target: 0, collectGo: true } },
  { id: 'cc2', text: 'Bank error in your favor (Collect $200)', action: { type: 'receiveMoney' as const, amount: 200 } },
  { id: 'cc3', text: 'Doctor\'s fee (Pay $50)', action: { type: 'payMoney' as const, amount: 50 } },
  { id: 'cc4', text: 'From sale of stock you get $50', action: { type: 'receiveMoney' as const, amount: 50 } },
  { id: 'cc5', text: 'Get Out of Jail Free', action: { type: 'getOutOfJailFree' as const } },
  { id: 'cc6', text: 'Grand Opera Night — collect $50 from each player', action: { type: 'receiveFromEachPlayer' as const, amount: 50 } },
  { id: 'cc7', text: 'Holiday Fund matures (Collect $100)', action: { type: 'receiveMoney' as const, amount: 100 } },
  { id: 'cc8', text: 'Income tax refund (Collect $20)', action: { type: 'receiveMoney' as const, amount: 20 } },
  { id: 'cc9', text: 'It is your birthday — collect $10 from each player', action: { type: 'receiveFromEachPlayer' as const, amount: 10 } },
  { id: 'cc10', text: 'Life insurance matures (Collect $100)', action: { type: 'receiveMoney' as const, amount: 100 } },
  { id: 'cc11', text: 'Pay hospital fees ($100)', action: { type: 'payMoney' as const, amount: 100 } },
  { id: 'cc12', text: 'Pay school fees ($50)', action: { type: 'payMoney' as const, amount: 50 } },
  { id: 'cc13', text: 'Receive $25 consultancy fee', action: { type: 'receiveMoney' as const, amount: 25 } },
  { id: 'cc14', text: 'You are assessed for street repairs ($40/house, $115/hotel)', action: { type: 'payPerHouseHotel' as const, perHouse: 40, perHotel: 115 } },
  { id: 'cc15', text: 'You won second prize in a beauty contest (Collect $10)', action: { type: 'receiveMoney' as const, amount: 10 } },
  { id: 'cc16', text: 'You inherit $100', action: { type: 'receiveMoney' as const, amount: 100 } },
];

// Indian Edition (Vyapar) Board Layout (0-indexed)
export const INDIAN_BOARD = [
  { position: 0, name: 'START', landmark: 'Collect ₹200', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 1, name: 'SRINAGAR', landmark: 'Dal Lake', type: PropertyType.STREET, group: PropertyGroup.BROWN, price: 60, rent: [2, 10, 30, 90, 160, 250], houseCost: 50 },
  { position: 2, name: 'COMMUNITY CHEST', landmark: 'Samaj Seva', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 3, name: 'AMRITSAR', landmark: 'Golden Temple', type: PropertyType.STREET, group: PropertyGroup.BROWN, price: 60, rent: [4, 20, 60, 180, 320, 450], houseCost: 50 },
  { position: 4, name: 'INCOME TAX', landmark: 'Pay ₹200', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 5, name: 'DELHI JN.', landmark: 'Indian Railways', type: PropertyType.RAILROAD, group: PropertyGroup.RAILROAD, price: 200, rent: [25, 50, 100, 200, 0, 0] },
  { position: 6, name: 'SHIMLA', landmark: 'Toy Train', type: PropertyType.STREET, group: PropertyGroup.LIGHT_BLUE, price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { position: 7, name: 'CHANCE', landmark: 'Kismat', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 8, name: 'CHANDIGARH', landmark: 'Open Hand', type: PropertyType.STREET, group: PropertyGroup.LIGHT_BLUE, price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { position: 9, name: 'RISHIKESH', landmark: 'Lakshman Jhula', type: PropertyType.STREET, group: PropertyGroup.LIGHT_BLUE, price: 120, rent: [8, 40, 100, 300, 450, 600], houseCost: 50 },
  { position: 10, name: 'JAIL', landmark: 'Just Visiting', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 11, name: 'JAIPUR', landmark: 'Hawa Mahal', type: PropertyType.STREET, group: PropertyGroup.PINK, price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { position: 12, name: 'BIJLI BOARD', landmark: 'Power Grid', type: PropertyType.UTILITY, group: PropertyGroup.UTILITY, price: 150, rent: [0, 0, 0, 0, 0, 0] },
  { position: 13, name: 'UDAIPUR', landmark: 'Lake Palace', type: PropertyType.STREET, group: PropertyGroup.PINK, price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { position: 14, name: 'AHMEDABAD', landmark: 'Sabarmati', type: PropertyType.STREET, group: PropertyGroup.PINK, price: 160, rent: [12, 60, 180, 500, 700, 900], houseCost: 100 },
  { position: 15, name: 'HOWRAH JN.', landmark: 'Indian Railways', type: PropertyType.RAILROAD, group: PropertyGroup.RAILROAD, price: 200, rent: [25, 50, 100, 200, 0, 0] },
  { position: 16, name: 'VARANASI', landmark: 'Ganga Ghats', type: PropertyType.STREET, group: PropertyGroup.ORANGE, price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { position: 17, name: 'COMMUNITY CHEST', landmark: 'Samaj Seva', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 18, name: 'LUCKNOW', landmark: 'Rumi Darwaza', type: PropertyType.STREET, group: PropertyGroup.ORANGE, price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { position: 19, name: 'AGRA', landmark: 'Taj Mahal', type: PropertyType.STREET, group: PropertyGroup.ORANGE, price: 200, rent: [16, 80, 220, 600, 800, 1000], houseCost: 100 },
  { position: 20, name: 'FREE PARKING', landmark: 'Chai & Club', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 21, name: 'NEW DELHI', landmark: 'India Gate', type: PropertyType.STREET, group: PropertyGroup.RED, price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { position: 22, name: 'CHANCE', landmark: 'Kismat', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 23, name: 'PUNE', landmark: 'Shaniwar Wada', type: PropertyType.STREET, group: PropertyGroup.RED, price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { position: 24, name: 'NAGPUR', landmark: 'Zero Mile', type: PropertyType.STREET, group: PropertyGroup.RED, price: 240, rent: [20, 100, 300, 750, 925, 1100], houseCost: 150 },
  { position: 25, name: 'CHENNAI CENTRAL', landmark: 'Indian Railways', type: PropertyType.RAILROAD, group: PropertyGroup.RAILROAD, price: 200, rent: [25, 50, 100, 200, 0, 0] },
  { position: 26, name: 'KOLKATA', landmark: 'Howrah Bridge', type: PropertyType.STREET, group: PropertyGroup.YELLOW, price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { position: 27, name: 'DARJEELING', landmark: 'Tea Hills', type: PropertyType.STREET, group: PropertyGroup.YELLOW, price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { position: 28, name: 'JAL BOARD', landmark: 'Water Works', type: PropertyType.UTILITY, group: PropertyGroup.UTILITY, price: 150, rent: [0, 0, 0, 0, 0, 0] },
  { position: 29, name: 'BHUBANESWAR', landmark: 'Konark Temple', type: PropertyType.STREET, group: PropertyGroup.YELLOW, price: 280, rent: [24, 120, 360, 850, 1025, 1200], houseCost: 150 },
  { position: 30, name: 'GO TO JAIL', landmark: 'Lockup', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 31, name: 'HYDERABAD', landmark: 'Charminar', type: PropertyType.STREET, group: PropertyGroup.GREEN, price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { position: 32, name: 'BENGALURU', landmark: 'Vidhana Soudha', type: PropertyType.STREET, group: PropertyGroup.GREEN, price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { position: 33, name: 'COMMUNITY CHEST', landmark: 'Samaj Seva', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 34, name: 'CHENNAI', landmark: 'Marina Beach', type: PropertyType.STREET, group: PropertyGroup.GREEN, price: 320, rent: [28, 150, 450, 1000, 1200, 1400], houseCost: 200 },
  { position: 35, name: 'MUMBAI CST', landmark: 'Indian Railways', type: PropertyType.RAILROAD, group: PropertyGroup.RAILROAD, price: 200, rent: [25, 50, 100, 200, 0, 0] },
  { position: 36, name: 'CHANCE', landmark: 'Kismat', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 37, name: 'GOA', landmark: 'Beaches', type: PropertyType.STREET, group: PropertyGroup.DARK_BLUE, price: 350, rent: [35, 175, 500, 1100, 1300, 1500], houseCost: 200 },
  { position: 38, name: 'LUXURY TAX', landmark: 'Pay ₹100', type: PropertyType.SPECIAL, group: null, price: 0, rent: [0, 0, 0, 0, 0, 0] },
  { position: 39, name: 'MUMBAI', landmark: 'Gateway of India', type: PropertyType.STREET, group: PropertyGroup.DARK_BLUE, price: 400, rent: [50, 200, 600, 1200, 1600, 2000], houseCost: 200 },
];

// AI Difficulty Levels
export enum AIDifficulty {
  EASY = 'easy',
  MEDIUM = 'medium',
  HARD = 'hard',
  EXPERT = 'expert',
}

export const AI_DIFFICULTY_CONFIG = {
  [AIDifficulty.EASY]: {
    searchDepth: 2,
    mctsSimulations: 50,
    evaluationWeights: { liquidity: 0.3, propertySets: 0.2, development: 0.1, opponentThreat: 0.1 },
    riskTolerance: 0.7,
    tradingAggression: 0.3,
    buildingStrategy: 'conservative',
  },
  [AIDifficulty.MEDIUM]: {
    searchDepth: 4,
    mctsSimulations: 200,
    evaluationWeights: { liquidity: 0.25, propertySets: 0.3, development: 0.2, opponentThreat: 0.15 },
    riskTolerance: 0.5,
    tradingAggression: 0.5,
    buildingStrategy: 'balanced',
  },
  [AIDifficulty.HARD]: {
    searchDepth: 6,
    mctsSimulations: 1000,
    evaluationWeights: { liquidity: 0.2, propertySets: 0.35, development: 0.25, opponentThreat: 0.2 },
    riskTolerance: 0.3,
    tradingAggression: 0.7,
    buildingStrategy: 'aggressive',
  },
  [AIDifficulty.EXPERT]: {
    searchDepth: 8,
    mctsSimulations: 5000,
    evaluationWeights: { liquidity: 0.15, propertySets: 0.4, development: 0.3, opponentThreat: 0.15 },
    riskTolerance: 0.2,
    tradingAggression: 0.8,
    buildingStrategy: 'optimal',
  },
} as const;

// Lobby Status
export enum LobbyStatus {
  WAITING = 'waiting',
  STARTING = 'starting',
  IN_GAME = 'inGame',
  FINISHED = 'finished',
}

// Tournament Formats
export enum TournamentFormat {
  SWISS = 'swiss',
  ELIMINATION = 'elimination',
  ROUND_ROBIN = 'roundRobin',
}

// Tournament Status
export enum TournamentStatus {
  UPCOMING = 'upcoming',
  REGISTRATION = 'registration',
  IN_PROGRESS = 'inProgress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

// Match Status
export enum MatchStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'inProgress',
  COMPLETED = 'completed',
  FORFEIT = 'forfeit',
}

// Plugin Types
export enum PluginType {
  BOARD_SKIN = 'boardSkin',
  RULE_PACK = 'rulePack',
  PIECE_SET = 'pieceSet',
  AI_PERSONALITY = 'aiPersonality',
  GAME_MODE = 'gameMode',
}

export interface WorldEditionMeta {
  id:
    | 'classic'
    | 'indian'
    | 'usa'
    | 'uk'
    | 'japan'
    | 'uae'
    | 'france'
    | 'london'
    | 'tokyo'
    | 'newyork'
    | 'dubai'
    | 'paris';
  label: string;
  flag: string;
  subtitle: string;
  centerTitle: string;
  category: 'country' | 'city' | 'classic';
}

export const WORLD_EDITIONS: WorldEditionMeta[] = [
  // Country Editions (India is default for new matches)
  { id: 'indian', label: 'India', flag: '🇮🇳', subtitle: 'Vyapar Bharat', centerTitle: 'VYAPAR INDIA', category: 'country' },
  { id: 'usa', label: 'USA', flag: '🇺🇸', subtitle: 'Coast to Coast', centerTitle: 'USA', category: 'country' },
  { id: 'uk', label: 'United Kingdom', flag: '🇬🇧', subtitle: 'Britain Tour', centerTitle: 'UNITED KINGDOM', category: 'country' },
  { id: 'japan', label: 'Japan', flag: '🇯🇵', subtitle: 'Nippon Tour', centerTitle: 'JAPAN', category: 'country' },
  { id: 'uae', label: 'UAE', flag: '🇦🇪', subtitle: 'Seven Emirates', centerTitle: 'UAE', category: 'country' },
  { id: 'france', label: 'France', flag: '🇫🇷', subtitle: 'Hexagone Tour', centerTitle: 'FRANCE', category: 'country' },
  // City Editions (preserved unchanged)
  { id: 'london', label: 'London', flag: '🇬🇧', subtitle: 'Mayfair & Tube', centerTitle: 'LONDON', category: 'city' },
  { id: 'tokyo', label: 'Tokyo', flag: '🇯🇵', subtitle: 'Shibuya & Ginza', centerTitle: 'TOKYO', category: 'city' },
  { id: 'newyork', label: 'New York', flag: '🇺🇸', subtitle: 'Manhattan & SoHo', centerTitle: 'NEW YORK', category: 'city' },
  { id: 'dubai', label: 'Dubai', flag: '🇦🇪', subtitle: 'Palm & Burj', centerTitle: 'DUBAI', category: 'city' },
  { id: 'paris', label: 'Paris', flag: '🇫🇷', subtitle: 'Champs-Élysées', centerTitle: 'PARIS', category: 'city' },
  // Classic Original
  { id: 'classic', label: 'Classic', flag: '🌎', subtitle: 'GreedStreet', centerTitle: 'GREEDSTREET', category: 'classic' },
];

function createEditionBoard(
  overrides: Record<number, { name: string; landmark?: string }>
) {
  return STANDARD_BOARD.map((space) => {
    const patch = overrides[space.position];
    return patch ? { ...space, ...patch } : { ...space };
  });
}

export const LONDON_BOARD = createEditionBoard({
  1: { name: 'OLD KENT RD' },
  3: { name: 'WHITECHAPEL' },
  5: { name: 'KINGS CROSS' },
  6: { name: 'THE ANGEL' },
  8: { name: 'EUSTON RD' },
  9: { name: 'PENTONVILLE' },
  11: { name: 'PALL MALL' },
  12: { name: 'LONDON POWER' },
  13: { name: 'WHITEHALL' },
  14: { name: 'NORTHUMBERLAND' },
  15: { name: 'MARYLEBONE' },
  16: { name: 'BOW STREET' },
  18: { name: 'MARLBOROUGH' },
  19: { name: 'VINE STREET' },
  21: { name: 'STRAND' },
  23: { name: 'FLEET ST' },
  24: { name: 'TRAFALGAR SQ' },
  25: { name: 'FENCHURCH ST' },
  26: { name: 'LEICESTER SQ' },
  27: { name: 'COVENTRY ST' },
  28: { name: 'THAMES WATER' },
  29: { name: 'PICCADILLY' },
  31: { name: 'REGENT ST' },
  32: { name: 'OXFORD ST' },
  34: { name: 'BOND STREET' },
  35: { name: 'LIVERPOOL ST' },
  37: { name: 'PARK LANE' },
  39: { name: 'MAYFAIR' },
});

export const TOKYO_BOARD = createEditionBoard({
  1: { name: 'YANAKA' },
  3: { name: 'ASAKUSA' },
  5: { name: 'UENO STATION' },
  6: { name: 'AKIHABARA' },
  8: { name: 'UENO PARK' },
  9: { name: 'IKEBUKURO' },
  11: { name: 'HARAJUKU' },
  12: { name: 'TEPCO GRID' },
  13: { name: 'OMOTESANDO' },
  14: { name: 'SHIBUYA' },
  15: { name: 'SHINJUKU STA' },
  16: { name: 'DAIKANYAMA' },
  18: { name: 'EBISU' },
  19: { name: 'ROPPONGI' },
  21: { name: 'ODAIBA' },
  23: { name: 'SHINAGAWA' },
  24: { name: 'AOYAMA' },
  25: { name: 'TOKYO STATION' },
  26: { name: 'MARUNOUCHI' },
  27: { name: 'NIHONBASHI' },
  28: { name: 'TOKYO WATER' },
  29: { name: 'AKASAKA' },
  31: { name: 'AZABU' },
  32: { name: 'TSUKIJI' },
  34: { name: 'SHIOMI' },
  35: { name: 'SHINKANSEN' },
  37: { name: 'GINZA' },
  39: { name: 'IMPERIAL PLAZA' },
});

export const NEWYORK_BOARD = createEditionBoard({
  1: { name: 'CHINATOWN' },
  3: { name: 'BOWERY' },
  5: { name: 'PENN STATION' },
  6: { name: 'HARLEM' },
  8: { name: 'ASTORIA' },
  9: { name: 'BROOKLYN' },
  11: { name: 'GREENWICH' },
  12: { name: 'CON EDISON' },
  13: { name: 'CHELSEA' },
  14: { name: 'TRIBECA' },
  15: { name: 'GRAND CENTRAL' },
  16: { name: 'SOHO' },
  18: { name: 'NOLITA' },
  19: { name: 'MIDTOWN' },
  21: { name: 'TIMES SQUARE' },
  23: { name: 'BROADWAY' },
  24: { name: 'HERALD SQ' },
  25: { name: 'JFK EXPRESS' },
  26: { name: 'UNION SQUARE' },
  27: { name: 'FLATIRON' },
  28: { name: 'CROTON WATER' },
  29: { name: 'GRAMERCY' },
  31: { name: 'WALL STREET' },
  32: { name: 'MADISON AVE' },
  34: { name: 'CENTRAL PARK' },
  35: { name: 'PATH RAIL' },
  37: { name: 'PARK AVENUE' },
  39: { name: 'FIFTH AVENUE' },
});

export const DUBAI_BOARD = createEditionBoard({
  1: { name: 'DEIRA CREEK' },
  3: { name: 'AL FAHIDI' },
  5: { name: 'DUBAI METRO' },
  6: { name: 'KARAMA' },
  8: { name: 'AL RIGGA' },
  9: { name: 'SATWA' },
  11: { name: 'JUMEIRAH' },
  12: { name: 'DEWA POWER' },
  13: { name: 'CITY WALK' },
  14: { name: 'LA MER' },
  15: { name: 'ETIHAD RAIL' },
  16: { name: 'AL BARSHA' },
  18: { name: 'MEDIA CITY' },
  19: { name: 'INTERNET CITY' },
  21: { name: 'DUBAI MARINA' },
  23: { name: 'JBR WALK' },
  24: { name: 'BLUEWATERS' },
  25: { name: 'PALM MONORAIL' },
  26: { name: 'DIFC GATE' },
  27: { name: 'BUSINESS BAY' },
  28: { name: 'DUBAI WATER' },
  29: { name: 'CREEK HARBOUR' },
  31: { name: 'EMIRATES HILLS' },
  32: { name: 'DUBAI HILLS' },
  34: { name: 'DOWNTOWN' },
  35: { name: 'DXB EXPRESS' },
  37: { name: 'PALM JUMEIRAH' },
  39: { name: 'BURJ KHALIFA' },
});

export const PARIS_BOARD = createEditionBoard({
  1: { name: 'BELLEVILLE' },
  3: { name: 'RUE ST-DENIS' },
  5: { name: 'GARE DU NORD' },
  6: { name: 'BASTILLE' },
  8: { name: 'RÉPUBLIQUE' },
  9: { name: 'CANAL ST-MARTIN' },
  11: { name: 'MONTMARTRE' },
  12: { name: 'EDF ÉNERGIE' },
  13: { name: 'PIGALLE' },
  14: { name: 'OPÉRA' },
  15: { name: 'GARE DE LYON' },
  16: { name: 'LE MARAIS' },
  18: { name: 'QUARTIER LATIN' },
  19: { name: 'ST-GERMAIN' },
  21: { name: 'LOUVRE' },
  23: { name: 'CONCORDE' },
  24: { name: 'VENDÔME' },
  25: { name: 'TGV EXPRESS' },
  26: { name: 'TROCADÉRO' },
  27: { name: 'INVALIDES' },
  28: { name: 'EAU DE PARIS' },
  29: { name: 'ÉTOILE' },
  31: { name: 'MONTAIGNE' },
  32: { name: 'FAUBOURG' },
  34: { name: 'LA DÉFENSE' },
  35: { name: 'ST-LAZARE' },
  37: { name: 'CHAMPS-ÉLYSÉES' },
  39: { name: 'TOUR EIFFEL' },
});

export const USA_BOARD = createEditionBoard({
  1: { name: 'BOSTON', landmark: 'Freedom Trail' },
  3: { name: 'PHILADELPHIA', landmark: 'Liberty Bell' },
  5: { name: 'UNION PACIFIC', landmark: 'US Rail' },
  6: { name: 'PORTLAND', landmark: 'St. Johns Bridge' },
  8: { name: 'DENVER', landmark: 'Red Rocks' },
  9: { name: 'SEATTLE', landmark: 'Space Needle' },
  11: { name: 'AUSTIN', landmark: 'Texas Capitol' },
  12: { name: 'US POWER GRID', landmark: 'Electric Co.' },
  13: { name: 'NASHVILLE', landmark: 'Centennial Dome' },
  14: { name: 'NEW ORLEANS', landmark: 'French Quarter' },
  15: { name: 'AMTRAK NORTHEAST', landmark: 'US Rail' },
  16: { name: 'MIAMI', landmark: 'Ocean Drive' },
  18: { name: 'HONOLULU', landmark: 'Diamond Head' },
  19: { name: 'SAN DIEGO', landmark: 'Coronado Hotel' },
  21: { name: 'CHICAGO', landmark: 'Cloud Gate' },
  23: { name: 'LOS ANGELES', landmark: 'Hollywood Sign' },
  24: { name: 'LAS VEGAS', landmark: 'Welcome Strip' },
  25: { name: 'GRAND CENTRAL', landmark: 'US Rail' },
  26: { name: 'ST. LOUIS', landmark: 'Gateway Arch' },
  27: { name: 'WASHINGTON D.C.', landmark: 'Lincoln Memorial' },
  28: { name: 'HOOVER WATER', landmark: 'Water Works' },
  29: { name: 'SAN FRANCISCO', landmark: 'Golden Gate Bridge' },
  31: { name: 'SAN ANTONIO', landmark: 'The Alamo' },
  32: { name: 'CHARLESTON', landmark: 'Rainbow Row' },
  34: { name: 'KEYSTONE', landmark: 'Mount Rushmore' },
  35: { name: 'BURLINGTON RAIL', landmark: 'US Rail' },
  37: { name: 'BEVERLY HILLS', landmark: 'Rodeo Palm Blvd' },
  39: { name: 'NEW YORK CITY', landmark: 'Statue of Liberty' },
});

export const UK_BOARD = createEditionBoard({
  1: { name: 'BELFAST', landmark: 'Titanic Quarter' },
  3: { name: 'CARDIFF', landmark: 'Cardiff Castle' },
  5: { name: 'CALEDONIAN RAIL', landmark: 'British Rail' },
  6: { name: 'YORK', landmark: 'York Minster' },
  8: { name: 'CANTERBURY', landmark: 'Canterbury Cathedral' },
  9: { name: 'CONWY', landmark: 'Conwy Castle' },
  11: { name: 'LIVERPOOL', landmark: 'Royal Albert Dock' },
  12: { name: 'NATIONAL GRID', landmark: 'Power Co.' },
  13: { name: 'MANCHESTER', landmark: 'Town Hall' },
  14: { name: 'BRISTOL', landmark: 'Clifton Bridge' },
  15: { name: 'GREAT WESTERN', landmark: 'British Rail' },
  16: { name: 'GLASGOW', landmark: 'Kelvingrove' },
  18: { name: 'BIRMINGHAM', landmark: 'Victoria Square' },
  19: { name: 'NEWCASTLE', landmark: 'Tyne Bridge' },
  21: { name: 'STRATFORD', landmark: 'Royal Shakespeare' },
  23: { name: 'OXFORD', landmark: 'Radcliffe Camera' },
  24: { name: 'CAMBRIDGE', landmark: "King's College" },
  25: { name: 'EAST COAST RAIL', landmark: 'British Rail' },
  26: { name: 'BRIGHTON', landmark: 'Royal Pavilion' },
  27: { name: 'SALISBURY', landmark: 'Stonehenge' },
  28: { name: 'THAMES WATER', landmark: 'Water Works' },
  29: { name: 'BATH', landmark: 'Roman Baths' },
  31: { name: 'WINDSOR', landmark: 'Windsor Castle' },
  32: { name: 'INVERNESS', landmark: 'Loch Ness' },
  34: { name: 'EDINBURGH', landmark: 'Edinburgh Castle' },
  35: { name: "KING'S CROSS", landmark: 'British Rail' },
  37: { name: 'WESTMINSTER', landmark: 'Westminster Abbey' },
  39: { name: 'LONDON', landmark: 'Big Ben' },
});

export const JAPAN_BOARD = createEditionBoard({
  1: { name: 'NARA', landmark: 'Todai-ji Temple' },
  3: { name: 'KAMAKURA', landmark: 'Great Buddha' },
  5: { name: 'TOKAIDO RAIL', landmark: 'Shinkansen' },
  6: { name: 'NIKKO', landmark: 'Toshogu Shrine' },
  8: { name: 'MATSUMOTO', landmark: 'Matsumoto Castle' },
  9: { name: 'KANAZAWA', landmark: 'Kenroku-en' },
  11: { name: 'NAGASAKI', landmark: 'Glover Garden' },
  12: { name: 'TEPCO POWER', landmark: 'Electric Co.' },
  13: { name: 'KOBE', landmark: 'Kobe Port Tower' },
  14: { name: 'YOKOHAMA', landmark: 'Minato Mirai' },
  15: { name: 'JR KYOTO LINE', landmark: 'Shinkansen' },
  16: { name: 'SAPPORO', landmark: 'Clock Tower' },
  18: { name: 'SENDAI', landmark: 'Aoba Castle' },
  19: { name: 'HAKONE', landmark: 'Lake Ashi Torii' },
  21: { name: 'NAGOYA', landmark: 'Nagoya Castle' },
  23: { name: 'HIROSHIMA', landmark: 'Peace Memorial' },
  24: { name: 'MIYAJIMA', landmark: 'Itsukushima Torii' },
  25: { name: 'SANYO RAIL', landmark: 'Shinkansen' },
  26: { name: 'FUKUOKA', landmark: 'Fukuoka Tower' },
  27: { name: 'OKINAWA', landmark: 'Shuri Castle' },
  28: { name: 'JAPAN WATER', landmark: 'Water Works' },
  29: { name: 'OSAKA', landmark: 'Osaka Castle' },
  31: { name: 'FUJIYOSHIDA', landmark: 'Mount Fuji' },
  32: { name: 'ARASHIYAMA', landmark: 'Bamboo Grove' },
  34: { name: 'KYOTO', landmark: 'Kinkaku-ji' },
  35: { name: 'YAMANOTE LINE', landmark: 'Shinkansen' },
  37: { name: 'SHIBUYA', landmark: 'Scramble Crossing' },
  39: { name: 'TOKYO', landmark: 'Tokyo Tower' },
});

export const UAE_BOARD = createEditionBoard({
  1: { name: 'UMM AL QUWAIN', landmark: 'UAQ Fort' },
  3: { name: 'AJMAN', landmark: 'Ajman Fort' },
  5: { name: 'ETIHAD RAIL', landmark: 'UAE Transit' },
  6: { name: 'FUJAIRAH', landmark: 'Al Bidyah Mosque' },
  8: { name: 'DIBBA', landmark: 'Hajar Coast' },
  9: { name: 'KHOR FAKKAN', landmark: 'Amphitheatre' },
  11: { name: 'RAS AL KHAIMAH', landmark: 'Jebel Jais' },
  12: { name: 'EMIRATES POWER', landmark: 'Electric Co.' },
  13: { name: 'AL JAZIRAH', landmark: 'Pearl Village' },
  14: { name: 'HATTA', landmark: 'Hatta Dam' },
  15: { name: 'DUBAI METRO', landmark: 'UAE Transit' },
  16: { name: 'AL AIN', landmark: 'Al Jahili Fort' },
  18: { name: 'JEBEL HAFEET', landmark: 'Desert Ridge' },
  19: { name: 'LIWA OASIS', landmark: 'Moreeb Dune' },
  21: { name: 'SHARJAH', landmark: 'Islamic Museum' },
  23: { name: 'AL MAJAZ', landmark: 'Al Noor Lagoon' },
  24: { name: 'AL QASBA', landmark: 'Canal Eye' },
  25: { name: 'ABU DHABI RAIL', landmark: 'UAE Transit' },
  26: { name: 'YAS ISLAND', landmark: 'Yas Marina' },
  27: { name: 'SAADIYAT', landmark: 'Louvre Abu Dhabi' },
  28: { name: 'GULF WATER', landmark: 'Desalination' },
  29: { name: 'CORNICHE', landmark: 'Emirates Palace' },
  31: { name: 'DUBAI CREEK', landmark: 'Dubai Frame' },
  32: { name: 'JUMEIRAH', landmark: 'Burj Al Arab' },
  34: { name: 'ABU DHABI', landmark: 'Sheikh Zayed Mosque' },
  35: { name: 'PALM MONORAIL', landmark: 'UAE Transit' },
  37: { name: 'PALM JUMEIRAH', landmark: 'Atlantis Arch' },
  39: { name: 'DUBAI', landmark: 'Burj Khalifa' },
});

export const FRANCE_BOARD = createEditionBoard({
  1: { name: 'LILLE', landmark: 'Grand Place' },
  3: { name: 'ROUEN', landmark: 'Gros-Horloge' },
  5: { name: 'TGV ATLANTIQUE', landmark: 'SNCF Rail' },
  6: { name: 'REIMS', landmark: 'Reims Cathedral' },
  8: { name: 'STRASBOURG', landmark: 'Petite France' },
  9: { name: 'COLMAR', landmark: 'Timber Houses' },
  11: { name: 'DIJON', landmark: 'Palace of Dukes' },
  12: { name: 'EDF ÉNERGIE', landmark: 'Electric Co.' },
  13: { name: 'TOURS', landmark: 'Loire Châteaux' },
  14: { name: 'NANTES', landmark: 'Château des Ducs' },
  15: { name: 'GARE DE LYON', landmark: 'SNCF Rail' },
  16: { name: 'TOULOUSE', landmark: 'Capitole' },
  18: { name: 'CARCASSONNE', landmark: 'Medieval Citadel' },
  19: { name: 'MONTPELLIER', landmark: 'Place Comédie' },
  21: { name: 'BORDEAUX', landmark: 'Place de la Bourse' },
  23: { name: 'AVIGNON', landmark: "Pont d'Avignon" },
  24: { name: 'ANNECY', landmark: "Palais de l'Île" },
  25: { name: 'SNCF NORD', landmark: 'SNCF Rail' },
  26: { name: 'MARSEILLE', landmark: 'Notre-Dame Garde' },
  27: { name: 'CHAMONIX', landmark: 'Mont Blanc' },
  28: { name: 'EAU DE FRANCE', landmark: 'Water Works' },
  29: { name: 'MONT ST-MICHEL', landmark: 'Tidal Abbey' },
  31: { name: 'LYON', landmark: 'Fourvière Basilica' },
  32: { name: 'NICE', landmark: 'Promenade Anglais' },
  34: { name: 'CANNES', landmark: 'La Croisette' },
  35: { name: 'TGV SUD', landmark: 'SNCF Rail' },
  37: { name: 'VERSAILLES', landmark: 'Palace Gardens' },
  39: { name: 'PARIS', landmark: 'Eiffel Tower' },
});

export function getBoardForEdition(
  edition?:
    | 'classic'
    | 'indian'
    | 'usa'
    | 'uk'
    | 'japan'
    | 'uae'
    | 'france'
    | 'london'
    | 'tokyo'
    | 'newyork'
    | 'dubai'
    | 'paris'
) {
  switch (edition) {
    case 'indian':
      return INDIAN_BOARD;
    case 'usa':
      return USA_BOARD;
    case 'uk':
      return UK_BOARD;
    case 'japan':
      return JAPAN_BOARD;
    case 'uae':
      return UAE_BOARD;
    case 'france':
      return FRANCE_BOARD;
    case 'london':
      return LONDON_BOARD;
    case 'tokyo':
      return TOKYO_BOARD;
    case 'newyork':
      return NEWYORK_BOARD;
    case 'dubai':
      return DUBAI_BOARD;
    case 'paris':
      return PARIS_BOARD;
    case 'classic':
    default:
      return STANDARD_BOARD;
  }
}