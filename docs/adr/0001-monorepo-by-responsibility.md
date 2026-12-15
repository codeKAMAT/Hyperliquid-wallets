# 0001. Monorepo split by responsibility: apps hold routes only

**Status:** Accepted · December 2026

## Context

The product ships to iOS, Android and the web from one TypeScript codebase. Without firm boundaries, a cross-platform app drifts. Screens import network code, the web app forks a screen to fix a layout, and domain rules end up in components where nothing can test them.

## Decision

npm workspaces and Turborepo, split by responsibility rather than by feature:

| Package | Owns | May import |
|---|---|---|
| `apps/web`, `apps/mobile` | Expo Router route files, platform shells (web desktop shell, marketing site) | `ui`, `core` |
| `packages/ui` | Design system (`ds/`), shared screens (`pages/`), theme, motion | `core` |
| `packages/core` | Domain (decimals, fills, thresholds, links), data (socket, REST, cache, repositories), view models, the SaaS workspace store | nothing app-level, no React Native in `domain/` |

Route files are one-line re-exports of shared screens wherever the platforms agree. Dependencies point one way: `apps → ui → core`.

## Consequences

- A screen fixed once is fixed on every platform. The web-only shell and marketing site are the only forks, and they are deliberate.
- `core` runs under plain Jest with no renderer, which is why its unit tests (194 of them) finish in about two seconds.
- Turborepo caches `typecheck`, `lint` and `test` per package, so CI and local `npm run check` only redo what changed.
- The cost is indirection: finding a screen means following a route file into `packages/ui/pages`. [`AGENTS.md`](../../AGENTS.md) documents where code goes.
