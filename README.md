# 🎲 GREEDSTREET — Browser Board Game

> **100% Browser-Ready GreedStreet**: Play Online, with Friends, or against dynamic AI opponents across 7 World Editions — no backend server, database, or Docker setup required. See [Agent.md](./Agent.md) for the low-token developer & AI architecture map and [docs/OFFICIAL_MONOPOLY_RULEBOOK.md](./docs/OFFICIAL_MONOPOLY_RULEBOOK.md) for exact rules.

---

## 🚀 How to Run Locally (Quick Start)

> Windows PowerShell: run `pnpm.cmd` instead of `pnpm`, and pass `--ignore-scripts` when installing to skip the unused native `isolated-vm` package in `packages/modding`.

```powershell
# 1. Install workspace dependencies (only needed once or after lockfile changes)
pnpm.cmd install --ignore-scripts

# 2. Start the localhost dev server
pnpm.cmd --filter @monopoly/frontend dev --port 5173 --host 127.0.0.1
```

Then open **http://127.0.0.1:5173/** in your browser!

### Testing, Typecheck & Production Build

```powershell
# Run Vitest unit suite
pnpm.cmd --filter @monopoly/frontend test -- --run

# Typecheck game engine
pnpm.cmd --filter @monopoly/game-engine typecheck

# Build static production bundle (apps/frontend/dist)
pnpm.cmd --filter @monopoly/frontend build
```

The Chromium E2E workflow runs room and matchmaking tests against an isolated MQTT WebSocket relay instead of the public broker. To reproduce it locally, set `VITE_MQTT_BROKER_URL` to your test relay before running `pnpm --filter @monopoly/frontend test:e2e --project=chromium`.

In friend rooms, every human player, including the host, must mark themselves ready before the host can manually start the match. Public and private friend rooms do not auto-start on a countdown. Private-room guests enter the code and password; their display name comes from their profile or the game's guest-name picker.

---

## 🎯 Current Implemented Features

| Category | Features |
| --- | --- |
| **Gameplay & Rules** | Full Parker Brothers / Hasbro official rulebook engine (`@monopoly/game-engine`): Jail & Go To Jail, 3-doubles rule, Flat `$200` or Classic `10%` net-worth Income Tax, 2× Railroad / 10× Utility Chance cards, even building, unmortgaged set guards |
| **12 World Editions** | Six Country Editions (India, USA, UK, Japan, UAE, France), five City Editions (London, Tokyo, New York, Dubai, Paris), and Classic |
| **Dynamic AI Players** | Unpredictable live Auction bidding (Human vs AI & AI vs AI), dynamic Trade negotiation & occasional Counter-Offers, autonomous mortgaging/selling/bankruptcy recovery, auto rent collection, and realistic human-like mistakes |
| **Board & Audio Polish** | Spring-gliding pawn movement, 12-color interactive player pawn catalog, crisp white-halo 2.5D houses & bouncy hotels, classic GreedStreet corner/property icons (animated cartoon prisoner behind Jail bars, Go To Jail whistle officer, Free Parking coupe, Luxury Tax diamond ring, steam trains), stacked Community Chest & Chance decks, spinning shiny 3D dice, center-board `CHECK` button to reopen missed property popups, 16s `COLLECT RENT` popup (persists across turns & turns grey before closing), and soft low-fatigue WebAudio dice/gavel/note/card/tax SFX |
| **Rooms, Auth & Persistence** | MQTT public/private friend lobbies with shareable invite links, Google Single Sign-On (SSO) + Guest login, IndexedDB game saves (`storage.ts`), and `localStorage` preferences |
| **Profile Avatars** | Paste a direct HTTPS image or GIF URL, preview it, then select **Apply Avatar**. Previously saved device images still display locally until replaced or reset. |

---

## 🌐 Database & Live Website Deployment Guide

### Option A: Instant Live Website (Free Static Hosting — No Database Required)
Because GREEDSTREET runs the full GreedStreet game engine, AI bots, and IndexedDB save storage directly in the browser, you can deploy the frontend live in under 2 minutes:
1. Build the static bundle: `pnpm.cmd --filter @monopoly/frontend build` (outputs `apps/frontend/dist`).
2. Deploy `apps/frontend/dist` to **Vercel**, **Netlify**, or **Cloudflare Pages** (set build command `pnpm --filter @monopoly/frontend build` and output directory `apps/frontend/dist`).

