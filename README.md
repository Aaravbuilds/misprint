# MISPRINT — multiplayer party game

A working two-truths-and-one-lie game for 3–12 people. This package is a standard Next.js application with real server-side rooms, private submissions, voting, scoring and persistent storage. It contains no demo players, simulated opponents or hardcoded match outcomes.

## Run locally

Install Node.js **24.x** (includes the built-in SQLite module), then open a terminal inside this folder:

```sh
npm ci
npm run dev
```

Open **http://localhost:3000**. Local rooms are saved automatically in `.data/misprint.sqlite`. No account, API key, SQL installation or migration command is needed locally. Use separate browsers/profiles or different devices for different players; tabs in the same browser share one guest identity.

To play with phones on the same Wi-Fi, open `http://YOUR-COMPUTER-LAN-IP:3000` on each phone. Allow the Node app through your local firewall if prompted. Guest cookies work over local HTTP; production HTTPS cookies are Secure. If clipboard access is unavailable on a LAN HTTP URL, the app displays the room code for manual sharing.

Production local run:

```sh
npm run build
npm start
```

Run tests and type checking:

```sh
npm test
npm run typecheck
```

## Deploy to Vercel

See **DEPLOYMENT.md** for the complete steps. The only external dependency is a persistent Upstash Redis database for deployed rooms. Vercel deployment requires these two **server-only** environment variables:

```dotenv
UPSTASH_REDIS_REST_URL=https://YOUR-DATABASE.upstash.io
UPSTASH_REDIS_REST_TOKEN=YOUR-WRITE-TOKEN
```

Never prefix either with `NEXT_PUBLIC_`. Never commit `.env.local` or real credentials. The application deliberately refuses to use local SQLite on Vercel: it must not pretend that temporary per-instance files are a shared multiplayer database.

## Playing

1. Host chooses a nickname/avatar, Classic or Friends, room limit and voting timer.
2. Friends join using the six-character code or invite link. At least three connected players are needed.
3. Each player writes two true statements and one lie. The marked lie stays server-side until reveal.
4. Eligible players independently lock one guess. Scoring and phase changes are computed by the server.
5. A reveal opens when every eligible player votes or the server deadline passes. The host continues after the short discussion window.
6. Final podium, all scores, Best Detective and Best Bluffer are shown. The host can return everyone to the lobby for a rematch and change settings.

**Classic:** each writer gets a named turn. Individual votes are disclosed only after reveal. An absent writer's round is skipped after three minutes, with no points; the host can skip earlier.

**Friends:** everyone submits together; story order is shuffled. Author IDs, individual vote identities and interim scores never appear in client payloads. Authors can make a visually identical non-scoring prediction on their own story. Final scores are public. If a writer never submits, the host can explicitly end the match and regroup without exposing which writer is missing. The software cannot hide identity clues in story content or physical behaviour.

**Scoring:** +100 for a correct guess; +100 to the writer for each wrong eligible vote. No vote earns nothing and does not count as fooled. Rank ties compare correct guesses, then people fooled; equal values share rank.

## Reliability and security

- 256-bit random guest tokens in HttpOnly, SameSite cookies. HTTPS sets Secure.
- Persistent shared server state, with atomic compare-and-swap writes and conflict retries. SQLite uses WAL; Redis uses atomic Lua scripts.
- Request IDs prevent accidental repeat actions. Match and round guards reject stale controls.
- Client-supplied scores or roles are ignored. Only the host can start, configure, advance, or reset.
- Exactly one story per author and one locked vote per round. Authors never score for guessing their own story.
- Same-origin POST enforcement, bounded streaming request body, input length limits, rate limits, escaped React text and safe server error messages.
- Guest session recovery after refresh. Locally saved writing drafts survive refresh within the same tab; drafts never become public data.
- Host transfer after 45 seconds without presence. Disconnected players keep their match seats and can reconnect.
- Inactive rooms expire after 24 hours. Redis uses native TTL; SQLite cleans expired rows when another room is created and rejects expired reads regardless of physical deletion.
- Lobby size can be changed, but never below the joined group. Duplicate nicknames are rejected case-insensitively.
- Accessible native radio inputs, keyboard controls, modal focus trap, reduced-motion setting and optional audio.

## Synchronization model

The application polls the authoritative server approximately every 1.2 seconds, with server timestamp correction for the display clock. This is a real multi-device backend, not browser-local simulated multiplayer. Presence writes are throttled to five-second intervals. Timer transitions are evaluated by the next incoming request, including poll requests; an entirely offline room resumes correctly on the next request. There is no long-running socket process or background timer requirement.

## Files

- `app/page.tsx`: game screens, original SVG mascot, session recovery, sounds, draft handling.
- `components/room-controls.tsx`: room size, timer and mode selection UI.
- `app/globals.css`: design tokens, layouts, animation and responsive styles.
- `app/api/game/route.ts`: standard Next.js Node route.
- `lib/game.mjs`: pure server rules and public-state projection.
- `lib/server/handler.mjs`: HTTP/session/validation/rate-limit/transaction boundary.
- `lib/server/sqlite-store.mjs`: persistent local database adapter.
- `lib/server/redis-store.mjs`: atomic Upstash REST adapter.
- `lib/server/node-store.mjs`: environment-aware persistence selection.
- `tests/`: reproducible game, API, persistence and concurrency tests.
- `.env.example`, `vercel.json`, `next.config.mjs`, `.nvmrc`: configuration.

MJS modules are intentional runnable JavaScript, shared by the TypeScript app and Node tests without an extra transpiler. The UI and route are TypeScript.

## MVP scope

Two complete game modes, private room invites, host controls, responsive original artwork, statements, votes, timed reveals, scoring, leaderboards, reconnect and rematches. No account system, payments, artificial currency, global leaderboard, AI-written statements, or fake players. Optional unanimous author disclosure and offline PWA installation are not included. See TEST_REPORT.md for verification coverage and limits.
