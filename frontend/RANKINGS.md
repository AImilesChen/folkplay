# Leaderboards and ranked challenges

Published routes: `/leaderboard/` and `/daily-challenge/`. Three public boards ship together: Classic total, daily challenge and weekly challenge. Users choose a public nickname, game avatar and country / region; they can hide their profile. Google names and emails are never leaderboard fields. Guests may browse.

Classic totals include new server-verified rounds started after joining. Existing personal totals and imported guest history are preserved separately. Only confirmed Classic catches and existing streak bonuses contribute. Purchases, task coins and special-mode scores never create public points. Ending early retains confirmed points.

Daily challenges provide 20 dedicated rings, one formal attempt per account per UTC day. Preparing or viewing the challenge does not consume it. The first accepted throw does. The server fixes the current v11 layout/physics, normal ring size and stationary vendor. Only base points count, with at most five scored vendor head catches. No Classic task progress or Classic lifetime points. Players have 15 minutes from the first accepted throw, even across midnight. Unthrown rings are misses. Accepted results persist on early leave or timeout. Daily standings finalize at 00:15 UTC the following day; weekly standings sum Monday–Sunday and finalize Monday at 00:15 UTC. Ties use points, accuracy, high-value catches, then shared rank for exact ties.

## Public board presentation

The first three displayed players appear in an honours section, with the leading player centred and raised, followed by the remaining players in the normal table. Cards show the real rank, selected game avatar, country flag and verified score. Shared ranks remain shared; visual placement never invents a second- or third-place rank. The API returns the leading three separately so they remain correct on later pages and after country/period filtering. Vacant cards and places through the tenth displayed position are explicitly labelled open, without fabricated players or scores. Joining and profile editing sit below the public board.

## Build and migration

1. `npm ci` then `npm run build:production`. Prebuild generates the pinned Rapier Worker adapter and local country flag assets. Generated files are ignored by Git; dependencies and generator source are committed.
2. Run `npm test` and a real workerd physics smoke test. Worker WASM is statically imported; dynamic base64 compilation is not used on Workers.
3. Push the reviewed source commit to GitHub before production changes.
4. Back up `AUTH_DB`, then apply the additive `worker/ranking-schema.sql`. It creates three ranking tables and indexes; no existing game, account, billing or share rows are modified.
5. Deploy `wrangler.production.jsonc`, with `RANKING_READY=1`. Existing `AUTH_DB` and `ASSETS` bindings are used. Workers Paid was checked in the Cloudflare dashboard. The configured CPU ceiling is 3000 ms per request; this does not change the billing plan.
6. Verify public routes, APIs, country flags, authentication guards, robots and sitemap. Never insert test players into production rankings.

## Score verification and performance

Each accepted ranked throw is replayed using the same pinned physics as the browser. The server stores its result and overrides client claims when settling. Ranking writes and account progress use one D1 batch with revision guards. Throw IDs and per-round sequence uniqueness prevent duplicate score credits. The daily unique index also prevents a second formal attempt on the same day.

The optimization reuses a serialized, unstepped collision world. It preserves all target meshes, simulation steps and catch rules. A single cached template is about 18.6 MB. In a local 16-case comparison, average physics time changed from 163 ms to 46 ms, with exact result equality. A separate real workerd check matched four browser-physics outcomes; local HTTP requests took 393 ms cold and 40–123 ms after warm-up, including database work. These are local measurements, not production latency guarantees. Cold-start, network and D1 time remain separate.

## Recovery

The schema is additive. Preserve ranking tables and accepted throw records on rollback; do not restore an old database over newer user progress. The previous Worker version can be restored independently if necessary. `RANKING_READY=0` stops new ranked challenge entry; ordinary Classic and special modes remain available. Any active ranked challenge should be reviewed before a long pause. Payments remain in their existing disabled production state.

Country flags are generated from `flag-icons` 7.6.0 (MIT); the copied license is served with them. Physics uses `@dimforge/rapier3d-compat` 0.21.0 (Apache-2.0), with only its Worker initializer adapted, not its simulation.