### Option C: Free GitHub Pages CI/CD Pipeline (Personal & Organization Accounts)

How GREEDSTREET's automated CI/CD pipeline (`.github/workflows/deploy-pages.yml`) was created and deployed for free on both a **Personal GitHub Account** (`mohitwarke`) and an **Organization Account** (`mexorb`):

1. **Authenticate GitHub CLI & Initialize Repo**:
   ```powershell
   gh auth login
   git init
   git add -A
   git commit -m "Initial GREEDSTREET commit"
   ```
2. **Add the GitHub Actions Workflow (`.github/workflows/deploy-pages.yml`)**:
   - Triggers on `push` to `master` (and `workflow_dispatch`).
   - Sets `VITE_BASE_PATH: /${{ github.event.repository.name }}/` so Vite asset URLs resolve under `/greedstreet-game/`.
   - Online matchmaking, room discovery and gameplay use the same MQTT-over-WebSocket relay. Set the optional `VITE_MQTT_BROKER_URL` repository variable to a browser-accessible `wss://` endpoint for the entire deployment; otherwise it uses the public EMQX relay. Clients using different brokers cannot see one another. Private rooms are unlisted and the host checks the room password, but a public broker does not enforce room access or authenticate game identities. Do not reuse sensitive passwords here.
   - Copies `apps/frontend/dist/index.html` to `apps/frontend/dist/404.html` so React Router client routes (`/play`, `/game/...`) work on GitHub Pages refresh.
   - Uploads `apps/frontend/dist` with `actions/upload-pages-artifact@v3` and deploys with `actions/deploy-pages@v4`.
3. **Host on a Personal GitHub Account**:
   ```powershell
   # Create public repo under personal account and push master
   gh repo create mohitwarke/greedstreet-game --public --source=. --remote=origin --push

   # Enable GitHub Pages from GitHub Actions workflow
   gh api -X POST repos/mohitwarke/greedstreet-game/pages -f build_type=workflow

   # Watch live deployment
   $runId = gh run list -R mohitwarke/greedstreet-game --limit 1 --json databaseId --jq '.[0].databaseId'
   gh run watch --exit-status $runId -R mohitwarke/greedstreet-game
   ```
   Live URL: `https://mohitwarke.github.io/greedstreet-game/`

4. **Host on a GitHub Organization Account (`mexorb`)**:
   ```powershell
   # Create public repo under the organization
   gh repo create mexorb/greedstreet-game --public

   # Point local origin to the organization repo & push master
   git remote set-url origin https://github.com/mexorb/greedstreet-game.git
   git push -u origin master

   # Enable GitHub Pages from GitHub Actions workflow
   gh api -X POST repos/mexorb/greedstreet-game/pages -f build_type=workflow

   # Watch live deployment
   $runId = gh run list -R mexorb/greedstreet-game --limit 1 --json databaseId --jq '.[0].databaseId'
   gh run watch --exit-status $runId -R mexorb/greedstreet-game
   ```
   Live URL: `https://mexorb.github.io/greedstreet-game/`

5. **Optional — Enable Zero-Setup Google SSO in CI**:
   - In GitHub Repo **Settings → Secrets and variables → Actions → Variables**, add `VITE_GOOGLE_CLIENT_ID` with your Google OAuth 2.0 Web Client ID (Authorized JavaScript origin: `https://mexorb.github.io`).
   - Future pushes to `master` automatically inject `VITE_GOOGLE_CLIENT_ID` during the build.

### Option B: Attach PostgreSQL + Redis & Go Live with Online Multiplayer
To enable persistent user accounts, global leaderboards, and cross-device WebSocket multiplayer via `apps/backend` (Fastify + Prisma + Socket.io):
1. **Provision Managed Databases**:
   - **PostgreSQL**: Create a free Postgres database on **Supabase** or **Neon** and copy its `DATABASE_URL`.
   - **Redis**: Create a free Redis instance on **Upstash** and copy its `REDIS_URL` (used for Socket.io room state & pub/sub).
2. **Configure Backend Environment (`apps/backend/.env`)**:
   ```env
   DATABASE_URL="postgresql://user:password@host:5432/monopoly?sslmode=require"
   REDIS_URL="rediss://default:password@host:6379"
   JWT_SECRET="replace-with-32-char-random-secret"
   PORT=4000
   ```
