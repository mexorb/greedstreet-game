# GREEDSTREET — Future Architecture (Proposals Only)

This document describes proposed architectural ideas that are **not implemented** in the current GREEDSTREET application. They are labeled as proposals, not existing features. None of these components are required to build or play the current game.

The current implementation is a 100% browser-only game described in [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## 1. Fastify Backend and REST API

**Proposal:** A Node.js + Fastify backend server providing REST API endpoints for lobbies, games, users, tournaments, and leaderboards.

**Problems it could solve:**
- Centralized lobby directory instead of localStorage-based room discovery
- Persistent user accounts and ratings across devices
- Authoritative game state validation to prevent cheating in public rooms
- Cloud saves and cross-device synchronization

**When justified:** When the game needs user accounts, persistent ratings, or a trusted authoritative server for competitive multiplayer. Not required for the current browser-only local + public room experience.

---

## 2. PostgreSQL and Prisma

**Proposal:** A PostgreSQL database with Prisma ORM for storing users, games, lobbies, tournaments, replays, and plugins.

**Problems it could solve:**
- Durable storage of game history and replays
- User account persistence
- Leaderboard and rating calculations
- Cross-device save synchronization

**When justified:** When cloud saves, user accounts, or persistent leaderboards are needed. The current game uses IndexedDB and localStorage, which are sufficient for local-only play.

---

## 3. Redis

**Proposal:** Redis for caching, session management, pub/sub message distribution, and WebSocket adapter for horizontal scaling.

**Problems it could solve:**
- Scaling multiplayer rooms across multiple server instances
- Fast session lookups and presence tracking
- Distributed pub/sub for room messaging

**When justified:** When the backend needs to scale beyond a single server instance. Not applicable to the current browser-only architecture.

---

## 4. Dedicated AI Workers and Advanced AI Algorithms

**Proposal:** Separate AI computation services (Web Workers or Node.js services) using Minimax with alpha-beta pruning, Monte Carlo Tree Search (MCTS), or ML-enhanced evaluation.

**Problems it could solve:**
- Offloading AI computation from the main UI thread
- Stronger AI opponents with deeper search
- Difficulty levels based on search depth and simulation count

**When justified:** When AI opponents need to be significantly stronger or when AI computation blocks the UI thread. The current AI uses heuristic evaluation functions running on the main thread with timers to simulate thinking delay, which is sufficient for casual play.

---

## 5. Account Authentication and Account Management

**Proposal:** User registration, login, JWT authentication, refresh tokens, password reset, and profile management.

**Problems it could solve:**
- Persistent player identity across devices
- Cloud saves tied to user accounts
- Rating and leaderboard tracking per user
- Device management and revocation

**When justified:** When the game needs user accounts, cloud saves, or competitive ratings. The current game supports guest play and local-only profiles without authentication.

---

## 6. Tournaments and Leaderboards

**Proposal:** Tournament brackets (Swiss, elimination, round-robin), match scheduling, Glicko-2 rating system, seasonal leaderboards, and rewards.

**Problems it could solve:**
- Organized competitive play
- Skill-based matchmaking
- Player progression and seasonal rewards

**When justified:** When the game introduces competitive organized play. Not part of the current feature set.

---

## 7. Spectator Mode

**Proposal:** Read-only connections to ongoing games, allowing spectators to watch without participating.

**Problems it could solve:**
- Watching friends' games
- Tournament streaming and viewing
- Learning from experienced players

**When justified:** When multiplayer rooms need non-participant observers. The current game has a `SpectatorMember` type defined in shared types but no spectator UI or backend support.

---

## 8. Cloud Saves and Cross-Device Synchronization

**Proposal:** Syncing game state, preferences, and saved games to a backend so players can continue on different devices.

**Problems it could solve:**
- Playing on desktop and mobile with the same progress
- Backup of saved games beyond browser storage limits
- Seamless device switching

**When justified:** When players need to access their games from multiple devices. The current game persists saves only in browser IndexedDB/localStorage.

---

## 9. CRDT-Based Synchronization

**Proposal:** Conflict-free Replicated Data Types for concurrent game state edits without a central authority.

**Problems it could solve:**
- Peer-to-peer game state synchronization without a host
- Conflict resolution when multiple clients edit simultaneously
- Offline-first multiplayer with eventual consistency

**When justified:** When the game needs decentralized multiplayer without a trusted host. The current game uses host-authoritative state sync over MQTT.

---

## 10. Plugin Marketplace and Extended Modding

**Proposal:** A registry for user-created plugins (board skins, rule packs, piece sets, AI personalities) with versioning, search, download, and a sandboxed execution environment.

**Problems it could solve:**
- Community-created content and board variants
- Custom house rules without code changes
- Extensible game modes

**When justified:** When the game needs community extensibility. The `packages/modding` package exists as a standalone prototype but is not integrated into the browser app.

---

## 11. Scalable Server Infrastructure

**Proposal:** Containerized deployment (Docker, Kubernetes, Cloud Run) with load balancing, auto-scaling, and observability.

**Problems it could solve:**
- Handling thousands of concurrent games and players
- High availability and rolling deployments
- Monitoring and alerting

**When justified:** When the game grows beyond a small player base. The current game is deployed as a static site on GitHub Pages with no server infrastructure.

---

## 12. Containerized or Cloud-Native Deployment

**Proposal:** Docker images, docker-compose, Kubernetes manifests, and cloud-native deployment pipelines.

**Problems it could solve:**
- Consistent development and production environments
- Scalable deployment of backend services
- CI/CD with container registries

**When justified:** When backend services need to be deployed and operated. The current game has no backend and is deployed as static files to GitHub Pages.

---

## Summary

| Proposal | Current Status | Required for Current Game? |
|----------|---------------|---------------------------|
| Fastify backend + REST API | Not implemented | No |
| PostgreSQL + Prisma | Not implemented | No |
| Redis | Not implemented | No |
| Dedicated AI workers / Minimax / MCTS | Not implemented | No |
| Account authentication | Not implemented | No |
| Tournaments + leaderboards | Not implemented | No |
| Spectator mode | Type defined, not implemented | No |
| Cloud saves + cross-device sync | Not implemented | No |
| CRDT synchronization | Not implemented | No |
| Plugin marketplace | `packages/modding` prototype exists, not integrated | No |
| Scalable server infrastructure | Not implemented | No |
| Containerized / cloud-native deployment | Not implemented | No |

The current game runs entirely in the browser with IndexedDB persistence, MQTT multiplayer over a public broker, and local AI. None of the proposals above are required to build, deploy, or play GREEDSTREET.