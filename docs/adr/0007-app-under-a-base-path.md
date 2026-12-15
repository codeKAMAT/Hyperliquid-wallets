# 0007. Marketing at `/`, the product under `/app`, and allow-listed redirects

**Status:** Accepted · December 2026

## Context

The web build serves a marketing site, auth pages and the product from one Expo Router app. The product screens are shared with native, where there is no `/app` prefix. Signed-out deep links (an alert email linking to `/app/markets/ETH`) must survive sign-in, and a `?next=` parameter is a classic open-redirect hole.

## Decision

- The marketing site owns `/`. Auth routes sit at the root (`/sign-in`, `/sign-up` and so on), and the product is mounted at `/app` by wrapping it in `PathsProvider base="/app"`. Shared screens build every in-app href through `usePaths()` and `useNav()`, so the same screen works under `/app` on the web and at the root on native.
- The auth gate passes the app-relative path as `?next=`. [`sanitizeNextParam`](../../packages/core/domain/links.ts) accepts only a lowercase section followed by up to three parameter segments, and canonicalises wallet addresses. Schemes, hosts, `//`, dots, `%`, queries and auth pages are rejected.
- Unknown URLs under `/app` render a 404 inside the app shell (`app/+not-found.tsx`); unknown public URLs get the full-page 404.

## Consequences

- One codebase serves both URL spaces with no per-platform screen forks.
- Redirect safety is unit-tested, and Playwright drives the attack inputs end to end (`e2e/deep-links.spec.ts`).
- The end-to-end suite caught an early version that rejected `/markets/ETH` (uppercase) and `/watchlists/wl_…` (underscore). Allow-lists need tests for the legitimate cases too, not just the attacks.
