# GREEDSTREET

GREEDSTREET is a free, browser-based property-trading strategy game. Play against AI opponents, invite friends to public or private MQTT rooms, or use Quick Match. Choose from 12 world editions and play locally with games saved in IndexedDB. No backend, database, or installation is required to play.

## Features

- **12 editions**: 6 country editions (India, USA, UK, Japan, UAE, France), 5 city editions (London, Tokyo, New York, Dubai, Paris), and 1 Classic edition.
- **AI opponents** with 4 difficulty levels: Easy, Medium, Hard, and Expert.
- **Public and private multiplayer rooms** over MQTT, with invite links and optional room passwords.
- **Quick Match** for fast matchmaking into public rooms.
- **Property purchasing and auctions**, including bidding and pass-to-decline.
- **Houses and hotels** with even-building rules and mortgage support.
- **Player-to-player trading** with counter-offers and trade expiration.
- **Debt and bankruptcy resolution** with asset liquidation.
- **Configurable house rules** (Free Parking jackpot, double GO salary, snake eyes bonus, and more).
- **Multiplayer synchronization and reconnect support** with host/guest state sync and recovery.
- **Saved games and browser persistence** via IndexedDB and localStorage.
- **URL-based image avatars** (public HTTPS URLs), including animated GIF and WebP where the browser supports them.
- **Customizable themes, board profiles, and player colors.**

See the [Official GREEDSTREET Rulebook](./docs/OFFICIAL_GREEDSTREET_RULEBOOK.md) for the rules implemented by the engine.

## Play online

The live game is hosted on GitHub Pages:

[https://mexorb.github.io/greedstreet-game/](https://mexorb.github.io/greedstreet-game/)

## Requirements

- Node.js 20 or newer
- pnpm 8.15 or newer

## Run locally

On Windows, use `pnpm.cmd`. The unused native sandbox dependency in `packages/modding` can be skipped during installation:

```powershell
pnpm.cmd install --ignore-scripts
pnpm.cmd --filter @greedstreet/frontend dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173/`.

## Validate changes

```powershell
pnpm.cmd --filter @greedstreet/frontend lint
pnpm.cmd --filter @greedstreet/frontend typecheck
pnpm.cmd --filter @greedstreet/frontend exec vitest run
pnpm.cmd --filter @greedstreet/game-engine exec vitest run
pnpm.cmd --filter @greedstreet/frontend build
```

To run the Chromium end-to-end suite, install the Playwright browser once and run:

```powershell
pnpm.cmd --filter @greedstreet/frontend exec playwright install chromium
pnpm.cmd --filter @greedstreet/frontend exec playwright test --project=chromium
```

Room and Quick Match tests use MQTT. Set `VITE_MQTT_BROKER_URL` to a browser-accessible WebSocket broker when you need an isolated test relay. Public brokers do not authenticate room identities; do not use sensitive passwords.

## Workspace

```text
apps/frontend/       React, Vite, and Playwright application
packages/shared/     Shared game types, constants, and utilities
packages/game-engine/ Game state machine and move validation
packages/rules-engine/ Custom rule definitions and processor
packages/ui-components/ Board, deed, and reusable UI components
packages/networking/ Standalone Socket.IO client/server package (not used by the browser app)
packages/modding/    Standalone plugin API and sandbox package (not used by the browser app)
tools/               Shared ESLint and TypeScript configuration
```

The browser game uses MQTT for rooms and matchmaking. The standalone Socket.IO networking and modding packages are not loaded by the browser app.

## GitHub Pages

The deployment workflow builds the frontend with a repository-relative base path. For a fork, enable Pages with **GitHub Actions** and use your repository's Pages URL. The live game is:

[https://mexorb.github.io/greedstreet-game/](https://mexorb.github.io/greedstreet-game/)

Set `VITE_GOOGLE_CLIENT_ID` as an Actions variable only if Google sign-in is configured for the deployment. Set `VITE_MQTT_BROKER_URL` if the deployment should use a broker other than the configured default.

## Avatars

GREEDSTREET uses URL-only avatars. Users provide a public HTTPS image URL, which is validated before being stored in localStorage. Supported image formats depend on browser support, including animated GIF and WebP where supported. Invalid URLs fall back to a default avatar. Avatars are synchronized between peers in multiplayer rooms through MQTT state sync. Legacy avatar data stored as Base64 data URLs remains readable for compatibility, but newly selected avatars must be HTTPS URLs.

## Compatibility and distribution

Existing local saves, preferences, and cached avatars remain readable; a few old internal identifiers are intentionally retained for compatibility. Those identifiers are not product branding.

Before distributing publicly, verify the rights and licenses for all included artwork, fonts, board designs, names, and third-party dependencies. Rebranding the source does not itself establish that the project or its assets are cleared for publication.

## License

No LICENSE file is present in this repository. A licensing decision is required before the project can be distributed under a specific open-source license.
