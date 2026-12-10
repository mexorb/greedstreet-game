# GREEDSTREET — Low-Token Developer & AI Guide

> **Architecture**: 100% Browser-Only GreedStreet (`React 18 + Vite + Tailwind + Framer Motion + Zustand + IndexedDB`). Zero backend, PostgreSQL, Redis, Docker, or native addons required to build or play.  
> **Keep in sync**: [README.md](./README.md), [ARCHITECTURE.md](./ARCHITECTURE.md), [DEVELOPMENT_GUIDE.md](./DEVELOPMENT_GUIDE.md), [PROJECT_PLAN.md](./PROJECT_PLAN.md), [docs/OFFICIAL_MONOPOLY_RULEBOOK.md](./docs/OFFICIAL_MONOPOLY_RULEBOOK.md).

---

## 1. Fast Build, Test & Run Commands

*(Windows PowerShell 5.1: use `pnpm.cmd` instead of `pnpm`, and `--ignore-scripts` on install to skip `packages/modding`'s unused native `isolated-vm` C++ build.)*

```powershell
# 1. Install workspace dependencies (skip unused native C++ addon in packages/modding)
pnpm.cmd install --ignore-scripts

# 2. Run dev server (http://127.0.0.1:5173/)
pnpm.cmd --filter @monopoly/frontend dev --port 5173 --host 127.0.0.1

# 3. Run unit tests (Vitest)
pnpm.cmd --filter @monopoly/frontend test -- --run

# 4. Typecheck shared engine + production Vite build (dist/)
pnpm.cmd --filter @monopoly/game-engine typecheck
pnpm.cmd --filter @monopoly/frontend build
```

---

## 2. Low-Token Architecture & File Map

Read **only** the file owning your task instead of scanning the whole monorepo:

| Area | File Path | What Lives Here |
| --- | --- | --- |
| **Boards, Cards & World Editions** | `packages/shared/src/constants.ts` | 7 World Editions (`classic`, `indian`, `london`, `tokyo`, `newyork`, `dubai`, `paris`), `WORLD_EDITIONS`, `getBoardForEdition()`, Chance/Community Chest card definitions |
| **Types & Rules Defaults** | `packages/shared/src/types.ts` | `GameState`, `Player`, `Property`, `RulesConfig` (`incomeTaxMode`, `freeParkingJackpotAmount`, `boardEdition`), `BoardEdition` |
| **Rent, Net Worth & Setup** | `packages/shared/src/utils.ts` | `createInitialGameState`, `calculateRent`, `hasMonopoly`, `calculateNetWorth`, `formatMoney` |
| **Official Monopoly Rules Engine** | `packages/game-engine/src/state-machine.ts` | `GameEngine.applyMove` (Jail entry/exit, 3rd failed roll bail+move, doubles out of jail, flat/$200 vs 10% net worth taxes, 2× RR / 10× Utility Chance cards, even building/unmortgaged sets, trading/counter-offers) |
| **Board, Smooth Pawns & Deeds** | `packages/ui-components/src/board.tsx` + `board.css` | 11×11 CSS Grid board, persistent smooth-sliding `.board-pawn-marker` overlay, crisp white-halo 1–4 `MiniHouse3D` row & `MiniHotel3D` wobble (`.building-pop-wobble`), in-place card flips, immersive `.title-deed-card` |
| **3D Dice, Avatars & SVGs** | `packages/ui-components/src/greedstreet-art.tsx` | `CubeDice3D`, `PlayerAvatar`, `MiniHouse3D`, `MiniHotel3D`, `TreasureChestSVG`, `SteamTrainSVG` |
| **Autonomous AI Brain** | `apps/frontend/src/services/localAI.ts` | `decideAIMove`, `evaluateAIAuctionBid` (unpredictable Human-vs-AI & AI-vs-AI bidding), `evaluateAITradeOffer` (dynamic + occasional counter-offers), `maybeProposeAITrade`, human-like mistakes & mortgage/unmortgage/sell |
| **Browser Store & Timers** | `apps/frontend/src/store/gameStore.ts` | Zustand `useGameStore`, IndexedDB offline persistence, `PLAYER_COLOR_CATALOG`, live auction loop, AI trade scheduler |
| **Active Game UI & Modals** | `apps/frontend/src/pages/Game.tsx` + `apps/frontend/src/components/game/AuctionModal.tsx`, `TradeModals.tsx` | Pawn hop delay (`isPawnMoving` before buy modal), modular Live Auction & Trade modals, `COLLECT RENT` wobble-drop & AI auto-collection, RE4/Chance/Tax sounds (`services/sound.ts`), 20s/25s turn timer, Rulebook/Victory modals |
| **Home / Lobby / Auth / Settings** | `apps/frontend/src/pages/Landing.tsx`, `Play.tsx`, `Lobby.tsx`, `Settings.tsx`, `components/AuthBar.tsx` | Quick Match, Public/Private room creation with invite links, single-line Google/Guest sign-in, 12-color pawn catalog, Free Parking pot, Income Tax mode, World Editions, `localStorage` settings |
| **Rulebook Spec & Tests** | `docs/OFFICIAL_MONOPOLY_RULEBOOK.md`, `apps/frontend/src/store/gameStore.test.ts` | Hasbro rulebook reference + Vitest suite for engine rules, AI bidding/trading, and board UI |

---

## 3. Critical Engine Rules & UI Quirks (Don't Break!)

1. **Pawn Movement Before Buy Modal**: `Game.tsx` sets `isPawnMoving` during the `130ms/tile` glide (`board-tokens-overlay`) so buy/auction popups wait until the pawn arrives.
2. **Smooth Pawns**: Tokens live in `.board-tokens-overlay` (never mounted per-tile) using CSS `translate: -50% -50%` so Framer Motion `left`/`top`/`scale` transitions stay jitter-free.
3. **Out-of-Turn Auctions & Trade Counter-Offers**: `gameStore.ts` passes `bidderId` / `responderId` explicitly; `state-machine.ts` permits `activeTrade.toPlayerId` to send a `PROPOSE_TRADE` counter-offer during `GamePhase.TRADING`.
4. **Vitest `framer-motion` Mock**: `apps/frontend/src/test/setup.tsx` stubs motion elements to plain DOM nodes; avoid passing boolean `layout` / `initial={false}` props on `<motion.div>` elements.
5. **COLLECT RENT Popup & AI Collection**: `board.tsx` renders `.board-rent-popup` for 15s beside visited owned tiles; clicking it plays the cash chime and triggers a wobble-drop exit, and AI owners auto-collect after ~1.35s.
6. **House & Hotel Contrast**: `MiniHouse3D` and `MiniHotel3D` use a white outer halo so green houses stay crisp even on green street headers, and `board.tsx` renders 1–4 distinct houses in `.tile-house-row` (`size` 13→10px) without overlapping/clipping.
7. **Board Frame & Light Glass Popups**: `.monopoly-board-frame` in `board.css` uses the sleek dark-emerald frame (`#1b2d24`/`#0f1c16`), while `.modal` in `ui.css` uses a lighter frosted-glass theme with funky `Lilita One` gradient titles and full-color property cards for Table Action popups (`Build`, `Trade`, `Auction`, `Rules`).
8. **6 HUD UI Profiles & 9 Board Themes**: `Game.tsx` opens **Theme & Board Studio** from the header `Palette` button (with single-line `OG RULES` beside it), persisting `greedstreet_ui_profile` (`monopoly-modern`, `royal-gold`, `cyber-neon`, `emerald-mint`, `cherry-pop`, `classic`) and `greedstreet_board_theme` (`mint-classic`, `mint-glass`, `frost-glass`, `midnight-glass`, `sapphire-glass`, `royal-emerald`, `sunset-vertical`, `sakura-pastel`, `obsidian-gold`) across `board.tsx` / `board.css`. `PlaceCornerGraphic` renders off-centered corner place animations matched to each property's original name by default across all board editions.
9. **60fps Liquid-Smooth Rendering**: `BoardTile` is wrapped in `React.memo`, per-tile `backdrop-filter` and 28 simultaneous infinite tile/avatar JS animations are avoided (animating on hover/standing only), and `.modal-overlay` omits full-screen blur so modals open without frame drops.
