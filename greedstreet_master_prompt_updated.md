# GREEDSTREET – MASTER REPAIR AND ENHANCEMENT PROMPT

Multiplayer restoration, code refinement, edition UI, property artwork, and URL-only animated avatars

## Project

You are working on my existing project, **GREEDSTREET**, a browser-based multiplayer property trading board game.

- **Repository for this checkout:** https://github.com/mohitwarke/monopoly-game
- **Organization deployment referenced by this brief:** https://mexorb.github.io/greedstreet-game/ (https://github.com/mexorb/greedstreet-game/)
- **Current stack:** React, TypeScript, Vite, pnpm/Turborepo, Zustand, custom game/rules engine, local AI opponents, P2P multiplayer over public MQTT, GitHub Actions, and GitHub Pages.

Verify which deployment and build produced the reported symptoms. Changes pushed to this checkout's repository do not by themselves deploy to the organization site.

This is an existing production-facing project. **Investigate the reported multiplayer failures first and fix confirmed defects.** Then perform the code-quality pass and complete the remaining UI, edition, artwork, and avatar improvements described below. Keep existing features that already meet the requirements.

This is NOT a request to rebuild the game or replace its architecture without evidence that a replacement is necessary.

---

## Part 1 – Priority zero: restore multiplayer before other changes

### 1.1 Reported critical problems

Treat the reported multiplayer failures as the highest-priority issue. Record the environment, deployed build or commit if known, and observed results before attributing a cause.

Reported symptoms:

- Public rooms are not working reliably.
- Private rooms are not working reliably.
- Players on two different devices do not synchronize correctly.
- The Play Online multiplayer flow is broken.
- Players may be able to enter a room or see a lobby, but actions, player lists, game state, or updates are not consistently reflected on both devices.

Do not assume these are only UI problems. Investigate the complete multiplayer lifecycle from the UI to the room protocol, MQTT transport, state authority, and receiving clients.

**Do not proceed with cosmetic multiplayer UI changes as a substitute for fixing the underlying networking and synchronization problems.**

### 1.2 Diagnose the complete multiplayer flow

Trace and document the actual implementation of each stage:

1. User selects Play Online.
2. Public-room discovery, quick join, or public-room creation is initiated.
3. Private-room creation is initiated.
4. A room code or invitation is generated and displayed.
5. A second device joins using the relevant public or private flow.
6. The host and guest establish their room identities and seats.
7. Both clients connect to the intended MQTT broker and topics.
8. Both clients subscribe successfully before publishing messages that depend on those subscriptions.
9. The host and guest exchange join/ready/presence messages.
10. The host provides the initial authoritative room and game snapshot.
11. Players, settings, selected edition, and game state appear consistently on both devices.
12. A player performs an action and the other device receives and applies it.
13. Reconnection, browser refresh, late joining, leaving, and host disconnection are handled correctly.

Inspect the real code paths, message schemas, topic construction, broker settings, environment variables, deployment configuration, and UI event handlers. Identify the first point at which the flow fails. Do not guess or patch symptoms without finding the cause.

### 1.3 Public-room behavior

Restore the intended public-room experience based on the existing product design.

Verify and repair:

- Public-room listing or discovery, if implemented.
- Creating a public room.
- Joining a public room from another device.
- Room visibility and availability updates.
- Player count and available-seat updates.
- Handling a room that becomes full, closes, or is no longer available.
- Removing stale rooms from discovery where the existing design supports it.
- Preventing duplicate room entries.
- Preventing users from joining a room that is already full or closed.
- Clear loading, empty, error, and retry states.

If public-room discovery relies on broker announcements or presence messages, verify their topic names, payload schemas, expiry/heartbeat behavior, and cleanup. Do not assume a broker's retained-message behavior or availability; inspect the actual configuration and code.

### 1.4 Private-room behavior

Restore private-room creation and joining.

Verify and repair:

- Creating a private room.
- Generating a usable room code or invite mechanism.
- Displaying and copying the invitation details.
- Joining from a second device using the code/invitation.
- Correct room matching and validation.
- Rejecting invalid or expired invitations where expiry exists or is introduced safely.
- Handling incorrect codes with a useful message.
- Handling full, closed, or unavailable rooms.
- Ensuring private rooms do not appear in public discovery if that is the intended existing behavior.
- Ensuring public and private room flows do not accidentally use conflicting topic names or room identifiers.

