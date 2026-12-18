# GREEDSTREET Development Guide

GREEDSTREET is a browser-only game. The frontend, game engine, AI, multiplayer networking, and persistence all run in the browser. Gameplay does not require Docker, a database, or an application backend. Room play uses MQTT over WebSocket.

## Requirements

- Node.js 20 or newer
- pnpm 8.15 or newer

## Install and run

From the repository root (for example, `C:\monopoly-game` on Windows):

```powershell
pnpm.cmd install --ignore-scripts
pnpm.cmd --filter @greedstreet/frontend dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173/`. Use `pnpm.cmd` in Windows PowerShell. `--ignore-scripts` skips the unused native `isolated-vm` build in the standalone `packages/modding` package.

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

Room and Quick Match tests need a WebSocket-accessible MQTT broker. Set `VITE_MQTT_BROKER_URL` to use an isolated test broker. Public brokers do not authenticate room identities; do not use sensitive passwords.

## Workspace map

- `apps/frontend`: React, Vite, user interface, local persistence, and browser tests.
- `packages/shared`: common game types, constants, utilities, and Zod validation schemas.
- `packages/game-engine`: game state machine, move validation, rules, and serialization.
- `packages/rules-engine`: custom rule definitions and processor (standalone, not imported by the browser app).
- `packages/ui-components`: board, deeds, dice, cards, and reusable UI components.
- `packages/networking`: standalone Socket.IO client/server package (not used by the browser app).
- `packages/modding`: standalone plugin API and sandbox package (not used by the browser app).

The browser app uses MQTT for multiplayer rooms. The Socket.IO networking and modding packages are standalone and are not loaded by the browser app.

## Public deployment

The GitHub Pages workflow builds the frontend for the repository-relative path. Configure Pages to use **GitHub Actions** and publish the `master` branch. The live game is:

[https://mexorb.github.io/greedstreet-game/](https://mexorb.github.io/greedstreet-game/)

Google sign-in requires `VITE_GOOGLE_CLIENT_ID` as a GitHub Actions variable. `VITE_MQTT_BROKER_URL` can override the default MQTT broker.
