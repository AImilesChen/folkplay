# FolkPlay · TAOQUAN

A Chinese night-market ring-toss browser game built with TypeScript, Three.js and Rapier.

- Classic Toss: 20 rings per round, from inventory.
- Clear the Booth, Ring Shower and Magic Ring: separate modes using virtual coins.
- Confirmed scores accumulate separately for each mode, including early exits and switches.
- Recent results and collectibles stay in the current browser. There are no accounts, cash purchases, physical prizes or public leaderboards in this release.
- Landscape play on phones; portrait pauses the same round.

## Development

Requires Node.js 24 or later.

```sh
cd frontend
npm ci
npm run build:candidate
npm test
npm run preview:candidate
```

The candidate server listens on http://127.0.0.1:8789/. Candidate builds exclude developer pages and local test credits and remain noindex.

`npm run dev` runs the isolated development build on port 8788. Its developer tools are excluded from production.

## Production

```sh
cd frontend
npm run build:production
npx wrangler deploy --config wrangler.production.jsonc
```

Review site.config.json, support mailbox readiness, domain configuration and release checks before production. Publish the verified Git commit before deploying its assets. Authentication belongs in the local credential store or CI secrets; never commit tokens.

Support: support@folkplay.org · Website: https://folkplay.org
