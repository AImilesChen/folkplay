# Plus benefits — 2026-11-29

Current scope approved by the user: daily 150 coins (50 free + 100 member), 3 free Classic booth refreshes per UTC day, a seventh-consecutive-check-in bonus (Free 150 / Plus 200), and 10 selectable avatar frames. Skins and collection-display cosmetics are removed from this release. Ad removal is deferred until advertising is introduced. USD 4.99/month is unchanged; production checkout remains disabled pending the separate live-payment release.

## Reward contract
- A manual daily check-in advances a UTC-day streak. Day 7 includes the entire additional bonus, then the next consecutive day starts the next seven-day cycle. Missing a day resets the count.
- An upgrade on the seventh day tops up the daily and loyalty differences only. Repeated requests and other devices cannot duplicate a claim. Normal daily maxima (130 Free / 230 Plus) exclude this seventh-day bonus.
- No pre-update streak is inferred. A valid guest streak follows the existing one-time guest import, capped to the free bonus entitlement; member flags, selected premium frame and free-refresh quota are never imported.

## Booth contract
- Refresh is available before a Classic round, never during an active round or in a daily challenge. Special modes keep their existing configuration.
- The first 3 member refreshes each UTC day are free, then each costs 10 coins; Free players pay 10. An explicit displayed price is checked again before committing. Unused free turns do not accumulate.
- Version-1 refresh rearranges the current 40 positions / 30 designs within equal-point tiers. The current asset pool is not expanded and no new or rare design is promised. Renderer and server replay use the same deterministic target positions and collision meshes. A round saves its layout, so resume and cross-device replay do not change a throw.

## Avatar frames
- Lantern gold, Jade circle, Plum blossom, Ink & bamboo, Sakura dream, Star guardian, Mooncat, Neon arcade, Lunar silver and Golden laurel. Original static vector decorations, no licensed characters or additional image downloads.
- Members choose a frame or none in My account → Membership. The equipped frame is displayed in the account, all ranking rows, and podium. The server verifies current membership before saving; expired frames render as none while retaining the saved selection.
- Small ranking avatars retain a clear center. Mobile uses three columns and sufficiently large selection targets. No inline style exception or CSP relaxation is required.

## Release verification
Automated tests cover UTC boundaries, seven-day cycles, member upgrades, retries, quota reset, expired rights, revision conflicts, imports, layout integrity, fixed challenges and live/server physical replay equality. Browser checks use an isolated local D1 fixture; no production user, paid entitlement or public score is fabricated. A release requires GitHub sync before Cloudflare deployment. New data is optional within the existing progress JSON; no D1 schema migration is required.