3. **Run Prisma Schema & Migrations**:
   ```powershell
   pnpm.cmd --filter @monopoly/backend exec prisma generate
   pnpm.cmd --filter @monopoly/backend exec prisma migrate deploy
   ```
4. **Deploy Backend & Connect Frontend**:
   - Host `apps/backend` on **Railway**, **Render**, or **Fly.io**.
   - In your **Vercel / Netlify** frontend project settings, set `VITE_API_URL=https://your-backend.up.railway.app` and `VITE_WS_URL=wss://your-backend.up.railway.app`.

*(Legacy architecture roadmap sections below describe future optional multiplayer/backend packages.)*

---

## 🎯 Features

| Category | Features |
|----------|----------|
| **Multiplayer** | Real-time WebSocket play, friend lobbies with invite codes, reconnection support, spectator mode |
| **AI Opponents** | 4 difficulty levels (Easy→Expert), Minimax + MCTS, configurable personalities |
| **Custom Rules** | 25+ built-in house rules, rule DSL for creating custom rules, rule presets |
| **Tournaments** | Swiss/Elimination/Round-robin formats, Glicko-2 ratings, seasonal leaderboards |
| **Modding** | Plugin system (board skins, rule packs, piece sets, AI personalities, game modes), secure sandbox |
| **Cross-Platform** | Cloud sync, offline-first (IndexedDB), device management, conflict resolution |
| **Replays** | Full game recording, watch past games, shareable replay links |

---

## 🏗️ Architecture

### Monorepo Structure (Turborepo)
```
greedstreet-game/
├── apps/
│   ├── frontend/          # React + Vite + Tailwind (TO BE BUILT)
│   ├── backend/           # Fastify + Prisma + Socket.io (TO BE BUILT)
│   └── ai-worker/         # AI computation service (TO BE BUILT)
├── packages/
│   ├── shared/            # Types, constants, utilities, errors
│   ├── game-engine/       # Core game logic, state machine, serialization
│   ├── rules-engine/      # Rule registry, processor, DSL, built-in rules
│   ├── networking/        # WebSocket protocol, client, server
│   ├── modding/           # Plugin manifest, sandbox, API
│   └── ui-components/     # Board, pieces, cards, dice, UI components
├── tools/
│   ├── eslint-config/     # Shared ESLint configs
│   └── tsconfig/          # Shared TypeScript configs
└── docker/                # Docker Compose for local dev
```

### Tech Stack
| Layer | Technology |
|-------|------------|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Zustand, React Query |
| **Backend** | Node.js 20, Fastify, Socket.io, Prisma ORM, PostgreSQL, Redis |
| **Real-time** | Socket.io with Redis adapter for horizontal scaling |
| **Database** | PostgreSQL 15+ (Prisma), Redis 7+ (sessions, caching, pub/sub) |
| **AI** | Minimax + Alpha-Beta + MCTS, deterministic for replays |
| **Modding** | isolated-vm sandbox, permission system, resource limits |
| **Testing** | Vitest (unit), Playwright (E2E) |
| **CI/CD** | GitHub Actions, Docker, Cloud Run / Fly.io / Vercel |

---

## 📦 Packages (Ready to Use)

All packages are **fully implemented, typed, and tested in isolation**. Import via path aliases:

```typescript
// Configured in tsconfig.base.json
import { GameEngine } from '@monopoly/game-engine';
import { GameState, Player, Property } from '@monopoly/shared';
import { RuleProcessor, rule } from '@monopoly/rules-engine';
import { MonopolyClient, MonopolyServer } from '@monopoly/networking';
import { PluginManager, PluginSandbox } from '@monopoly/modding';
import { Board, Piece, CardDisplay, DicePair } from '@monopoly/ui-components';
```

### Package Details

| Package | Description | Key Exports |
|---------|-------------|-------------|
| `@monopoly/shared` | Core types, constants, utils, errors | `GameState`, `Player`, `Property`, `RulesConfig`, `formatMoney`, `rollDice`, error classes |
| `@monopoly/game-engine` | Authoritative game logic | `GameEngine`, `createRollDiceMove`, `serializeGameState`, `computeStateDelta` |
| `@monopoly/rules-engine` | Custom rules system | `RuleProcessor`, `RuleBuilder` (DSL), `BUILTIN_HOUSE_RULES`, `RULE_PRESETS` |
| `@monopoly/networking` | WebSocket communication | `MonopolyClient`, `MonopolyServer`, message schemas, event types |
| `@monopoly/modding` | Plugin system | `PluginManager`, `PluginSandbox`, `IPluginAPI`, `PluginManifest` |
| `@monopoly/ui-components` | React game UI | `Board`, `Piece`, `CardDisplay`, `DicePair`, `Button`, `Modal`, `Toast`, etc. |