A difficult-to-guess room code is not, by itself, strong authentication. Do not claim that a room is cryptographically private or access-controlled unless the actual broker and protocol enforce that. Do not expose secrets in frontend code. Preserve the existing product's intended private-room semantics and clearly document any limitation imposed by a public MQTT broker.

### 1.5 Play Online flow and multiplayer UI

Inspect the entire Play Online journey, not just the final game screen.

Make sure that:

- The Play Online entry point opens the correct online multiplayer interface.
- Public and private room actions are reachable and functional.
- Create-room and join-room controls invoke the correct handlers.
- Room codes are validated and errors are visible.
- Loading states prevent accidental duplicate clicks and duplicate room creation.
- A player can return or cancel safely without leaving orphaned subscriptions or room sessions.
- The lobby accurately shows the room, host, connected players, player count, ready state, and relevant game settings.
- The start-game control is available only when the existing game rules and room conditions permit it.
- The UI reflects actual connection and synchronization state, not merely a locally updated success message.
- A failed connection does not leave the interface stuck in a false connected state.

Provide clear states such as connecting, connected, waiting for host, synchronizing, reconnecting, room full, room unavailable, connection failed, and disconnected wherever those states apply.

Do not redesign the entire multiplayer interface unnecessarily. First make its existing behavior correct; then improve clarity and usability.

### 1.6 Cross-device synchronization – critical acceptance requirement

Use at least two independent browser sessions with separate identities and storage, connected through the real room transport. Browser contexts on one machine meet the minimum two-client check but do not prove cross-device behavior. Also test on separate devices and, where possible, separate networks. Report each setup separately and mark any setup you could not test as unverified.

Exercise actions initiated by both host and guest where permitted. The host remains authoritative: guests submit intents, and both clients must converge on the host's accepted state.

#### Lobby synchronization

- A player joining on Device A appears on Device B.
- A player joining on Device B appears on Device A.
- Player names, avatars/references, seat assignments, and connection state are consistent.
- Leaving a room removes or marks the player consistently.
- Ready-state changes are reflected on both devices.
- Game settings and selected edition are consistent.
- No player appears twice because of duplicate join messages.

#### Game-start synchronization

- The game starts only once.
- Both devices receive the same initial game snapshot.
- Both devices agree on player order, active player, balances, properties, and game configuration.
- Guests do not accidentally start independent local games.
- A guest does not display a stale lobby after the host has started the game.

#### Live-game synchronization

Verify that actions performed on one device are reflected on the other, including:

- Dice rolls and movement.
- Turn changes.
- Property purchase decisions.
- Rent and financial transactions.
- Auctions and bids.
- Trades and trade responses.
- Building and selling buildings.
- Mortgage and unmortgage actions.
- Taxes and cards.
- Jail actions.
- Bankruptcy and player removal/status changes.
- Emotes and other multiplayer-visible events.

Use the actual rule engine and existing authoritative state model. Do not create a second divergent game state implementation for guests.

#### Consistency checks

After both clients apply the same authoritative revision, compare a deterministic representation of shared game state. Exclude client-local fields such as UI state and image-loading status. Detect and log divergence during development; matching rendered values alone is not enough.

### 1.7 MQTT transport and room protocol investigation

Inspect and fix the real source of transport or protocol failures.

Review:

- MQTT broker hostname and port.
- WebSocket vs secure WebSocket configuration as required by the deployed browser environment.
- TLS requirements.
- Broker availability and connection errors.
- Client ID uniqueness and collision handling.
- Room/topic naming and normalization.
- Public vs private topic separation.
- Topic subscription and unsubscription lifecycle.
- Subscription acknowledgement/readiness before publishing dependent messages.
- Publish and subscribe error handling.
- QoS selection and its actual implications.
- Retained-message usage, if any.
- Message expiry and stale retained room data, where supported.
- Heartbeats, presence, timeouts, and stale-player cleanup.
- Payload serialization and deserialization.
- Message schema versions and validation.
- Payload size limits.
- Duplicate delivery and out-of-order message handling.
- Reconnect behavior and resubscription.
- Browser tab refresh and page-close handling.
- Cleanup on route changes and component unmount.
- Multiple tabs using the same account or browser.
- Production environment variables and GitHub Pages base-path behavior.

