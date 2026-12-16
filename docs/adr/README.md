# Architecture decision records

Short records of decisions that shape this codebase: the context at the time, what was decided, and what it costs. Each one is still in force unless its status says otherwise.

| # | Decision | Status |
|---|---|---|
| [0001](0001-monorepo-by-responsibility.md) | Monorepo split by responsibility: apps hold routes only | Accepted |
| [0002](0002-view-models-in-core.md) | View models in a platform-free core; screens render state | Accepted |
| [0003](0003-one-socket-overlapping-history.md) | One shared WebSocket, history that overlaps the stream, explicit gaps | Accepted |
| [0004](0004-shared-rate-limit-and-query-cache.md) | One request-weight budget and a keyed query cache for every REST read | Accepted |
| [0005](0005-on-device-workspace-store.md) | The "backend" is an on-device workspace store, and simulated data is labelled | Accepted |
| [0006](0006-leaderboard-snapshot.md) | Snapshot the leaderboard at build time, fetch positions live | Accepted |
| [0007](0007-app-under-a-base-path.md) | Marketing at `/`, the product under `/app`, and allow-listed redirects | Accepted |
| [0008](0008-pressable-link.md) | `PressableLink` instead of `Link asChild` around pressables | Accepted |
| [0009](0009-route-level-code-splitting.md) | Split the web bundle per route | Accepted |
| [0010](0010-accessibility-in-the-design-system.md) | Accessibility lives in design-system primitives and is audited in CI | Accepted |
| [0011](0011-paper-trading-as-a-pure-engine.md) | Paper and copy trading as a pure engine over live data | Accepted |
| [0012](0012-motion-and-loading-states.md) | Motion and loading states as design-system primitives (and the link reload fix) | Accepted |

New records copy the shape of the existing ones: **Context**, **Decision**, **Consequences**. Keep them under a page; link code rather than paste it.
