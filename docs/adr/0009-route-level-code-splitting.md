# 0009. Split the web bundle per route

**Status:** Accepted · December 2026

## Context

With 58 routes, a single web bundle of about 2.0 MB meant the landing page downloaded the settings screens, the chart kit and the alert builder before first paint.

## Decision

Enable Expo Router async routes for the web only (`"asyncRoutes": { "web": true, "default": false }` in [`app.json`](../../apps/web/app.json)), keeping single-page static output. Native stays on a single bundle, where splitting has no download benefit.

## Consequences

- The build emits 68 chunks: a 1.1 MB entry (React, react-native-web, router, providers, app shell), a 640 KB shared chunk, and one chunk per route. A first visit downloads about 1.75 MB instead of about 2.0 MB.
- **The split is shallower than the route count suggests.** Route files are one-line re-exports of screens in `packages/ui`, and Metro hoists modules that several routes import into the shared chunk. So most route chunks are stubs of about 200 bytes, and only route-local code (marketing pages, case study, onboarding, the alert builder, compare) gets its own 5–35 KB chunk.
- Every route was re-crawled in a production build after the switch, with no errors and no unmatched routes. CI fails the build when first-visit JavaScript goes over budget (see the update below).
- The follow-up was to import heavy page modules dynamically. Measuring first showed that would not pay off; see the update.

## Update: measured before splitting further (December 2026)

A source-mapped production build, attributed byte by byte. A first visit to any page downloads three scripts, 1,771 KB raw (503 KB gzip):

| Share of first-visit JavaScript | Raw |
|---|---:|
| `expo-router`, including its vendored React Navigation | 457 KB |
| `react-native-web` | 285 KB |
| `react-dom` | 203 KB |
| App code: pages, marketing site, design system, core | 401 KB |
| Other packages (`react-native-svg`, `expo-font` and smaller) | 212 KB |
| Module wrappers and the chunk map | 212 KB |

- **The framework is over half of it.** `expo-router`, `react-native-web` and `react-dom` add up to 945 KB on every page, whatever the split.
- **Splitting app code further has a low ceiling.** The landing page uses about 261 KB of the 401 KB of app code, so perfect splitting would save about 140 KB raw, under 8%.
- **Granular chunking was tried and rejected.** SDK 58's experimental `experiments.chunking.mode: "granular"` drops the shared chunk and groups modules by the routes that use them. On the landing page it went from 1,809 KB to 1,787 KB decoded and from 6 requests to 40. The entry also gained a 133 KB chunk map. Time to the first heading on Slow 4G with a 4x CPU slowdown went from 5.65 s to 5.51 s (median of three), which is within noise.
- **Static rendering is the lever that would matter.** With HTML pre-rendered per route, the page would paint before any JavaScript runs. A trial `web.output: "static"` export builds every route without errors, but each page renders an empty shell for three reasons:
  - the root waits for fonts before rendering anything;
  - the theme provider waits for the saved colour scheme;
  - async routes render their loading fallback on the server.

  Reworking those gates and checking hydration in both themes is the next performance step.
- **Budget:** [`check-bundle-budget.mjs`](../../apps/web/scripts/check-bundle-budget.mjs) runs in CI after the web build. It fails when first-visit JavaScript passes 1,860 KB raw or 530 KB gzip, about 5% over today's size. A change that raises the budget should say why here.

## Update: a route layout as a split boundary (December 2026)

Trading, the Academy and Rewards added about 100 KB of route code, but one change tipped first-visit JavaScript 1 KB over the gzip budget. The Academy's index and lesson routes both imported the course text, and the public Trade page imported it too, together with the referral model. Each module was shared by two or more routes, so Metro hoisted it into the shared chunk.

- The course text now reaches pages only through context. The [`learn` layout route](../../apps/web/src/app/app/learn/_layout.tsx) is its one importer, so the text lives in that layout's chunk and loads with the first Academy page.
- The public site imports a five-line [module outline](../../packages/ui/pages/learn/outline.ts) and the [programme terms](../../packages/core/saas/rewardsProgram.ts) instead of the full modules.
- Result: 1,824 KB raw and 520 KB gzip on a first visit, 12 KB gzip under the pre-fix build, with the budget unchanged.

The rule this leaves: a large module that two routes need belongs to a layout above them, or behind a small façade module, not imported by each route.