Do not change broker endpoints or credentials blindly. Verify the actual deployed configuration. Do not introduce secrets into client-side environment variables.

If a public MQTT broker has restrictions or reliability limitations, report the verified limitation and make the client handle it gracefully. Do not claim guaranteed delivery or strong access control that the broker does not provide.

### 1.8 Room and message lifecycle correctness

Make message processing safe and predictable.

- Validate every inbound message before using it.
- Validate the room identifier and expected sender/seat context.
- Reject malformed or unsupported message types without crashing the application.
- Avoid applying the same action more than once.
- Use message IDs, action IDs, sequence numbers, or equivalent mechanisms where appropriate to deduplicate and order messages.
- Ensure one action cannot be applied twice because of a retry or duplicate MQTT delivery.
- Prevent stale snapshots from overwriting newer state.
- Prevent messages from a previous room session from affecting a newly joined room.
- Clear room-specific listeners, subscriptions, timers, and state when leaving or switching rooms.
- Avoid stale React closures and state updates after unmount.
- Ensure the host remains the intended authority if that is the existing architecture.
- Validate host-only actions on the receiving side, not only by hiding buttons in the UI.
- Handle host loss honestly. Do not silently elect a new host unless the project already supports a safe, tested host-migration design. If host migration is unsupported, present a clear recovery path.

Keep the protocol as simple as possible while fixing correctness. Do not introduce a large new networking framework without strong evidence that it is necessary.

### 1.9 Diagnostics and useful errors

Add structured, development-appropriate diagnostics for:

- MQTT connection attempts and outcomes.
- Broker and subscription errors.
- Room creation and join outcomes.
- Subscription readiness.
- Join/leave/presence events.
- Snapshot requests and receipt.
- Message validation failures.
- Rejected actions.
- Duplicate or stale messages.
- Reconnect attempts and outcomes.
- State synchronization failures.

Do not log private invitation data, credentials, or unnecessary personal information. Avoid flooding production consoles. Use a controlled debug mode or existing logging convention.

Show actionable UI messages to users instead of exposing raw stack traces or MQTT internals.

### 1.10 Do not mask multiplayer failures

Never:

- Show “room connected” before the broker connection and room join are confirmed. If transport is up but the join is pending, show that distinction.
- Show a player as joined before the room protocol accepts the join.
- Render the game as started on a client before that client has applied the authoritative start state. Verify separately that all participating clients converge; do not imply that one client's local start proves everyone has synchronized.
- Update only the local UI while leaving the remote state unchanged.
- Silently swallow message errors.
- Use mock players or fake room data in production.
- Treat a locally rendered player list as proof of multiplayer synchronization.

---

## Part 2 – Code refinement and full bug-fixing pass

After restoring and testing the multiplayer baseline, perform a systematic code-quality and defect review across the existing project.

This should include the frontend, shared packages, game/rules engine, state management, multiplayer services, persistence, AI behavior, and deployment configuration.

### 2.1 General code refinement

- Identify duplicated logic and consolidate only where safe.
- Remove genuinely unused code, imports, state, handlers, and dead components.
- Simplify overly complex functions without changing their behavior.
- Improve TypeScript types and eliminate unsafe casts where practical.
- Handle nullable and optional values correctly.
- Avoid broad `any` usage.
- Improve error handling and user feedback.
- Fix memory leaks, uncleaned timers, subscriptions, event listeners, and stale closures.
- Prevent accidental duplicate event handlers and duplicate requests.
- Avoid unnecessary React renders and expensive repeated computations.
- Keep components and services focused on clear responsibilities.
- Keep shared types and message schemas consistent across packages.
- Avoid premature abstractions or needless architectural changes.

### 2.2 Full application bug hunt

Inspect the complete application for reproducible and likely defects, not just the reported multiplayer issue.

Review:

