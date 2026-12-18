# GREEDSTREET — Project Plan & Progress Tracker

> **Last Updated**: 2026-12-18
> **Status**: Playable Browser-Only GREEDSTREET app complete (`apps/frontend`, `@greedstreet/game-engine`, `@greedstreet/ui-components`, `@greedstreet/shared`).
> **Official GREEDSTREET Rules**: [docs/OFFICIAL_GREEDSTREET_RULEBOOK.md](./docs/OFFICIAL_GREEDSTREET_RULEBOOK.md).
> **Architecture**: [ARCHITECTURE.md](./ARCHITECTURE.md) | **Future proposals**: [FUTURE_ARCHITECTURE.md](./FUTURE_ARCHITECTURE.md)

---

## 📋 Project Overview

GREEDSTREET is a free, browser-based property-trading strategy game. The entire game runs in the browser — no backend, database, or installation is required. Multiplayer rooms use MQTT over WebSocket through a public broker.

**Editions**: 12 total — 6 country (India, USA, UK, Japan, UAE, France), 5 city (London, Tokyo, New York, Dubai, Paris), and 1 Classic.

**Tech Stack**: TypeScript monorepo (Turborepo) with React frontend, Vite, Tailwind CSS, Zustand, IndexedDB, and MQTT.

---

## 📊 Feature Classification

Only functionality with actual source code and integration is marked as implemented.

### 1. Implemented and Integrated

| Feature | Status | Notes |
|---------|--------|-------|
| Browser-only frontend (React + Vite + Tailwind) | ✅ Implemented | `apps/frontend` |
| Game engine state machine | ✅ Implemented | `@greedstreet/game-engine` — LOBBY → SETUP → PLAYING → AUCTION → TRADING → JAIL_DECISION → TURN_END → GAME_OVER |
| All core game actions | ✅ Implemented | rollDice, buyProperty, auction, trade, build, mortgage, bankruptcy, rent collection |
| 12 board editions | ✅ Implemented | 6 country, 5 city, 1 classic in `@greedstreet/shared/src/constants.ts` |
| AI opponents (4 difficulty levels) | ✅ Implemented | Easy, Medium, Hard, Expert in `apps/frontend/src/services/localAI.ts` |
| Public and private MQTT rooms | ✅ Implemented | `apps/frontend/src/services/friendLobby.ts`, `roomProtocol.ts` |
| Quick Match | ✅ Implemented | Public room matchmaking with countdown |
| Property purchasing and auctions | ✅ Implemented | Buy, auction bid, pass, auction end |
| Houses and hotels | ✅ Implemented | Building, selling, even-building rules |
| Player-to-player trading | ✅ Implemented | Trade offers, counter-offers, acceptance/rejection |
| Debt and bankruptcy resolution | ✅ Implemented | Debt obligations, asset liquidation, bankruptcy |
| Configurable house rules | ✅ Implemented | Free Parking jackpot, double GO, snake eyes, etc. |
| Multiplayer state synchronization | ✅ Implemented | Host/guest sync, ACTION_REQUEST/ACTION_ACK, STATE_SYNC |
| Reconnection and recovery | ✅ Implemented | TAB_CLIENT_ID persistence, SYNC_REQUEST, active match tracking |
| Saved games (IndexedDB) | ✅ Implemented | `apps/frontend/src/services/storage.ts` |
| Browser persistence (localStorage) | ✅ Implemented | Settings, rooms, avatars, active matches |
| URL-based avatars (HTTPS) | ✅ Implemented | `apps/frontend/src/services/avatar.ts` — validation, fallback, cache |
| Animated GIF/WebP avatar support | ✅ Implemented | Browser-dependent, via URL-only avatar implementation |
| Avatar synchronization in multiplayer | ✅ Implemented | AVATAR_SYNC / AVATAR_REQUEST MQTT messages |
| Legacy avatar compatibility | ✅ Implemented | Base64 data URL avatars remain readable |
| GitHub Pages deployment | ✅ Implemented | `.github/workflows/deploy-pages.yml` |
| E2E tests (Playwright) | ✅ Implemented | `.github/workflows/e2e.yml`, Chromium tests |
| Unit tests (Vitest) | ✅ Implemented | Game engine, game store, room protocol, storage |

