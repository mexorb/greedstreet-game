# GREEDSTREET — Architecture Document

This document describes the architecture that is genuinely implemented and integrated into the running GREEDSTREET application. Proposed but unimplemented ideas are documented separately in [FUTURE_ARCHITECTURE.md](./FUTURE_ARCHITECTURE.md).

## Project Overview

GREEDSTREET is a **100% browser-only** property-trading strategy game. The frontend, game engine, AI, multiplayer networking, and persistence all run in the browser. No backend server, database, or application infrastructure is required to build or play the game.

Multiplayer rooms use MQTT over WebSocket through a public broker (default: `wss://broker.emqx.io:8084/mqtt`, overridable via `VITE_MQTT_BROKER_URL`). Game state is synchronized peer-to-peer within a room, with the host acting as the authoritative state source.

## Tech Stack

### Monorepo Structure (Turborepo)

```
greedstreet-game/
├── apps/
│   └── frontend/          # React + TypeScript + Vite + Playwright
├── packages/
│   ├── shared/            # Shared game types, constants, utilities, Zod schemas
│   ├── game-engine/       # Game state machine, move validation, rules, serialization
│   ├── rules-engine/      # Custom rule definitions and processor (standalone, not imported by frontend)
│   ├── networking/        # Socket.IO client/server package (standalone, not used by browser app)
│   ├── modding/           # Plugin API and sandbox (standalone, not used by browser app)
│   └── ui-components/     # Board, deed, dice, cards, and reusable UI components
└── tools/
    ├── eslint-config/     # Shared ESLint configuration
    └── tsconfig/          # Shared TypeScript configuration
```

### Frontend (`apps/frontend`)

- **Framework**: React 18 + TypeScript
- **Build tool**: Vite
- **Styling**: Tailwind CSS
- **Animations**: Framer Motion
- **State management**: Zustand (`gameStore`, `authStore`)
- **Persistence**: IndexedDB (via `idb`) and localStorage
- **Real-time networking**: MQTT (`mqtt` package) over WebSocket
- **Testing**: Vitest (unit), Playwright (E2E)
- **Linting**: ESLint
- **Type checking**: TypeScript (`tsc --noEmit`)

### Shared Packages

| Package | Role | Used by browser app? |
|---------|------|---------------------|
| `@greedstreet/shared` | Game types, constants, board editions, Zod validation schemas | Yes |
| `@greedstreet/game-engine` | Game state machine, move validation, rules, serialization | Yes |
| `@greedstreet/rules-engine` | Custom rule DSL, rule processor, built-in house rules | No (standalone) |
| `@greedstreet/ui-components` | Board, pieces, cards, dice, UI components | Yes |
| `@greedstreet/networking` | Socket.IO client/server protocol and classes | No (standalone prototype) |
| `@greedstreet/modding` | Plugin manifest, sandbox (isolated-vm), plugin API | No (standalone prototype) |

See section **Unused or Partially Integrated Packages** for details on packages that exist in the repository but are not part of the active runtime.

## Game Architecture

### Game Engine and State Machine

The game engine (`@greedstreet/game-engine`) implements a deterministic state machine with these phases:

```
LOBBY → SETUP → PLAYING → AUCTION → TRADING → JAIL_DECISION → TURN_END → GAME_OVER
```

Core actions include:
- `rollDice`, `buyProperty`, `startAuction`, `auctionBid`, `passAuction`
- `payJailBail`, `useGetOutOfJailFree`, `buildHouse`, `sellHouse`
- `mortgageProperty`, `unmortgageProperty`
- `proposeTrade`, `acceptTrade`, `rejectTrade`, `expireTrade`
- `endTurn`, `declareBankruptcy`, `collectRent`, `expireRent`

The engine validates moves, executes them, logs them, and detects game-over conditions. Full game state is serializable to JSON for saving and replay.

### Shared Types

`@greedstreet/shared` defines all TypeScript types and constants:
- `GameState`, `Player`, `Property`, `TradeOffer`, `Auction`, `Move`, `Card`
- `RulesConfig` with house-rule settings (Free Parking jackpot, taxes, auction behavior, jail rules, building limits, trading, victory conditions)
- `BoardEdition` union type: `classic`, `indian`, `usa`, `uk`, `japan`, `uae`, `france`, `london`, `tokyo`, `newyork`, `dubai`, `paris`
- `AIDifficulty`: `easy`, `medium`, `hard`, `expert`
- `GamePhase`, `PlayerAction`, `PropertyType`, `PropertyGroup`
- Zod schemas for runtime validation of game state, players, properties, lobbies, and moves

### Zustand State Management

The frontend uses Zustand stores:
- `useGameStore` — current game state, engine instance, player actions, AI timers, auction/trade UI state, room transport status, avatar sync
- `useAuthStore` — user/session state, guest login, profile updates

### Game Actions, Rules, and State Updates