The browser app uses MQTT for rooms and Quick Match. The Socket.IO networking and modding packages are standalone workspace packages, retained for their package APIs; the browser app does not load them. Quick Match waits for the selected players to acknowledge the same game snapshot before launching. If startup times out, players can ready up again.

Offline saves still use the existing IndexedDB schema, so older games and settings remain readable. The browser does not queue or replay offline moves. Older local avatars and cached avatar records remain readable for compatibility; new profiles use HTTPS image URLs.

Only the player expected to respond gets a trade popup. The sender and other players can inspect pending offers in Trade Center. Drafting a counteroffer leaves the original pending; the host replaces it only after validating the submitted counteroffer.

---

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- pnpm 8.15+
- Docker (for PostgreSQL + Redis)

### Installation
```bash
# Clone and install
git clone <repo-url>
cd greedstreet-game
pnpm install

# Start infrastructure (PostgreSQL, Redis)
pnpm docker:up

# Generate Prisma client (after creating apps/backend)
cd apps/backend && pnpm db:generate

# Run migrations
pnpm db:migrate

# Start all development servers
pnpm dev
```

### Available Scripts
```bash
pnpm dev              # Start all apps (frontend, backend, ai-worker)
pnpm build            # Build all packages
pnpm lint             # Lint all packages
pnpm typecheck        # Type-check all packages
pnpm test             # Run all tests
pnpm test:unit        # Unit tests only
pnpm test:e2e         # E2E tests (Playwright)
pnpm format           # Prettier format
pnpm db:studio        # Open Prisma Studio
pnpm docker:up        # Start PostgreSQL + Redis
pnpm docker:down      # Stop infrastructure
```

---

## 🎮 Game Engine Overview

### State Machine
```
LOBBY → SETUP → PLAYING → AUCTION → TRADING → JAIL_DECISION → TURN_END → GAME_OVER
```

### Core Actions
- `rollDice` - Roll two dice, handle doubles, movement
- `buyProperty` / `auctionBid` - Property acquisition
- `payJailBail` / `useGetOutOfJailFree` - Jail resolution
- `buildHouse` / `sellHouse` / `mortgageProperty` / `unmortgageProperty` - Property management
- `proposeTrade` / `acceptTrade` / `rejectTrade` - Player trading
- `endTurn` - Turn progression with double-roll handling
- `declareBankruptcy` - Player elimination

### Deterministic & Serializable
- Full game state serializable to JSON
- Move log enables complete replay from initial state
- Seeded RNG for deterministic AI and replays
- Delta compression for efficient real-time sync

---

## 🤖 AI System

### Difficulty Levels
| Level | Search Depth | MCTS Sims | Personality |
|-------|-------------|-----------|-------------|
| Easy  | 2           | 50        | Conservative, random-ish |
| Medium| 4           | 200       | Balanced |
| Hard  | 6           | 1,000     | Aggressive |
| Expert| 8           | 5,000     | Optimal |

### Evaluation Factors
- **Liquidity** - Cash reserves
- **Property Sets** - Monopoly completion
- **Development** - Houses/hotels built
- **Opponent Threat** - Blocking opponents

---

## 📜 Custom Rules Engine

### Built-in House Rules (25+)
```typescript
// Economy
'free-parking-jackpot'     // Taxes go to Free Parking
'double-go-salary'         // $400 for landing on GO
'snake-eyes-bonus'         // $500 for double-1

// Property
'no-auctions'              // Decline = stays unowned
'unlimited-houses'         // No 32/12 limit
'free-mortgage'            // No 10% interest

// Jail
'free-bail'                // $0 to exit jail
'instant-jail-exit'        // Can pay immediately

// Winning
'time-limit'               // Game ends after N minutes
'wealth-victory'           // First to $X net worth wins
'mercy-rule'               // End if lead > $X
```

### Rule DSL (Create Custom Rules)
```typescript
import { rule } from '@monopoly/rules-engine';

const myRule = rule()
  .id('custom-tax')
  .name('Luxury Tax on Boardwalk')
  .category('economy')
  .onLand(39)  // Boardwalk position
  .takeMoney('current', 500)
  .configSchema({ type: 'object', properties: { amount: { type: 'number' }}})
  .build();
```

