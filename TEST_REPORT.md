# Verification report

## Automated coverage

`npm test` runs state-machine and actual HTTP-handler tests backed by real SQLite. The test client uses separate secure-cookie sessions, not local React state.

- Full 3-, 6-, and 12-player matches in both Classic and Friends.
- Simultaneous joins and votes with compare-and-swap contention.
- Every player gets one story; score sum and eligible vote totals match the rules.
- Friends payloads exclude authors, named votes, private submissions and interim scores.
- Author predictions do not change totals or scores.
- Duplicate vote rejection; idempotent request retries and room creation.
- Old match/round control rejection.
- Host-only configuration, valid capacity/timer bounds, room-full and late-join rejection.
- Unique nicknames, expired rooms, rate limiting and session recovery.
- Invalid JSON, cross-origin requests, oversized bodies and safe internal errors.
- SQLite survives reopening; stale CAS writes are rejected.
- Timeout resolution, no duplicate scores, host transfer, skips and clean rematches.

## Build and browser verification

Passed: all 15 automated tests, native Next.js production build (including TypeScript), hosted adapter build and TypeScript checking. Desktop browser checks verified room creation with 8 players / 60 seconds, host edits to 6 players / 45 seconds, and persistence after refresh. Physical mobile devices were not tested.

## Scope of confidence

The Redis adapter implements Upstash's documented REST protocol and atomic Lua CAS. No user-owned Upstash credentials were available, so no live Upstash/Vercel deployment or real-provider load test was performed. You must configure the database and run the deployment smoke test in DEPLOYMENT.md. Local API integration tests use the real SQLite adapter; they are not claimed to be six physical phone tests. Physical iOS/Android devices, adverse network conditions and large concurrent-room load remain untested.