- New Game flow.
- Edition selection.
- Game initialization.
- Turn progression.
- Dice and movement.
- Property ownership and purchases.
- Rent calculation and settlement.
- Financial transactions.
- Debt and payment handling.
- Auctions.
- Trades.
- Buildings.
- Mortgages.
- Taxes and cards.
- Jail.
- Bankruptcy.
- AI decisions and reactions.
- Player emotes.
- Save/load and browser refresh behavior.
- Settings and preferences.
- Multiplayer room and state lifecycle.
- Responsive layouts and browser navigation.

Fix confirmed bugs and add regression tests. Do not change an established game rule simply because it looks unusual; inspect the rulebook and existing rules engine first.

### 2.3 Transaction and game-state integrity

Where financial or game actions are involved:

- Ensure transactions are atomic from the application's perspective.
- Prevent duplicate rent or payment processing.
- Prevent duplicate auction settlement.
- Prevent negative or inconsistent balances caused by partial updates.
- Ensure displayed balances match canonical game state.
- Ensure debt, mortgage, bankruptcy, and recovery logic use consistent state transitions.
- Ensure the same multiplayer action is not committed twice.
- Keep AI and human actions on the same validated rules path where appropriate.

Do not make speculative rule changes. Preserve existing game rules and document any genuine ambiguity.

### 2.4 Refactoring safety

Do not perform broad refactoring and multiplayer protocol replacement in one uncontrolled change.

Work in logical stages. Keep changes reviewable. After each stage, run the relevant tests and ensure the previously working behavior remains intact.

---

## Part 3 – Home page edition redesign

The home page should display only the six Country Editions prominently:

- India
- USA
- UK
- Japan
- UAE
- France

Add a collapsible section named **More Editions**.

Inside More Editions, show two distinct groups:

### City Editions
- London
- Tokyo
- New York
- Dubai
- Paris

### Classic Edition
- Classic

Requirements:

- More Editions is collapsed by default.
- Users can expand and collapse it.
- Classic remains separate from City Editions.
- Country Editions remain visually prominent.
- Avoid duplicate edition cards and redundant selection controls.
- Preserve existing selection behavior and edition artwork.
- Maintain responsive desktop, tablet, and mobile layouts.
- Keep the existing visual language; do not redesign the entire home page.

---

## Part 4 – New Game edition selection redesign

Create three independent expandable categories in the New Game edition-selection step:

1. Country Editions.
2. City Editions.
3. Classic Edition.

Default behavior:

- Step 2 is collapsed when the New Game flow is first opened.
- When Step 2 is expanded, Country Editions are expanded by default.
- City Editions are initially collapsed.
- Classic Edition is initially collapsed.
- Each category can be expanded or collapsed independently.
- Expanding one category must not unintentionally collapse another.
- Users can choose an edition from any category.
- Preserve the selected edition when navigating between steps where appropriate.
- India remains the default edition.

Remove Favorite World Edition from Settings and Game preferences. Remove related dead UI and unused preference handling without affecting unrelated settings.

---

## Part 5 – Edition compatibility

The existing project contains 12 editions:

### Country Editions – 6
- India
- USA
- UK
- Japan
- UAE
- France

### City Editions – 5
- London
- Tokyo
- New York
- Dubai
- Paris

### Classic Edition – 1

Total: 12 editions.

Preserve all existing edition IDs and configurations.

Critical requirements:

- India remains the default.
- Preserve the `indian` ID exactly.
- Do not rename existing city IDs.
- Do not remove Classic or merge it into City Editions.
- Do not alter property prices, rents, taxes, board positions, or financial configuration as part of this UI task.
- Preserve saved-game compatibility.
- Avoid unnecessary data migrations.
- Correct outdated edition counts or marketing text.

---

## Part 6 – Property artwork improvements

Improve the illustrations associated with individual property tiles, especially in City Editions.

Do not redesign the entire game board.

### 6.1 Scope

Artwork belongs on individual property tiles.

Do not add:

- Large landmark collages behind the whole board.
- A new board-background landmark illustration.
- Random decorative images unrelated to properties.
- Generic illustrations reused for unrelated locations.
- Images that obscure property names or game information.

Illustrations should be recognizable but subtle, remaining secondary to property names.

### 6.2 Country artwork

