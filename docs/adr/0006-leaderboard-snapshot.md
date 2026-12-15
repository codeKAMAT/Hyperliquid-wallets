# 0006. Snapshot the leaderboard at build time, fetch positions live

**Status:** Accepted · December 2026

## Context

Discover ranks Hyperliquid's most profitable traders. The public leaderboard is a file of about 40 MB served without CORS headers, so a browser cannot fetch it, and parsing it on a phone would be slow even if it could.

## Decision

[`scripts/snapshot-leaderboard.mjs`](../../scripts/snapshot-leaderboard.mjs) fetches the leaderboard at build time, keeps the top accounts above $100K with their PnL, ROI and volume per window, and writes a compact JSON snapshot. [`leaderboard.ts`](../../packages/core/saas/leaderboard.ts) types it. Positions and account values on Discover and wallet pages are fetched live, per address, through the shared query cache ([0004](0004-shared-rate-limit-and-query-cache.md)).

## Consequences

- Discover renders instantly, and the snapshot date is shown on the page so the ranking's age is never hidden.
- Rankings are only as fresh as the last build. In production this would be a scheduled server job writing to a CDN-cached endpoint, and the client code would not change.