Game actions flow through `GameEngine.applyMove()`. House rules are defined in `@greedstreet/game-engine/src/rules.ts` as built-in `CustomRule` definitions (Free Parking jackpot, double GO salary, no auctions, unlimited houses, free bail, snake eyes bonus, trade anytime, etc.) and applied through the `RulesConfig` passed to each game.

The frontend game store (`gameStore.ts`) wraps engine calls, handles optimistic updates, AI turn scheduling, offline persistence via IndexedDB, and multiplayer state synchronization.

### UI Component Packages

`@greedstreet/ui-components` provides:
- `Board` — 40-space board with property tiles, player tokens, houses/hotels
- `PropertyDetail` — property information modal
- `PlayerPanel` — player money, properties, and status
- `AuctionModal`, `TradeModals` — auction and trading UI
- `MiniHouse3D`, `MiniHotel3D` — 3D building models
- `CubeDice3D` — 3D dice
- `PlayerAvatar` — URL-based avatar rendering
- Button, Input, Select, Modal, Toast, and other shared UI primitives

## Persistence

### IndexedDB and Browser-Local Persistence

The frontend uses IndexedDB (via the `idb` library) for offline-first persistence:
- **Saved games**: `games` object store with game state, last-synced timestamp
- **Lobbies**: room metadata and rosters stored in localStorage
- **Settings**: app theme, AI speed, animations, player name, avatar URL
- **Plugins**: stored plugin manifests and code (modding package, not active in browser app)

`apps/frontend/src/services/storage.ts` provides `saveGameOffline()` and `getGameOffline()` for game save/load. The game store autosaves on state changes and loads saved games on startup.

### Saved Game Functionality

Players can save and load games locally. Saved games persist across browser sessions. A confirmation-protected clear-saves action is available. Existing local saves remain readable across versions; a few old internal identifiers are intentionally retained for compatibility.

## AI

### Local AI Implementation

AI opponents run entirely in the browser (`apps/frontend/src/services/localAI.ts`). There is no separate AI worker service and no server-side AI.

### Decision-Making and Gameplay Integration

The AI implements:
- `decideAIMove()` — selects the AI's move for the current game state
- `evaluateAIAuctionBid()` — determines auction bidding behavior
- `evaluateAITradeOffer()` — evaluates incoming trade offers
- `maybeProposeAITrade()` — initiates trade offers from AI players
- `evaluateAIRentCollection()` — AI rent collection decisions

Four difficulty levels are supported: Easy, Medium, Hard, and Expert. AI behavior includes human-like mistakes, occasional mortgage/unmortgage/sell decisions, and dynamic bidding/trading. AI players are integrated into the game store's turn scheduler and run on timers to simulate thinking delay.

**No Minimax, MCTS, or separate AI worker is implemented.** The AI uses heuristic evaluation functions rather than tree-search algorithms.

## Multiplayer

### MQTT-Based Networking

Multiplayer uses MQTT over WebSocket (`mqtt` package). The default broker is `wss://broker.emqx.io:8084/mqtt`, overridable via the `VITE_MQTT_BROKER_URL` environment variable. All clients in a deployment must use the same broker.

### Public and Private Rooms

- **Public rooms**: Listed in a public directory, joinable by anyone with the room code.
- **Private rooms**: Require a password to join. Room metadata (including password) is stored in localStorage.

Room codes use the `GR-` prefix followed by random alphanumeric characters. Rooms can be shared via URL (`/play?room=<code>`).

### Quick Match

Quick Match places the player into an available public room or creates one, with a countdown timer to start the game.

### Host/Guest State Synchronization

The host acts as the authoritative state source:
- Host sends `STATE_SYNC` messages with the full game state after each action.
- Guests receive and apply state updates via `applyRemoteGameState()`.
- Guests send `ACTION_REQUEST` messages; the host validates and responds with `ACTION_ACK`.
- Spectators can join rooms as read-only observers.

### Reconnection and Recovery

- Clients persist their `TAB_CLIENT_ID` in localStorage/sessionStorage.
- On reconnect, clients can request state sync via `SYNC_REQUEST`.
- Active room matches are tracked in localStorage for recovery after page reload.
- Guest sync retry logic handles transient disconnections.

### Message and State Synchronization Flow

1. Player action → `ACTION_REQUEST` (with `requestId`, `expectedStateVersion`, `move`)
2. Host validates via `validateHostActionEnvelope()` (sender match, turn order, state version)
3. Host applies move via `GameEngine.applyMove()`
4. Host broadcasts `STATE_SYNC` with updated `GameState`
5. Guests apply the state and send `ACTION_ACK` back to the requester
6. Avatar updates use `AVATAR_SYNC` / `AVATAR_REQUEST` for cross-peer synchronization

All inbound MQTT messages are validated by `parseAndValidateRoomEnvelope()` in `roomProtocol.ts`, which checks message size, sender identity, payload shape, and allowed message types.

**Security note**: Public MQTT relays do not cryptographically authenticate client IDs. Room privacy is not cryptographic; do not use sensitive passwords.