Inspect all existing country artwork mappings. Preserve useful custom SVG illustrations and improve inaccurate, generic, or inconsistent mappings.

For each property:

- Use artwork relevant to the actual location.
- Prefer recognizable landmarks, buildings, and architecture.
- Avoid unrelated generic silhouettes.
- Maintain consistent illustration style and quality.
- Keep names readable.
- Avoid excessive visual complexity.

### 6.3 City artwork

Review each City Edition property mapping individually.

Replace broad keyword-based matching where it causes incorrect artwork. Prefer explicit property-to-artwork mappings.

Use recognizable or locally relevant architecture for:

- London.
- Tokyo.
- New York.
- Dubai.
- Paris.

Do not map unrelated properties to the same generic illustration merely because their names match a broad keyword. Where no suitable famous landmark exists, use relevant local architecture rather than an unrelated landmark.

### 6.4 Artwork implementation

- Prefer lightweight local SVG or WebP assets.
- Avoid unnecessarily large assets.
- Keep artwork crisp on high-density displays.
- Preserve current board layout and four-edge tile arrangement.
- Ensure artwork works on all four board edges.
- Provide a graceful fallback for missing artwork.
- Avoid layout shifts while assets load.
- Do not overlap property names, prices, ownership markers, or other important information.
- Do not change board dimensions or structure unnecessarily.

---

## Part 7 – URL-only animated avatar system

The final avatar decision is **URL-only**.

Do not provide local GIF or image uploads.

Users should paste a publicly accessible HTTPS image URL and use the image as their profile avatar. The primary purpose is animated GIF support without sending large image files through MQTT or requiring GREEDSTREET to host user-uploaded files.

### 7.1 Remove local uploads

Remove the local avatar file-upload interface, including:

- File picker controls.
- Local GIF upload.
- Local PNG/JPEG/WebP upload.
- File selection state and handlers.
- Newly generated Base64 image data for uploaded avatars.
- Obsolete upload-size validation and upload-only helpers.

Keep existing profiles and saved games readable. A legacy data-URL avatar may still display locally, but do not include it in outgoing avatar updates, joins, or game snapshots. Remote clients should use the default avatar until the player applies a supported URL.

### 7.2 URL selection interface

Provide:

- Avatar URL input.
- Live preview.
- Apply.
- Cancel.
- Reset to default avatar.

Example:

`https://example.com/avatar.gif`

Support browser-compatible image formats, including:

- Animated GIF.
- Animated WebP where supported.
- PNG.
- JPEG.
- Other safe browser-supported image formats where appropriate.

The main focus is animated GIF avatars.

### 7.3 Live preview

When a user enters a URL:

1. Validate URL syntax.
2. Require an absolute HTTPS URL with no embedded credentials. Tell users to use a public URL that is safe to share with other players.
3. Attempt to load the image through browser image loading.
4. Verify that the image decodes successfully.
5. Display the actual supplied image in the preview.
6. Preserve animation.
7. Enable Apply only after the current URL has loaded successfully. Applying saves and synchronizes it; Cancel discards the draft without changing the saved avatar.

Do not assume a URL is a valid image because it ends in `.gif`. Some links point to HTML pages or image viewers rather than direct image resources.

Show clear errors for invalid URLs, unsupported formats, failed decoding, or unavailable image hosts.

### 7.4 CORS and external hosting

An HTML image element can often display a cross-origin image without CORS permission. Fetching image bytes, inspecting headers, or re-hosting the image may require CORS access.

Prefer normal browser image loading for preview and display. Do not introduce a backend proxy merely to display a remote image.

Some hosts block hotlinking or later remove images. Handle such failures with a fallback avatar. Do not promise that an external image will remain available forever.

Do not create an unrestricted server-side image proxy. If a proxy is genuinely required, protect against SSRF, private IP access, DNS rebinding, unsafe redirects, oversized responses, invalid MIME types, malicious content, and excessive request times.

Never expose storage credentials or API secrets in frontend code.

---

## Part 8 – Lightweight avatar multiplayer synchronization

Synchronize only small avatar metadata for newly selected URL-based avatars.

Send only the information needed to identify the avatar:

