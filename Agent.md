# Note
Always keep updating these these files:
1. ARCHITECTURE.md
2. DEVELOPMENT_GUIDE.md
3. PROJECT_PLAN.md

---

# Browser-Only Hosting Audit & Simplification Plan

> **Goal**: Host and play the Monopoly game directly in a web browser (static hosting like GitHub Pages, Vercel, Netlify, or Cloudflare Pages) with **zero backend servers, databases, or Docker complexity**.

## 1. Current Codebase Reality Check

- **What exists**:
  - `apps/frontend`: React 18 + TypeScript + Vite + Tailwind + Zustand + Framer Motion.
  - `packages/shared`: Pure TS types, constants, board/card data, utilities, error classes, Zod schemas (browser-safe).
  - `packages/game-engine`: Pure TS `GameEngine` state machine, move builders, rules, serialization (browser-safe).
  - `packages/rules-engine`: Custom/house rules registry, processor, DSL, built-in rules (browser-safe).
  - `packages/ui-components`: Board, pieces, cards, dice, modals, and shared UI primitives (browser-safe).
- **What does NOT exist**:
  - `apps/backend` and `apps/ai-worker` referenced in `ARCHITECTURE.md` and `PROJECT_PLAN.md` do not exist.
- **What is broken/blocked right now for browser hosting**:
  - `apps/frontend/src/store/gameStore.ts` requires `MonopolyClient` (`@monopoly/networking`) connected to a WebSocket server (`http://localhost:4000`) to join games or make any move.
  - `apps/frontend/src/App.tsx` gates `/lobbies`, `/game/:gameId`, etc. behind `<PrivateRoute>`, redirecting to `/login` (`api.ts` -> `http://localhost:4000/api`).
  - `packages/modding` depends on `isolated-vm` (a native C++ Node.js addon that cannot run in browsers).
  - `packages/networking` exports `server.ts` and depends on `socket.io` (server-side).
  - `apps/frontend/vite.config.ts` uses `vite-plugin-node-polyfills` (`buffer`, `process`, `util`) to work around Node-oriented imports.

---

## 2. What Is NOT Required (Remove / Disable for Browser Hosting)

1. **Backend Infrastructure & Config**:
   - Fastify API server, PostgreSQL/Prisma, Redis, JWT auth, Dockerfiles/compose, and `db:*` / `docker:*` root scripts.
   - `apps/frontend/src/services/api.ts` and `apps/frontend/src/services/socket.ts` (HTTP/WebSocket calls to `localhost:4000`).
   - Vite dev proxies (`/api`, `/socket.io`) in `apps/frontend/vite.config.ts` and proxy blocks in `apps/frontend/nginx.conf`.
2. **Auth & SaaS Account Flows**:
   - `Login.tsx`, `Register.tsx`, `ForgotPassword.tsx`, `Profile.tsx`, `Privacy.tsx`, `Terms.tsx`, and `<PrivateRoute>` in `App.tsx`.
3. **Server-Dependent Social / Modding Features**:
   - `Tournament.tsx` (leaderboards, Glicko-2 ratings, seasons).
   - `Modding.tsx` and `@monopoly/modding` (`isolated-vm` sandbox).
   - `@monopoly/networking` server/client WebSocket layer (`socket.io`, `socket.io-client`) and `vite-plugin-node-polyfills` (`buffer`, `process`).
   - Remote `LobbyList.tsx` / `Lobby.tsx` matchmaking (can be replaced by a local game setup screen).

---

## 3. What Changes ARE Needed (To Run 100% in the Browser)

1. **Local-First `GameEngine` Integration (`apps/frontend/src/store/gameStore.ts`)**:
   - Instantiate `@monopoly/game-engine` (`GameEngine`) directly inside `gameStore` instead of `MonopolyClient`.
   - Route `rollDice`, `buyProperty`, `auctionBid`, `payJailBail`, `useGetOutOfJailFree`, `buildHouse`, `sellHouse`, `mortgageProperty`, `unmortgageProperty`, `proposeTrade`, `acceptTrade`, `rejectTrade`, `endTurn`, and `declareBankruptcy` directly to `engine.applyMove(...)`.
   - Persist active game state and settings locally using `localStorage` or IndexedDB (`apps/frontend/src/services/storage.ts` already uses `idb`).
2. **Direct "New Game" Setup & Local Play Modes**:
   - Replace `/login` + `/lobbies` flow with a direct **"Play Local Game"** setup page (2–6 players, Pass-and-Play humans + AI bots, house rules toggles from `@monopoly/rules-engine`).
   - Remove `<PrivateRoute>` from `App.tsx` and trim `Layout.tsx` navigation to core pages (Home, Play / New Game, Active Game, Settings).
3. **Browser-Side AI Opponent Runner**:
   - Implement a lightweight client-side AI controller (main thread async or Web Worker) that reads `GameState` on AI turns and dispatches valid moves via `engine.applyMove(...)`.
4. **Clean Build & Static Deployment**:
   - Remove `@monopoly/modding`, `@monopoly/networking`, `socket.io-client`, `buffer`, `process`, and `vite-plugin-node-polyfills` from `apps/frontend`.
   - Verify `vite build` produces a clean static `apps/frontend/dist/` bundle.
   - Configure SPA routing fallback (or `HashRouter` for zero-config static hosts like GitHub Pages).
   - *(Optional later)*: If online multiplayer is wanted without a backend server, add P2P WebRTC (e.g., PeerJS / Trystero) on top of the same `GameEngine` move log.

---

## 4. Implementation Status (Browser-Only Refactor)

- [x] Removed Node-only dependencies (`@monopoly/modding`, `@monopoly/networking`, `vite-plugin-node-polyfills`, `buffer`, `process`, `socket.io-client`) from `apps/frontend/package.json` and `apps/frontend/vite.config.ts`.
- [x] Refactored `apps/frontend/src/store/gameStore.ts` and `apps/frontend/src/hooks/useGame.ts` to run `GameEngine` locally in-browser with IndexedDB (`storage.ts`) persistence.
- [x] Implemented client-side AI turn execution in `apps/frontend/src/services/localAI.ts`.
- [x] Added local game setup page `apps/frontend/src/pages/Play.tsx` (2–6 players, Pass-and-Play + AI bots + house rules) and removed `<PrivateRoute>` / auth gating in `apps/frontend/src/App.tsx`, `Landing.tsx`, and `Layout.tsx`.
- [x] Cleaned `apps/frontend/nginx.conf` to serve the static SPA without backend `/api` or `/socket.io` proxies.
- [x] Run `vite build` and verify the static bundle (`apps/frontend/dist/` built cleanly with zero TypeScript errors).
- [x] Redesigned `packages/ui-components/src/board.tsx` & `board.css` into an authentic 11×11 CSS Grid Monopoly board (4 corners, 36 edge-oriented property/railroad/utility/tax/card spaces, mint-sage felt center with Community Chest & Chance decks, houses/hotels, owner strips, and Title Deed modal).
- [x] Wired `Game.tsx` turn controls, property management actions (`buildHouse`, `sellHouse`, `mortgageProperty`, `unmortgageProperty`), and Game Over winner banner, and removed stale `/login` & `/register` header links in `Layout.tsx`.
- [x] Added and ran Vitest integration tests (`apps/frontend/src/store/gameStore.test.ts` — 3/3 passing).
- [ ] Update `ARCHITECTURE.md`, `DEVELOPMENT_GUIDE.md`, and `PROJECT_PLAN.md` to reflect the browser-first architecture.