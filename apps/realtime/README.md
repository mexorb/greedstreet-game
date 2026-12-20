# GREEDSTREET Realtime Server (Cloudflare Workers + Durable Objects)

Optional free-tier authoritative room & lobby backend that replaces the shared public MQTT relay (`broker.emqx.io`) with isolated per-room WebSocket Durable Objects.

- **Per-room isolation:** Every match runs in its own `RoomDurableObject` with persisted snapshot replay so refreshing or disconnecting never loses room state.
- **Live lobby & queue:** Singleton `LobbyDurableObject` keeps an instant, accurate public room directory and worldwide matchmaking queue.
- **Zero-cost idle:** Uses Cloudflare WebSocket Hibernation and SQLite-backed Durable Objects (compatible with the free plan).

## Deploy (3 steps)

1. Sign in to Cloudflare once:
   ```bash
   cd apps/realtime
   npx wrangler login
   ```
2. Deploy the Worker:
   ```bash
   npx wrangler deploy
   ```
   Copy the printed URL (e.g. `https://greedstreet-realtime.<subdomain>.workers.dev`).
3. Add `VITE_REALTIME_URL` as a GitHub Actions repository variable/secret pointing to that URL and redeploy the frontend.

When `VITE_REALTIME_URL` is **unset**, the frontend automatically falls back to the existing MQTT relay.
