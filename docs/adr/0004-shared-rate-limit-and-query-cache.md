# 0004. One request-weight budget and a keyed query cache for every REST read

**Status:** Accepted · December 2026

## Context

Hyperliquid limits REST traffic to 1,200 request weight per minute per IP, and different requests cost different weights. The SaaS screens (markets, account states, portfolio history, candles, leaderboard positions) multiplied the number of readers. Several screens ask for the same data at once: the dashboard, the sidebar and a wallet page all want the same account state.

## Decision

- **One budget.** Every REST call, from the v1 monitor and the SaaS screens alike, goes through one sliding-window limiter ([`rateLimiter.ts`](../../packages/core/data/remote/rateLimiter.ts)) with a budget of 900 weight per minute, leaving headroom under the hard limit. After an HTTP 429 there is a 10–60 s cooldown, and requests time out after 15 s.
- **One cache.** SaaS reads go through a small keyed query cache ([`query.ts`](../../packages/core/saas/query.ts)). There is one in-flight request per key, results are shared by every subscriber, revisits are stale-while-revalidate, and polling pauses while the web tab is hidden.

## Consequences

- A screen cannot starve the live monitor's backfills, because they draw on the same budget.
- Opening a page that needs data another page already fetched costs nothing and renders immediately.
- This is a deliberately small cache, not TanStack Query: no mutations, retries or devtools. If a real backend arrives, adopting a library is a contained change behind the same hook signatures (`useMarkets`, `useAccountStates`, `usePortfolio`).