### 2. Partially Implemented

| Feature | Status | Notes |
|---------|--------|-------|
| Spectator mode | ⚠️ Partial | `SpectatorMember` type defined in shared types; SPECTATOR_JOIN/LEAVE MQTT messages exist; no dedicated spectator UI |
| Google sign-in | ⚠️ Partial | `VITE_GOOGLE_CLIENT_ID` env var supported; `useAuth` hook exists; full OAuth flow not verified as integrated |
| Custom rules editor UI | ⚠️ Partial | Rules engine exists with built-in house rules; UI for editing custom rules not confirmed as integrated |

### 3. Prototype or Existing but Not Integrated

| Feature | Status | Notes |
|---------|--------|-------|
| `packages/networking` (Socket.IO) | ⚠️ Not integrated | Standalone Socket.IO client/server package; not imported by `apps/frontend`; browser app uses MQTT instead |
| `packages/modding` (plugin sandbox) | ⚠️ Not integrated | Standalone plugin API with `isolated-vm` sandbox; not imported by `apps/frontend`; native dependency skipped with `--ignore-scripts` |
| `packages/rules-engine` | ⚠️ Not integrated | Standalone rule DSL and processor; not imported by `apps/frontend`; game engine has its own built-in rules in `rules.ts` |
| `apps/backend` | ❌ Does not exist | No backend application in the repository |
| `apps/ai-worker` | ❌ Does not exist | No AI worker service; AI runs locally in the browser |

### 4. Planned for Future Development

| Feature | Status | Notes |
|---------|--------|-------|
| Fastify backend + REST API | 📋 Planned | Documented in FUTURE_ARCHITECTURE.md |
| PostgreSQL + Prisma | 📋 Planned | Documented in FUTURE_ARCHITECTURE.md |
| Redis | 📋 Planned | Documented in FUTURE_ARCHITECTURE.md |
| Dedicated AI workers / Minimax / MCTS | 📋 Planned | Documented in FUTURE_ARCHITECTURE.md |
| Account authentication | 📋 Planned | Documented in FUTURE_ARCHITECTURE.md |
| Tournaments and leaderboards | 📋 Planned | Documented in FUTURE_ARCHITECTURE.md |
| Cloud saves and cross-device sync | 📋 Planned | Documented in FUTURE_ARCHITECTURE.md |
| CRDT-based synchronization | 📋 Planned | Documented in FUTURE_ARCHITECTURE.md |
| Plugin marketplace | 📋 Planned | Documented in FUTURE_ARCHITECTURE.md |
| Containerized / cloud-native deployment | 📋 Planned | Documented in FUTURE_ARCHITECTURE.md |

### 5. Deferred or Not Currently Required

| Feature | Status | Notes |
|---------|--------|-------|
| Docker / Kubernetes | ❌ Not required | No backend to containerize; static site on GitHub Pages |
| Database migrations | ❌ Not required | No database; IndexedDB/localStorage only |
| Socket.IO networking | ❌ Not required | Browser app uses MQTT, not Socket.IO |
| Blockchain / NFT features | ❌ Not required | Not part of current or planned scope |
| Mobile / desktop apps | ❌ Not required | Browser-only game |

---

## 🗺️ Roadmap

The current game is playable and complete as a browser-only application. Future development should focus on:

1. **Short-term**: Polish existing features, improve AI, add more house rules UI, improve mobile responsiveness.
2. **Medium-term**: User accounts, cloud saves, persistent ratings (requires backend).
3. **Long-term**: Tournaments, leaderboards, plugin marketplace, spectator mode (requires significant backend infrastructure).

None of the proposed enterprise-scale architecture (Fastify, PostgreSQL, Redis, Docker, Kubernetes) is required to build, deploy, or play the current game.

---

## 📚 Reference Documents

- `ARCHITECTURE.md` — Current implementation architecture
- `FUTURE_ARCHITECTURE.md` — Proposed but unimplemented architecture
- `README.md` — Product overview and features
- `DEVELOPMENT_GUIDE.md` — Development setup and commands
- `Agent.md` — Low-token developer guide and file map
- `docs/OFFICIAL_GREEDSTREET_RULEBOOK.md` — Official game rules
