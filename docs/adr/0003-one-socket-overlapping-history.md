# 0003. One shared WebSocket, history that overlaps the stream, explicit gaps

**Status:** Accepted · December 2026 (from v1.0)

## Context

Hyperliquid streams fills over a WebSocket and serves history over REST. Phones drop connections, background apps, and go offline. A naive client loses the fills that land between "history loaded" and "stream subscribed", double-counts trades that both sources return, and fires alerts again after every reconnect.

## Decision

- **One socket** for every watched wallet ([`wsClient.ts`](../../packages/core/data/remote/wsClient.ts)): a 30 s ping, a 50 s stale check for half-open connections, backoff with jitter, and a generation counter so late events from a replaced socket are ignored.
- **History is requested after the subscription is live**, so REST and the stream overlap. Fills merge newest-first, deduplicated by `tid:oid`.
- **Recovery** backfills with `userFillsByTime` from the last moment each wallet was known complete. If more than about 4,000 fills were missed, the feed shows an explicit **gap row** rather than paging without bound or silently dropping trades.
- **Alerts fire once:** only live fills that arrive after a rule was enabled are eligible, against a per-wallet checkpoint persisted before the socket connects.

## Consequences

- No silent data loss. The worst case is visible and honest (a gap row), and the data on both sides of it is correct.
- Reconnects and restarts never re-alert.
- Recovery is bounded to protect the shared rate limit ([0004](0004-shared-rate-limit-and-query-cache.md)). Very long outages show a gap rather than full history.
