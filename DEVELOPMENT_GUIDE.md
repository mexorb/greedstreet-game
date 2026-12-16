# GREEDSTREET Development Guide

GREEDSTREET is a browser-only game. The frontend and game engine run locally; gameplay does not require Docker, a database, or an application backend. Room play uses MQTT.

## Requirements

- Node.js 20 or newer
- pnpm 8.15 or newer

## Install and run

From the repository root (for example, `C:\greedstreet-game` on Windows):

```powershell
pnpm.cmd install --ignore-scripts
pnpm.cmd --filter @greedstreet/frontend dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173/`. Use `pnpm.cmd` in Windows PowerShell. `--ignore-scripts` skips the unused native `isolated-vm` build in the standalone modding package.

## Checks

```powershell
pnpm.cmd --filter @greedstreet/frontend lint
pnpm.cmd --filter @greedstreet/frontend typecheck
pnpm.cmd --filter @greedstreet/frontend test
pnpm.cmd --filter @greedstreet/game-engine test
pnpm.cmd --filter @greedstreet/frontend build
```

For browser end-to-end tests, install Chromium once and run:

```powershell
pnpm.cmd --filter @greedstreet/frontend exec playwright install chromium
pnpm.cmd --filter @greedstreet/frontend exec playwright test --project=chromium
```

Room and Quick Match tests need a WebSocket-accessible MQTT broker. Set `VITE_MQTT_BROKER_URL` to use an isolated test broker.

## Workspace map

- `apps/frontend`: React, Vite, user interface, local persistence, and browser tests.
- `packages/shared`: common game types, constants, and utilities.
- `packages/game-engine`: game state machine and move validation.
- `packages/rules-engine`: custom rule definitions and processing.
- `packages/ui-components`: board, deeds, and reusable UI components.
- `packages/networking`: standalone Socket.IO client/server package.
- `packages/modding`: standalone plugin API and sandbox package.

The browser app currently uses MQTT for multiplayer rooms. The Socket.IO networking and modding packages are standalone and are not loaded by the browser app.

## Public deployment

The GitHub Pages workflow builds the frontend for the repository-relative path. Configure Pages to use **GitHub Actions** and publish the `master` branch. For the planned `mohitwarke/greedstreet-game` repository, the expected site URL is `https://mohitwarke.github.io/greedstreet-game/`.

Google sign-in requires `VITE_GOOGLE_CLIENT_ID`. `VITE_MQTT_BROKER_URL` can override the default room broker.