### Presets
```typescript
import { applyPreset, RULE_PRESETS } from '@monopoly/rules-engine';

const config = applyPreset(defaultRules, 'speed');  // 30-min game
const config = applyPreset(defaultRules, 'chaos');  // Maximum randomness
```

---

## 🔌 Plugin System

### Plugin Types
| Type | Description | Permissions |
|------|-------------|-------------|
| `boardSkin` | Custom board visuals | `board:render`, `assets:load` |
| `rulePack` | Bundled house rules | `rules:read`, `rules:modify` |
| `pieceSet` | Custom tokens | `pieces:render`, `assets:load` |
| `aiPersonality` | Custom AI behavior | `ai:read`, `ai:modify` |
| `gameMode` | Full game variants | All permissions |

### Example Plugin Manifest
```json
{
  "name": "Space Monopoly",
  "version": "1.0.0",
  "type": "boardSkin",
  "entry": "index.js",
  "apiVersion": "1.0",
  "permissions": ["board:render", "assets:load"],
  "config": {
    "theme": "space",
    "propertyStyles": { ... }
  }
}
```

### Security
- **isolated-vm** sandbox with memory/CPU limits
- Permission-based API access
- No filesystem/network access by default
- Resource quotas enforced

---

## 🗄️ Database Schema (Prisma)

Key models (see `ARCHITECTURE.md` for full schema):

```prisma
model User {
  id            String   @id @default(cuid())
  email         String   @unique
  username      String   @unique
  rating        Int      @default(1200)      // Glicko-2
  ratingDeviation Float  @default(350)
  volatility    Float    @default(0.06)
  games         GamePlayer[]
  tournaments   TournamentParticipant[]
  devices       Device[]
  plugins       Plugin[]
}

model Game {
  id            String   @id @default(cuid())
  phase         GamePhase
  rulesConfig   Json
  state         Json     // Full serialized state
  moveLog       Json[]   // For replay
  players       GamePlayer[]
  tournamentId  String?
}

model Lobby {
  id            String   @id @default(cuid())
  code          String   @unique  // 6-char invite code
  hostId        String
  players       LobbyPlayer[]
  gameId        String?  @unique
}

model Tournament {
  id          String   @id @default(cuid())
  format      TournamentFormat  // SWISS, ELIMINATION, ROUND_ROBIN
  status      TournamentStatus
  participants TournamentParticipant[]
  matches     Match[]
}
```

---

## 🔐 Authentication & Security

- **JWT** with short-lived access tokens + refresh tokens
- **bcrypt** password hashing
- **Rate limiting** per IP and per user
- **Zod** validation on all inputs
- **Plugin sandbox** with strict permissions
- **Replay protection** via nonces

---

## 📊 Scalability Targets

| Metric | Target |
|--------|--------|
| Concurrent Games | 10,000+ |
| Concurrent Players | 50,000+ |
| WebSocket Connections | 100,000+ |
| API Latency (p99) | < 100ms |
| Game State Sync | < 50ms |
| AI Move (Hard) | < 200ms |

---

## 📁 Project Documentation

| Document | Purpose |
|----------|---------|
| `ARCHITECTURE.md` | Complete system architecture, database schema, API contracts |
| `PROJECT_PLAN.md` | Implementation progress, next steps, handoff guide |
| `packages/*/src/index.ts` | Each package's public API |

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make changes with tests
4. Run `pnpm lint && pnpm typecheck && pnpm test`
5. Submit a PR

### Code Style
- TypeScript strict mode
- ESLint + Prettier (configured in `@monopoly/eslint-config`)
- Conventional commits (enforced by changesets)

---

## 📄 License

MIT License - see LICENSE file for details.

---

## 🙏 Acknowledgments

- Monopoly® is a trademark of Hasbro, Inc.
- This is an independent implementation for educational/entertainment purposes
- Built with modern web technologies and love for board games

---

## 📞 Support

- **Issues**: GitHub Issues
- **Discussions**: GitHub Discussions
- **Documentation**: `ARCHITECTURE.md` and `PROJECT_PLAN.md`

---

*Last updated: 2026-10-26 | Phase 1 (Scaffolding) Complete | Ready for Phase 2 (App Implementation)*