- Avatar URL.
- Avatar version or update identifier.
- Removal/reset state where needed.
- Source type if required for backward compatibility.

Send only bounded metadata, never GIF binary or Base64 image data. Validate received avatar URLs before rendering them. Treat reset as a versioned update so an older message cannot restore a removed avatar.

Expected flow:

1. Player enters a public HTTPS image URL.
2. The application validates and previews it.
3. Player applies it.
4. The URL and version are persisted locally.
5. A small avatar metadata message is published through the existing multiplayer protocol.
6. Other players receive the metadata.
7. Their browsers load the image directly from its public source.
8. Browser HTTP caching reduces unnecessary repeated downloads where the source permits it.

Requirements:

- Host and guests see the correct avatars.
- Avatar changes propagate to connected players.
- Avatar removal/reset synchronizes.
- Late joiners receive the current avatar metadata.
- Reconnecting players recover the latest avatar state.
- Duplicate updates do not trigger unnecessary reloads.
- Stale updates cannot overwrite newer avatar selections.
- Failed images do not crash the room.
- Avatar updates do not trigger unnecessary full game-state synchronization.
- Existing saved profiles remain compatible where practical.

Do not combine this work with an untested rewrite of the multiplayer protocol. First restore and verify the existing multiplayer system. Then add the URL-only avatar metadata to the stable protocol.

---

## Part 9 – Avatar persistence, caching, and performance

### 9.1 Persistence

Store the applied avatar URL and version in the existing profile persistence mechanism.

- Avatar survives browser refresh.
- Avatar remains selected when the user returns.
- New avatar replaces the previous one.
- Reset restores the default avatar.
- Profile and saved-game compatibility is preserved.

Store only small metadata. Do not store large GIF binaries in localStorage or IndexedDB.

### 9.2 Caching

Prefer normal browser HTTP caching and respect the external host's cache headers.

Avoid unnecessary custom cache infrastructure.

If additional caching is genuinely necessary, keep it bounded and avoid duplicate copies of image data.

- Avoid repeat downloads of unchanged resources where browser caching allows.
- Use URL and version to identify avatar updates without rewriting the image URL or adding cache-busting parameters.
- Handle image URL changes correctly.
- Use a fallback after loading failure.
- Do not promise permanent cache retention; browsers can evict cached resources.

### 9.3 Performance

- Do not reload unchanged URLs on every React render.
- Avoid unnecessary component re-renders.
- Use stable image references.
- Show fallback avatars while images load.
- Lazy-load off-screen avatars where appropriate.
- Avoid unnecessary image decoding.
- Keep the game responsive during loading.
- Avoid retaining unnecessary image blobs in memory.
- Ensure multiple animated avatars do not make the game unusable on typical Android and desktop devices.

Do not impose arbitrary claims that external GIFs have been optimized. The game does not control the original remote asset. It may provide guidance or warnings where dimensions or size can be reliably measured, but it must not falsely claim to have compressed an external GIF.

---

## Part 10 – Shared avatar display and emotes

Use a shared avatar rendering component or improve the existing one.

Ensure consistent display in existing surfaces, where applicable:

- Home page profile.
- Settings.
- Multiplayer lobby.
- Game player panels.
- Player cards.
- Trade interfaces.
- Auction interfaces.
- Chat and emote interfaces.
- Game results.
- Other player identity components.

Requirements:

- Circular appearance.
- Correct cropping and dimensions.
- Preserved GIF animation.
- Proper loading and error states.
- Fallback avatar.
- Correct updates after URL changes.

Review the existing emote system and preserve human emote functionality.

AI emotes should be contextual rather than completely random where the existing design supports them. Relevant game events include:

- Low cash.
- Receiving rent.
- Paying expensive rent.
- Debt.
- Mortgaging property.
- Bankruptcy.
- Financial recovery.
- Major purchases.
- Winning or losing auctions.

Avoid excessive emote frequency. Preserve multiplayer emote synchronization and ensure spectators cannot trigger player-only actions.

---

## Part 11 – General UI quality

Maintain a consistent GREEDSTREET design language across home, edition selection, multiplayer lobby, board artwork, and avatar settings.

Requirements:

