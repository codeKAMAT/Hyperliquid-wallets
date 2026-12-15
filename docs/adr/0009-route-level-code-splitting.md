# 0009. Split the web bundle per route

**Status:** Accepted · December 2026

## Context

With 58 routes, a single web bundle of about 2.0 MB meant the landing page downloaded the settings screens, the chart kit and the alert builder before first paint.

## Decision

Enable Expo Router async routes for the web only (`"asyncRoutes": { "web": true, "default": false }` in [`app.json`](../../apps/web/app.json)), keeping single-page static output. Native stays on a single bundle, where splitting has no download benefit.

## Consequences

- The build emits 68 chunks: a 1.1 MB entry (React, react-native-web, router, providers, app shell), a 640 KB shared chunk, and one chunk per route. A first visit downloads about 1.75 MB instead of about 2.0 MB.
- **The split is shallower than the route count suggests.** Route files are one-line re-exports of screens in `packages/ui`, and Metro hoists modules that several routes import into the shared chunk. So most route chunks are stubs of about 200 bytes, and only route-local code (marketing pages, case study, onboarding, the alert builder, compare) gets its own 5–35 KB chunk.
- Every route was re-crawled in a production build after the switch, with no errors and no unmatched routes. CI reports chunk count and the largest chunks on every push, so changes to the split show up in review.
- **Next:** import each heavy page module and the chart kit dynamically from its route, so they leave the shared chunk, and measure react-native-web's share of the entry. Bundle size is the main open performance item.
