# Personal account center — design QA

Source visual truth: G:/CodexHome/generated_images/01a20cbb-828b-74a3-9100-cc2d427baf1a/exec-6b19c8cd-cfc3-44a3-99fe-033e6873bb68.png (1024 × 1536).
Implementation: /account/, authenticated isolated local account. Sample balances/ranks are test-only and never deployed.

## Evidence and normalization

- Full comparison: frontend/evidence/account-comparison-final.jpg. Source and browser captures were opened together, then focused comparisons were inspected.
- Browser captures: evidence/account-desktop-top-final.jpg (1024 × 900) and account-desktop-bottom-final.jpg (1009 × 887); CSS viewport 1024 × 900, reported document height 1671. Bottom capture was normalized to CSS size; screenshots have different browser output scaling. Full-page CDP capture timed out, so two overlapping viewport captures were stitched at the observed scroll position 757; sticky navigation/sidebar can repeat in this evidence composition. This is not a rasterized UI implementation.
- Focused comparisons: evidence/account-detail-profile.jpg and account-detail-collection.jpg.
- Mobile: evidence/account-mobile-final.jpg, CSS viewport 390 × 844, capture 375 × 812; browser scales/crops the scrollbar. Observed document width 375, no horizontal page overflow. Score table and section navigation have their own horizontal scroll areas.
- Wider view: inspected at 1280 CSS px. All assets loaded successfully.

## Comparison history and fixes

1. Initial desktop capture evidence/account-desktop-top-v1.jpg + bottom-v1.jpg: P2 excess vertical spacing; opaque product thumbnails; dark footer diverged from the light target. Fixed section/table spacing, compact header and settings rows, reused the supplied transparent collectible artwork, and restored a light footer.
2. V2/V3: improved proportions and generated transparent ring/trophy illustrations. Fixed sticky-anchor overlap and active section indication; section links now track their hash, with Overview as the default. Compressed all account art to WebP and removed unused large PNGs from public assets.
3. Final captures above: no remaining actionable P0/P1/P2 findings. Rendering and controls remain readable on desktop and mobile.

## Five fidelity surfaces

- Typography: Georgia display headings and Arial/Segoe UI controls match the source serif/sans hierarchy using existing available fonts. No new font network request. Counts remain prominent; long profile names wrap. Real UTC timestamps may take more space than the short mock label.
- Layout: sidebar, profile row, four resource metrics, wallet actions, mode tabs, split ranking/rewards row, five-item collection, membership/orders, and account settings follow the selected hierarchy. Mobile uses horizontal section links, 2 × 2 metrics, stacked sections and three collectible previews. Main game layout is not changed.
- Colors: cream/paper backgrounds, cinnabar primary actions, gold separators and dark-brown brand header. Green is limited to confirmed success states.
- Images: supplied brand logo and existing transparent game art; new transparent plum/lantern decoration, rings and trophy generated in the same red/gold art direction. Tabler outline icons use the pinned MIT package. No handcrafted icon approximations. Asset catalog: public/assets/account/{corner-plum-lantern,rings,trophy}.webp; items/*.webp for the 30 real collectible designs; account-icons/*.svg generated from the pinned library.
- Copy: sample data and DESIGN PREVIEW badge removed from production. Actual account data and empty/loading/error states replace sample balances, ranks and orders. Coins, available rings and lifetime points are distinct. Plus is 50 free daily coins + 100 extra. Coin activity explicitly describes its recording coverage.

## Interaction verification

In the in-app browser, tested real local API: edit country and profile; claim daily check-in once; exchange 20 coins for 20 directly available rings; inspect matching +50/-20 activity; Classic/Special/Daily tabs including empty state; hide/restore leaderboard visibility and rank summaries; open/save sound/display preferences; responsive site menu; Share opens the game screenshot modal with Facebook/X destinations. Console error log empty. No real social post, payment or account deletion was performed.

Automated checks: 587 passed, zero failed/skipped; private dashboard auth/ownership/no-store, masked email, empty states, wallet retries and concurrent conflicts, shared rank queries, historical personal-score separation and purchase ownership included. Production HTTP check: 11 pages, metadata, assets, excluded routes, robots and sitemap passed locally.

## Expected product differences / follow-up polish

- Preserve the existing FolkPlay logo and real collectible designs instead of inventing a new brand identity. Gold ingot represents coins; lantern represents membership.
- Real account values, actual saved history length, masked Google address, explicit UTC save time, legal/footer links and pending-order actions can differ from the mock. The resulting long page is slightly taller.
- P3: subtle paper texture and more decorative collectible display bases can be explored later; they are not required for the account journey.

final result: passed