- Clean spacing.
- Consistent typography and card styling.
- Clear selection and active states.
- Restrained transitions.
- Responsive desktop and mobile layouts.
- Accessible controls.
- Clear validation, loading, and error states.
- No unnecessary visual complexity.
- No excessive animation that competes with gameplay.

The game must remain usable on smaller Android screens.

---

## Part 12 – Testing and regression requirements

Do not consider the task complete because the UI looks correct or because a single browser session works.

Run existing checks and add/update tests. Use multiple browser contexts and, where possible, real devices or separate networks for multiplayer verification.

### 12.1 Multiplayer P0 tests

Test the complete public-room flow:

- Open Play Online on Device A.
- Create or discover a public room using the existing intended flow.
- Join that room on Device B.
- Verify both devices show the same room and player list.
- Verify player count and seat assignments.
- Verify ready-state and settings synchronization.
- Start the game and verify both devices receive the same initial state.
- Perform actions on Device A and verify Device B updates.
- Perform actions on Device B and verify Device A updates wherever guest actions are permitted.
- Leave and rejoin.
- Refresh a browser and test recovery.
- Test full room, unavailable room, and connection failure behavior.

Test the complete private-room flow:

- Create a private room on Device A.
- Copy/share the room code or invitation.
- Join on Device B.
- Verify the correct room is joined.
- Test invalid invitation/code.
- Test full or unavailable room.
- Verify private-room visibility follows the intended product rules.
- Verify private and public room topics do not collide.

Test Play Online itself:

- Entry point opens the correct interface.
- Public and private actions work.
- No duplicate room creation from repeated clicks.
- Cancel/back behavior cleans up connections and subscriptions.
- Errors and loading states reflect actual outcomes.

### 12.2 Multiplayer synchronization tests

Verify both devices receive consistent:

- Player join/leave events.
- Player names and seat assignments.
- Ready states.
- Edition and game settings.
- Initial game snapshot.
- Dice rolls and movement.
- Turn changes.
- Purchases and rent.
- Auctions and bids.
- Trades and responses.
- Buildings.
- Mortgages.
- Cards and taxes.
- Jail actions.
- Bankruptcy.
- Emotes.

Verify duplicate and stale messages do not apply actions twice or overwrite newer state.

### 12.3 Edition tests

- All 12 editions remain available.
- Six Country Editions appear on the home page.
- More Editions is collapsed by default.
- City Editions appear under More Editions.
- Classic remains separate.
- New Game Step 2 starts collapsed.
- Country Editions expand by default when Step 2 opens.
- City and Classic sections work independently.
- India remains the default.
- Existing IDs remain unchanged.
- Existing saved games load.

### 12.4 Artwork tests

- Property mappings are relevant and accurate.
- Incorrect generic artwork is corrected.
- Artwork works on all four board edges.
- Property names remain readable.
- Missing assets use a fallback.
- Mobile layout remains intact.

### 12.5 Avatar tests

- Valid GIF URL.
- Animated GIF preview.
- Animated WebP where supported.
- Valid static image URL.
- Apply after a successful preview, Cancel without saving, and Reset with no stale update restoring the previous avatar.
- Invalid and empty URLs.
- Non-HTTPS URL rejection.
- Unavailable host.
- Broken image fallback.
- Unsupported image and decode failure.
- Browser refresh persistence.
- URL change and version update.
- Host/guest avatar synchronization.
- Late join and reconnect.
- No avatar binary or Base64 data in MQTT avatar, join, or snapshot payloads, including when a legacy avatar is present locally.
- No unnecessary repeated image reloads.

### 12.6 Code quality and game regression