## Deployment

### GitHub Pages

GREEDSTREET is deployed as a static site to GitHub Pages.

### GitHub Actions

Two workflows are defined:

1. **`.github/workflows/deploy-pages.yml`** — Builds and deploys to GitHub Pages on push to `master`:
   - Installs dependencies with `pnpm install --frozen-lockfile --ignore-scripts`
   - Runs lint, typecheck, and unit tests
   - Builds the frontend with `VITE_BASE_PATH` set to the repository-relative path
   - Adds an SPA 404 fallback (`cp dist/index.html dist/404.html`)
   - Uploads and deploys the Pages artifact

2. **`.github/workflows/e2e.yml`** — Runs Playwright E2E tests on push/PR:
   - Installs dependencies and Playwright Chromium
   - Starts an isolated MQTT WebSocket relay (mosquitto) via Docker
   - Runs Playwright tests against `ws://127.0.0.1:9001/mqtt`

### Build and Deployment Process

```powershell
# Install dependencies
pnpm.cmd install --ignore-scripts

# Build frontend for production
pnpm.cmd --filter @greedstreet/frontend build

# The build output is in apps/frontend/dist/
```

The Vite build uses `VITE_BASE_PATH` (defaults to `/`) for the repository-relative base path on GitHub Pages. Environment variables `VITE_GOOGLE_CLIENT_ID` and `VITE_MQTT_BROKER_URL` can be set as GitHub Actions variables.

### Live URL

[https://mexorb.github.io/greedstreet-game/](https://mexorb.github.io/greedstreet-game/)

## Unused or Partially Integrated Packages

The following packages exist in the repository but are **not** part of the active browser runtime:

### `packages/networking` — Socket.IO Prototype

Contains a Socket.IO client (`GreedStreetClient`) and server (`GreedStreetServer`) with Zod-validated message schemas. **Not imported or used by `apps/frontend`.** The browser app uses MQTT (`mqtt` package) via `friendLobby.ts` and `roomProtocol.ts`, not Socket.IO. This package is a standalone prototype.

### `packages/modding` — Plugin/Sandbox Prototype

Contains a plugin manifest schema, `isolated-vm`-based sandbox, and plugin API. **Not imported or used by `apps/frontend`.** The `vite.config.ts` alias map does not include `@greedstreet/modding`. This package is a standalone prototype and its native `isolated-vm` dependency is skipped during installation with `--ignore-scripts`.

### `packages/rules-engine` — Rule Definitions and Processor

Contains a rule registry, rule engine, DSL, and 25+ built-in house rules. **Not imported by `apps/frontend`.** The frontend's game engine (`@greedstreet/game-engine`) contains its own `RuleRegistry` and built-in house rules in `rules.ts`. The `rules-engine` package is a standalone package that exists in the workspace but is not part of the active runtime import graph.

### Other Dormant Components

- `apps/backend`, `apps/ai-worker` — Do not exist in the repository. No backend or AI worker service is implemented.
- `docker/` directory — Does not exist. No Docker configuration is present.
- Database (PostgreSQL/Prisma), Redis, authentication (JWT), tournaments, leaderboards, cloud saves — Not implemented. These are future proposals documented in `FUTURE_ARCHITECTURE.md`.

## Architecture Diagram

```mermaid
graph TD
    subgraph Browser["Browser (Client)"]
        React["React 18 + Vite"]
        Zustand["Zustand Stores<br/>(gameStore, authStore)"]
        GameEngine["Game Engine<br/>(@greedstreet/game-engine)"]
        Shared["Shared Types & Constants<br/>(@greedstreet/shared)"]
        UI["UI Components<br/>(@greedstreet/ui-components)"]
        AI["Local AI<br/>(localAI.ts)"]
        MQTT["MQTT Client<br/>(mqtt over WebSocket)"]
        IDB[("IndexedDB<br/>(idb)")]
        LS[("localStorage<br/>(settings, rooms, avatars)")]
    end

    subgraph Broker["MQTT Broker<br/>(Public, e.g. broker.emqx.io:8084)"]
        Topics["Room Topics<br/>(GR-<code>)"]
    end

    React --> Zustand
    Zustand --> GameEngine
    GameEngine --> Shared
    React --> UI
    Zustand --> AI
    Zustand --> MQTT
    MQTT <--> Topics
    Zustand --> IDB
    Zustand --> LS

    style Browser fill:#e1f5e1,stroke:#333
    style Broker fill:#fff3e0,stroke:#333
```

## Runtime Dependencies

The active runtime depends only on:
- React 18, React DOM
- TypeScript, Vite
- Tailwind CSS, Framer Motion
- Zustand, TanStack React Query
- `idb` (IndexedDB), `mqtt` (MQTT over WebSocket)
- `lucide-react` (icons)
- `@greedstreet/shared`, `@greedstreet/game-engine`, `@greedstreet/ui-components` (workspace packages)

No backend, database, Redis, authentication service, or container orchestration is required.