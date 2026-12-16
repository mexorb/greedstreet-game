# GREEDSTREET

GREEDSTREET is a browser-based property trading board game. Play against AI opponents, invite friends to MQTT rooms, or choose from 12 board editions. The frontend runs without a game backend; local games are saved in IndexedDB.

## Features

- 12 editions: six country boards, five city boards, and one classic board.
- Local play with configurable AI opponents, auctions, property development, debt resolution, and trading.
- Public and private friend rooms, spectator support, reconnect recovery, and Quick Match over MQTT.
- Optional HTTPS avatar images and local player preferences.
- IndexedDB save/load support and a confirmation-protected saved-game clear action.

See the [Official GREEDSTREET Rulebook](./docs/OFFICIAL_GREEDSTREET_RULEBOOK.md) for the rules implemented by the engine.

## Requirements

- Node.js 20 or newer
- pnpm 8.15 or newer

## Run locally

On Windows, use `pnpm.cmd`. The unused native sandbox dependency can be skipped during installation:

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
packages/networking/ Standalone Socket.IO client/server package
packages/modding/    Standalone plugin API and sandbox package
tools/               Shared ESLint and TypeScript configuration
```

The browser game uses MQTT for rooms and matchmaking. The standalone Socket.IO networking and modding packages are not loaded by the browser app.
In an active room, local audio and display-name settings do not restart state synchronization. Guests follow host snapshots; action acknowledgements are handled only by the intended guest.

## GitHub Pages

The deployment workflow builds the frontend with a repository-relative base path. For a fork, enable Pages with **GitHub Actions** and use your repository's Pages URL. The live game is:

[mexorb.github.io/greedstreet-game](https://mexorb.github.io/greedstreet-game/)

Set `VITE_GOOGLE_CLIENT_ID` as an Actions variable only if Google sign-in is configured for the deployment. Set `VITE_MQTT_BROKER_URL` if the deployment should use a broker other than the configured default.

## Compatibility and distribution

Existing local saves, preferences, and cached avatars remain readable; a few old internal identifiers are intentionally retained for compatibility. Those identifiers are not product branding.

Before distributing publicly, verify the rights and licenses for all included artwork, fonts, board designs, names, and third-party dependencies. Rebranding the source does not itself establish that the project or its assets are cleared for publication.

## License

See [LICENSE](./LICENSE).