From the workspace root, use the existing scripts: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter @monopoly/frontend build`, and `pnpm --filter @monopoly/frontend test:e2e`. On Windows PowerShell, use `pnpm.cmd` if the `pnpm` shim is blocked. The [GitHub Pages workflow](./.github/workflows/deploy-pages.yml) runs lint, typecheck, unit tests, and the build; run Playwright separately.

Verify gameplay and integration regressions as well:
- New Game flow.
- Save/load.
- Turn progression.
- Property purchases.
- Rent and financial transactions.
- Auctions.
- Trading.
- Buildings.
- Mortgages.
- Taxes and cards.
- Jail.
- Bankruptcy.
- AI opponents.
- Emotes.
- Multiplayer room creation and joining.

Do not state that a check passed unless it actually ran and passed.

---

## Part 13 – Implementation order

Follow this order to avoid introducing more regressions:

### Phase 1 – Multiplayer incident investigation and restoration

- Attempt to reproduce the reported public-room, private-room, Play Online, and cross-device synchronization failures.
- Identify evidence-backed root causes in UI, MQTT, room protocol, state management, or deployment configuration. Record symptoms you could not reproduce without inventing a cause.
- Fix the underlying problems.
- Add diagnostics and regression tests.
- Verify public and private rooms across two independent clients using the real transport; record physical cross-device coverage separately.
- Verify live game actions synchronize in both directions according to the existing host-authority model.

**Do not move to Phase 2 until the live two-client multiplayer baseline is verified and the results are recorded.** If the broker, deployment, or required test access prevents verification, report the blocker and the specific next step instead of treating mocked or single-client tests as a pass.

### Phase 2 – Full code refinement and bug fixing

- Review shared code, game engine, state management, persistence, AI, UI, and services.
- Fix confirmed bugs.
- Remove safe-to-remove dead code and duplication.
- Improve typing, cleanup, performance, and error handling.
- Run regression tests.

### Phase 3 – Edition UI redesign

- Home page Country Editions and More Editions.
- Three independent New Game edition drawers.
- Remove Favorite World Edition.
- Preserve all edition IDs and saved games.

### Phase 4 – Property artwork

- Audit Country and City artwork mappings.
- Correct individual property illustrations.
- Verify all four board edges and mobile readability.

### Phase 5 – URL-only avatar system

- Remove new local upload functionality.
- Implement URL input and live preview.
- Add persistence and fallback behavior.
- Add lightweight MQTT URL/version synchronization.
- Verify cache behavior and backward compatibility.

### Phase 6 – Final integrated regression and deployment verification

- Run all tests and build checks.
- Verify the complete experience from home page through online gameplay.
- Verify GitHub Pages paths and deployment configuration.
- Report actual results and remaining limitations.

Do not combine all phases into one uncontrolled rewrite. Keep changes logically separated and test after each phase.

---

## Part 14 – Required final report

When finished, provide:

1. Reproduction result and confirmed cause, if any, for public rooms.
2. Reproduction result and confirmed cause, if any, for private rooms.
3. Reproduction result and confirmed cause, if any, for Play Online.
4. Reproduction result and confirmed cause, if any, for cross-device synchronization.
5. Exact multiplayer fixes implemented.
6. How public and private room flows were verified.
7. How two-device synchronization was verified.
8. Code refinement and other bugs fixed.
9. Files modified and newly created.
10. Edition UI changes.
11. Artwork mapping improvements.
12. URL-only avatar implementation details.
13. MQTT bandwidth and avatar synchronization changes.
14. Tests executed and actual results.
15. Any limitations, external configuration, or incomplete work.

Clearly label each item as:

- Fixed and verified.
- Not reproduced in the stated test environment.
- Implemented but not fully verified.
- Requires external configuration.
- Not fixed / remaining issue.

Do not hide failures. Do not claim that public/private multiplayer works unless it has been verified across independent clients.

---

## Final non-negotiable instructions

Work directly on the existing GREEDSTREET codebase.

**The first and most important objective is to verify public rooms, private rooms, Play Online, and synchronization between independent clients, and fix any confirmed failures.** The multiplayer baseline is the gate for further UI enhancements.

Do not merely improve the multiplayer appearance. Repair the underlying connection, room lifecycle, protocol, state authority, and synchronization behavior.

After multiplayer is restored and verified, complete the code refinement, edition UI, property artwork, and URL-only avatar changes in the specified order.

Preserve working behavior except for the explicit changes in this brief. Keep game rules, saved games, edition IDs, core AI behavior, and GitHub Pages deployment compatible.

Prioritize correctness, reliable multiplayer, data integrity, security, maintainability, and performance over unnecessary redesign.

Do not use mock behavior as a substitute for real multiplayer. Do not claim success without test evidence. Deliver a stable, working GREEDSTREET application.
