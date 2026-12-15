# Wake: follow the smart money on Hyperliquid

Wake is a multi-tenant SaaS for trading desks that watch other traders. It streams every fill from the wallets you follow, ranks the 240 most profitable Hyperliquid accounts, and alerts your team when size moves. One TypeScript monorepo serves the web app, its marketing site and a React Native app for iOS and Android.

It started as a take-home brief: a live monitor for five wallets. That version is on `main` and still runs [in production](https://hyperliquid-wallets-black.vercel.app). This branch (`saas`) builds the whole product around it. That means a brand and design system, marketing and docs, auth and onboarding, the app, team settings and billing, plus the quality gates a team would run it with.

**Try it live: https://wake-hyperliquid.vercel.app**. Pick "Continue as" on the sign-in page for a seeded workspace on real Hyperliquid data; no account needed.

![Wake dashboard: live desk equity, trading PnL chart, exposure by market](docs/screenshots/wake/dashboard-dark.png)

| | |
|---|---|
| **Routes** | 58 across marketing, auth, onboarding, the app and settings, plus a branded 404 inside and outside the app |
| **Design system** | 40+ components, 7 chart types, 17 type roles, 85 icons, warm light and dark themes carried over from v1 (mocha, Source Serif headlines), documented on [`/design-system`](apps/web/src/site/DesignSystem.tsx) |
| **Tests** | 194 unit · 60 end-to-end journeys (desktop and phone) · 92 accessibility audits (WCAG 2.2 AA, every page, both themes) |
| **CI** | typecheck → lint → unit → production build with a first-visit JavaScript budget → Playwright and axe against that exact build |
| **Decisions** | 10 [architecture decision records](docs/adr/README.md) |
| **Data** | Live from Hyperliquid's public API; everything a backend would own is simulated on the device and labelled as such |

---

## Contents

- [The product](#the-product)
- [Run it](#run-it)
- [Architecture](#architecture)
- [Quality](#quality)
- [Design decisions](#design-decisions)
- [Live data, reconnects and recovery](#live-data-reconnects-and-recovery)
- [Scope: what's live and what's simulated](#scope-whats-live-and-whats-simulated)
- [Known gaps](#known-gaps)
- [Where to start reading](#where-to-start-reading)

---

## The product

Wake is built for three people. A **desk lead** needs to know the moment a watched wallet moves size, and that the right teammate saw it. An **independent trader** wants to find traders worth following. An **analyst** compares traders over time and shares the view.

| Zone | Pages |
|---|---|
| **Marketing** (`/`) | Landing with a live trade preview, product, pricing, docs (9 articles), blog (4 posts), changelog, about, careers, contact, security, status, legal (4 documents), [design system](apps/web/src/site/DesignSystem.tsx), [case study](apps/web/src/site/CaseStudy.tsx) |
| **Auth and setup** | Sign in, sign up with inline validation, check email, verify email, forgot and reset password, two-factor, accept invite, four-step onboarding |
| **App** (`/app`) | Dashboard with desk-wide PnL and address lookup; live tape with trade detail and CSV export; watchlists; discover (leaderboard with size tiers and a compare queue); markets with pinning, candles, L2 order book and funding history; wallet profile (5 tabs, custom labels, win rate); compare; alert inbox; rules for large trades or direction flips, scoped by market and side; a four-step rule builder; notifications; reports; a stream and API telemetry panel; and a ⌘K palette over all of it |
| **Settings** | Profile, security, notifications, appearance, workspace, team, billing, plans, invoices, integrations, audit log, API keys, webhooks, diagnostics, danger zone |

| Landing (dark) | Discover: 240 traders ranked live |
|---|---|
| ![Landing page with live trade preview](docs/screenshots/wake/landing-dark.png) | ![Discover leaderboard](docs/screenshots/wake/discover-dark.png) |

| Market: candles and who on the desk holds it | Alert rule builder |
|---|---|
| ![BTC market detail](docs/screenshots/wake/market-dark.png) | ![Four-step alert rule builder](docs/screenshots/wake/alert-builder-dark.png) |

| Wallet profile (light) | Team settings (light) |
|---|---|
| ![Wallet profile](docs/screenshots/wake/wallet-light.png) | ![Team settings](docs/screenshots/wake/settings-team-light.png) |

| Sign up (light) | Design system |
|---|---|
| ![Sign up with inline validation](docs/screenshots/wake/sign-up-light.png) | ![Design system page](docs/screenshots/wake/design-system-dark.png) |

**On a phone**, the web app uses the same pages, with tables that drop columns by breakpoint and a sheet for navigation:

| Landing | Dashboard | Live tape |
|---|---|---|
| <img src="docs/screenshots/wake/phone-landing.png" width="240" alt="Landing page on a phone" /> | <img src="docs/screenshots/wake/phone-dashboard.png" width="240" alt="Dashboard on a phone" /> | <img src="docs/screenshots/wake/phone-live.png" width="240" alt="Live tape on a phone" /> |

The **native app** (iOS and Android) ships the core monitor: watchlist, wallet trade feed, alerts and account. Its screens are shared with the original web app ([screenshots](#v1-the-core-monitor)). It announces the new web UI once, with a card that opens Wake or is dismissed for good. The v1 web app does the same.

---

## Run it

Prerequisites: Node 20+. Native builds also need Xcode (iOS Simulator), or the Android SDK with JDK 17.

```bash
npm install              # every workspace, from the root
npm run dev:web          # http://localhost:8081, then "Continue as" on /sign-in for a seeded workspace

npm run check            # typecheck + lint + unit tests (Turborepo)
npm run build:web        # static production build → apps/web/dist
npm run e2e              # Playwright journeys + axe audits against that build (serves it on :4173)

npm run ios              # native app on the iOS Simulator
npm run android          # native app on an Android emulator or device
```

The demo needs no account. Sign-in leads with seeded demo profiles. Sign-up also works end to end on the device: the verification code is shown on screen.

`ios/` and `android/` are generated by Expo prebuild and not committed.

---

## Architecture

```
apps/web         Expo Router routes only: marketing at /, auth at the root, the product under /app
apps/mobile      Expo Router routes for iOS and Android
packages/ui      design system (ds/), shared pages (pages/), app screens, theme
packages/core    platform-free TypeScript: domain → data → view models, plus saas/ (queries, workspace store)
```

Dependencies point one way: `apps → ui → core`. Route files are one-line re-exports, so a page is written once and every platform gets it ([ADR 0001](docs/adr/0001-monorepo-by-responsibility.md)). Core has no UI code and runs under plain Jest. View models return display-ready state, and the display rules are pure functions with tests ([ADR 0002](docs/adr/0002-view-models-in-core.md)).

```mermaid
flowchart LR
    subgraph Hyperliquid
      REST["REST /info"]
      WS["WebSocket"]
    end
    REST --> RL["Rate limiter<br/>900 weight/min, shared"] --> Q["Query cache<br/>keyed, deduped, stale-while-revalidate"]
    WS --> SOCK["One shared socket<br/>backfill and gap rows"]
    SNAP["Leaderboard snapshot<br/>(build time)"] --> Q
    Q --> VM["View models"]
    SOCK --> VM
    STORE["Workspace store<br/>(on device: team, rules, billing…)"] --> VM
    VM --> PAGES["Shared pages<br/>packages/ui"]
    PAGES --> WEB["Web /app"]
    PAGES --> NATIVE["iOS · Android"]
```

- **Every REST read** goes through one request-weight budget and a keyed query cache. Concurrent identical requests share one call, and a 429 cools the whole app down, not one screen ([ADR 0004](docs/adr/0004-shared-rate-limit-and-query-cache.md)).
- **The workspace store** stands in for a backend: teams, invites, rules, billing, webhooks, wallet labels and the audit log persist on the device. Its actions are the API a server would expose ([ADR 0005](docs/adr/0005-on-device-workspace-store.md)).
- **The leaderboard** is a 40 MB file with no CORS headers, so it is snapshotted at build time and trimmed to accounts above $100K. Positions on top of it are fetched live ([ADR 0006](docs/adr/0006-leaderboard-snapshot.md)).
- **The web URL space** puts marketing at `/` and the product under `/app` through a `PathsProvider`. Every `?next=` redirect is checked against an allow-list, so `//evil.example` never leaves the site ([ADR 0007](docs/adr/0007-app-under-a-base-path.md)).
- **The plumbing is visible.** The Live pill opens a telemetry panel with the socket's state, ping round-trip time and frame count, the shared limiter's weight in its 60-second window, and each wallet's subscription and sync state. It is the first place to look when data seems stale.
- **Routes are code-split** on the web: 68 chunks. The ADR records what that did and did not save, and the next step ([ADR 0009](docs/adr/0009-route-level-code-splitting.md)).

---

## Quality

**CI** ([`ci.yml`](.github/workflows/ci.yml)) runs on every push and pull request:

1. **Check:** typecheck, lint and unit tests across all four workspaces.
2. **Build:** the production web build that would be deployed. A budget check fails the job if the JavaScript a first visit downloads grows past 1,860 KB raw or 530 KB gzip, and writes the per-file sizes to the job summary.
3. **End-to-end:** Playwright and axe against that same build, on a desktop and a Pixel 7 viewport. The HTML report is uploaded as an artifact on every run.

**End-to-end journeys** ([`apps/web/e2e`](apps/web/e2e)) cover:

- sign-up with validation → verify → onboarding, with the workspace persisted;
- ⌘K navigation;
- the alert builder, including a market page pre-filling its scope;
- the telemetry panel;
- deep links into markets, settings and wallets (lower-case addresses are canonicalised);
- redirect safety (`https://evil.example`, `//evil.example`, `/x/../../evil`);
- the in-app 404;
- sign-out re-gating the app.

A shared fixture fails any test that logs a console error or throws on the page, so a passing journey is also a clean one.

**Accessibility** ([`a11y.spec.ts`](apps/web/e2e/a11y.spec.ts)): axe checks every public and app page against WCAG 2.0, 2.1 and 2.2 A/AA, in light and dark, and expects **zero violations**. Getting there meant fixing more than 200 violation instances. The fixes live in design-system primitives, so new pages inherit them ([ADR 0010](docs/adr/0010-accessibility-in-the-design-system.md)):

- `VisuallyHidden` and `Spoken` give a dense row one spoken sentence without breaking Label in Name.
- `Table` keeps controls out of the clickable row target.
- Colour tokens are AA-checked in both themes.
- Buy and sell are always written as words as well as shown in colour.

**Unit tests** ([`packages/core`](packages/core)) cover:

- the one-time new-UI announcement: first show, remembered dismissal, storage failures;

- the domain: exact decimal money and fill identity;
- the rate limiter and query cache;
- alert rules: size thresholds, direction flips, market and side scope, firing once;
- order-book and funding parsing, desk-wide PnL aggregation and trade statistics;
- the socket lifecycle, with a fake socket;
- repositories and sync, with a fake API;
- redirect sanitising;
- leaderboard ranking;
- demo-data ordering and determinism;
- chart scales.

---

## Design decisions

UX principles are applied where they solve a specific problem, not as decoration. The [case study](apps/web/src/site/CaseStudy.tsx) (`/case-study` in the app) tells the full story: personas, information architecture, decisions and how a team would run it.

| Problem | Decision | Principle |
|---|---|---|
| Busy wallets print several fills a second, so rows moved under the cursor | Pause freezes the list and counts new prints in a pill; new rows flash once in their side's tint | Change blindness |
| One form with trigger, wallets, threshold and channels was easy to get subtly wrong | A four-step rule builder, one decision per step, with a live sentence saying exactly what will fire | Hick's law · Recognition over recall |
| Fake data next to real data invites distrust | Market and wallet data are live; accounts, billing and invites are labelled as simulated, and data views name their source | Trust and credibility |
| Analysts jump between wallets, markets and settings all day | ⌘K over pages, live wallets, 80 markets, 60 traders and actions; pasting an address opens it | Recognition over recall · Fitts's law |
| Eight-column tables don't fit a phone | Each column declares the breakpoint it hides below | Progressive disclosure |
| An equity chart showed a withdrawal as a 62% "loss" | The dashboard charts trading PnL by default, with equity one toggle away | Mental models |
| Errors shown mid-keystroke read as scolding; errors shown only on submit come too late | Each sign-up field validates when it loses focus, and the message says how to fix it ("Use at least 10 characters, or mix in numbers and symbols") | Inline validation |

---

## Live data, reconnects and recovery

The live monitor is the original core of the app, and the SaaS builds on it unchanged ([ADR 0003](docs/adr/0003-one-socket-overlapping-history.md)).

- **One WebSocket** serves all wallets ([`wsClient.ts`](packages/core/data/remote/wsClient.ts)):
  - a 30 s ping and a 50 s stale check catch half-open connections;
  - reconnects use exponential backoff with jitter;
  - a generation counter drops late events from replaced sockets.
- **History overlaps the stream.** REST history is requested after the live subscription is up, so the two overlap and nothing falls between them. Fills are merged newest first and deduplicated by `tid:oid`, because both sides of a trade share a `tid`.
- **Recovery after a drop, backgrounding or going offline:**
  - Wallets backfill from the last time their data was complete, using `userFillsByTime`.
  - If that page is full (2,000 fills), the newest page is fetched too.
  - If the two pages still don't meet, the feed shows an explicit **gap row** instead of silently losing trades.
- **Offline-first start:** the newest 500 trades per wallet are saved on the device and restored before the socket connects.
- **Exact money math:** `px × sz` and threshold comparisons use BigInt decimals, so a $10,000.00 trade matches a $10,000 rule.
- **Alerts fire once:** a per-wallet checkpoint is loaded before the socket connects, so reconnects and restarts never alert twice.

```mermaid
sequenceDiagram
    participant R as WalletRepository
    participant WS as WebSocket
    participant API as REST /info
    R->>WS: subscribe to the wallet's fills
    WS-->>R: snapshot (~30 newest), then each new fill live
    R->>API: userFills (history, when the wallet is opened)
    API-->>R: up to 2,000 fills, merged with the stream (deduped by tid:oid)
    WS--xR: connection lost (network, background or offline)
    Note over R: remember "complete up to time T"
    WS-->>R: reconnected: new snapshot
    R->>API: userFillsByTime(from T)
    alt fewer than 2,000 fills
        API-->>R: everything missed: hole closed, back to Live
    else full page (2,000)
        R->>API: userFills (newest 2,000)
        alt the two pages overlap
            API-->>R: hole closed, back to Live
        else still apart (more than ~4,000 missed)
            API-->>R: show an explicit gap row
        end
    end
```

| | iOS | Android | Web |
|---|---|---|---|
| Background | Socket paused on `background`, backfill on return | Same | Paused after the tab is hidden for 15 s |
| Storage | AsyncStorage | AsyncStorage | localStorage |
| Links | `walletdemo://wallets/<address>` | Same | URL paths; reload works on any route |
| Offline open | App bundle and saved trades | Same | Service worker precaches the shell; saved trades from localStorage |

---

## Scope: what's live and what's simulated

| Live, from Hyperliquid's public API | Simulated on the device, labelled in the UI |
|---|---|
| Trades on the live desk (WebSocket), positions, account values, PnL history, markets, funding and its history, open interest, candles, L2 order books, the market stats on the landing page | Accounts and sign-in, teams and invites, billing, plans and invoices, notification delivery, webhooks and their deliveries, API keys, the audit log, integrations |
| The leaderboard ranking (snapshot taken at build time, dated on the page) | Alert history before the session started |

There is no server, so nothing leaves the browser except read-only calls to Hyperliquid. No wallet connection and no keys.

---

## Known gaps

- **First paint waits for JavaScript.** A first visit downloads 503 KB gzip, and over half of it is the framework (`expo-router`, `react-native-web`, `react-dom`), so further splitting saves under 8%. Static rendering is the real fix. A trial export works, but three render gates (fonts, saved theme, async routes) still leave the pre-rendered HTML empty. CI holds first-visit JavaScript to a budget in the meantime ([ADR 0009](docs/adr/0009-route-level-code-splitting.md)).
- **Alerts are in-app only.** Rules evaluate in the browser while it is open. Push, email and Slack delivery need a server.
- **The native app** ships the core monitor, not the full SaaS. The SaaS pages are React Native components, but only the web app has the shell that hosts them so far, and they haven't been run on a device.
- **iOS** is verified on the Simulator only. An installable build needs a signing identity, for example through EAS Build.
- **Bounded recovery:** past about 4,000 missed fills the feed shows a gap rather than paging further, to protect the rate limit.
- **The leaderboard** is as fresh as the last build. Positions shown on it are live.

---

## Where to start reading

| To see | Start at |
|---|---|
| How a page is built | [`Dashboard.tsx`](packages/ui/pages/Dashboard.tsx): live queries, cards, charts, empty and error states |
| The design system | [`packages/ui/ds`](packages/ui/ds), then [`theme.ts`](packages/ui/theme.ts) for tokens and AA colour helpers |
| Data fetching | [`query.ts`](packages/core/saas/query.ts) (cache and dedupe) → [`market.ts`](packages/core/saas/market.ts) and [`live.ts`](packages/core/saas/live.ts) |
| The simulated backend | [`workspace.tsx`](packages/core/saas/workspace.tsx) and [`demo.ts`](packages/core/saas/demo.ts) |
| Live fills, reconnects and gaps | [`wsClient.ts`](packages/core/data/remote/wsClient.ts) → `recover()` in [`walletRepository.ts`](packages/core/data/repositories/walletRepository.ts) |
| Redirect safety | `sanitizeNextParam` in [`links.ts`](packages/core/domain/links.ts) and its tests |
| The app shell and ⌘K | [`AppShell.tsx`](apps/web/src/shell/AppShell.tsx), [`CommandPalette.tsx`](apps/web/src/shell/CommandPalette.tsx) |
| Tests | [`apps/web/e2e`](apps/web/e2e) and the `__tests__` folders in [`packages/core`](packages/core) |
| Why things are the way they are | [`docs/adr`](docs/adr/README.md) |

---

## v1: the core monitor

The original five-wallet monitor, as it ships in the native app. These screenshots are from the Android release build.

| Watchlist | Wallet trade feed and live toast | Alert rule |
|---|---|---|
| <img src="docs/screenshots/mobile-watchlist.png" width="240" alt="Native watchlist" /> | <img src="docs/screenshots/mobile-wallet-feed.png" width="240" alt="Native wallet trade feed" /> | <img src="docs/screenshots/mobile-alert-rule.png" width="240" alt="Native alert rule" /> |

v1 was checked on an Android 16 emulator using a release build:

- 33 of 34 flow checks passed. The one miss is timing-dependent: the reconnect can finish before a screen dump catches the in-between status.
- 7 of 7 network and profile checks, and 8 of 8 offline-first checks, passed.
- Scrolling about 2,500 fills while about 3 fills a second arrived: 0.06% janky frames, p95 frame time 19 ms.

It was also checked on an iPhone 17 Pro Simulator, using a release build without a dev server.
