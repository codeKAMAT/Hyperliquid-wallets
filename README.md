# Hyperliquid Wallet Monitor

Live monitor for up to five Hyperliquid wallets on **web, iOS, and Android**, built as an offline-first TypeScript monorepo sharing one core data/domain layer and one React Native UI kit.

**Live web app:** https://hyperliquid-wallets-black.vercel.app (desktop layout at ≥ 1024 px, mobile app screens below 1024 px, installable offline-capable PWA).

**Builds:** [Release v1.0.0](https://github.com/codeKAMAT/Hyperliquid-wallets/releases/tag/v1.0.0) has the Android APK (release build, sideloadable) and an iOS Simulator build, with install steps. A physical iPhone needs a signed `.ipa`, which requires an Apple Developer account (see the release notes).

> **Direct-from-client architecture:** Both apps read Hyperliquid's public APIs directly (`POST https://api.hyperliquid.xyz/info` and `wss://api.hyperliquid.xyz/ws`). There is no custom backend, generated/simulated market data, wallet connection, signing, or API key.

---

## Table of contents

1. [Assignment Requirements Coverage Matrix](#assignment-requirements-coverage-matrix)
2. [System Design & Frontend Architecture](#system-design--frontend-architecture)
3. [Design System](#design-system)
4. [Offline-First, Sync, Recovery & Alerts](#offline-first-sync-recovery--alerts)
5. [Security, State Isolation & Navigation](#security-state-isolation--navigation)
6. [Testing, Verification & Performance](#testing-verification--performance)
7. [Monorepo Layout & Running Locally](#monorepo-layout--running-locally)
8. [Architecture Traceability (Follow-up Guide)](#architecture-traceability-follow-up-guide)
9. [Known Gaps & Tradeoffs](#known-gaps--tradeoffs)

---

## Assignment Requirements Coverage Matrix

Every requirement from the **Mochatrade Frontend Assignment** is mapped below to its implementation and verification:

| Assignment Requirement | Status | Implementation (`packages/` & `apps/`) | Verification |
|---|---|---|---|
| **Platforms:** Web, iOS, and Android | Covered | `apps/web` (Expo Web + Desktop shell + PWA) & `apps/mobile` (Expo Router iOS/Android) sharing `packages/core` and `packages/ui` | Web production build + Chrome E2E; Android release emulator E2E; iOS Simulator launch & render |
| **Direct public APIs only:** `POST /info` (`userFills`, `userFillsByTime`) & `WSS /ws` (`userFills`); no backend or fake events | Covered | `InfoClient` ([hyperliquidApi.ts](packages/core/data/remote/hyperliquidApi.ts)), `HlSocket` ([wsClient.ts](packages/core/data/remote/wsClient.ts)) | Tested against live `api.hyperliquid.xyz` + unit tests with `fakeApi`/`fakeSocket` |
| **Editable wallet config (max 5):** Replaceable addresses, no add/remove UI | Covered | [wallets.json](packages/core/config/wallets.json), validated by `parseWalletConfig()` ([config.ts](packages/core/domain/config.ts)) | Unit tests ([config.test.ts](packages/core/domain/__tests__/config.test.ts)); skips invalid/duplicate entries with warnings |
| **Trade scope:** Original-dex USDC perps only; exclude spot & HIP-3 perps; real fields & IDs (`tid:oid`) | Covered | `isScopedPerpCoin()`, `parseFill()`, `parseFillBatch()` ([fills.ts](packages/core/domain/fills.ts)); exact BigInt `Dec` `px × sz` ([decimal.ts](packages/core/domain/decimal.ts)) | Unit tests ([fills.test.ts](packages/core/domain/__tests__/fills.test.ts), [decimal.test.ts](packages/core/domain/__tests__/decimal.test.ts)); `outOfScope` counted in UI |
| **Watchlist:** Label, short address, latest trade, independent connection status, empty state | Covered | `WatchlistScreen` ([WatchlistScreen.tsx](packages/ui/screens/WatchlistScreen.tsx)), `Overview` ([Overview.tsx](apps/web/src/desktop/Overview.tsx)), `useWatchlistViewModel` / `useWalletCardViewModel` ([useWatchlistViewModel.ts](packages/core/viewmodels/useWatchlistViewModel.ts)), `presentCardTrade` ([presenters.ts](packages/core/viewmodels/presenters.ts)); auto-probes `userFills` once when 30-fill snapshot has only out-of-scope fills | Live web + Android E2E + presenter unit tests ([presenters.test.ts](packages/core/viewmodels/__tests__/presenters.test.ts)) |
| **Desktop first impression (signed-out preview):** Real live trades before sign-in | Covered | `DesktopSignIn` ([DesktopSignIn.tsx](apps/web/src/desktop/DesktopSignIn.tsx)), `useLivePreviewViewModel` ([useLivePreviewViewModel.ts](packages/core/viewmodels/useLivePreviewViewModel.ts)) | Typechecked, linted, unit-tested presenters (`presentPreviewRow`, `mergePreviewFills`, `previewStatus`) |
| **Trade feed:** Full address, newest-first rows (symbol, side, price, size, notional, time), `dir` separate from side | Covered | `WalletFeed` ([WalletFeed.tsx](packages/ui/WalletFeed.tsx)), `FillRow` ([components.tsx](packages/ui/components.tsx)), `addressChunks()` ([presenters.ts](packages/core/viewmodels/presenters.ts)) | Live web + Android E2E; unit-tested chunking & formatting |
| **Filtering, virtualization & scroll pinning:** Symbol + Buy/Sell filters, paging without rendering all rows, preserve filters/scroll + new-trades pill | Covered | `useWalletFeedViewModel` (`useDeferredValue`, `session.filters`), `FlatList` (`getItemLayout`, `windowSize={11}`, `removeClippedSubviews`), `loadOlder()` (`userFillsByTime`), `useScrollPinning` ([useScrollPinning.ts](packages/ui/feed/useScrollPinning.ts)) | Web E2E (`scrollTop 1500 → 1500`, `2,067 → 2,535` load older) + Android release scrolling (`<1%` jank) |
| **Health vs. last trade:** Quiet wallets stay `Live`; heartbeats detect half-open sockets | Covered | `walletStatus()` ([connectionStatus.ts](packages/core/viewmodels/connectionStatus.ts)), `lastTradeText()`, `HlSocket` 30s ping / 50s stale check ([wsClient.ts](packages/core/data/remote/wsClient.ts)) | `wsClient.test.ts` + `presenters.test.ts` + live socket drop tests |
| **In-app alerts & persistence:** Threshold > 0, enable/disable, live foreground-only, inbox + unread count, open navigates to wallet, `{ v: 1, t, keys }` checkpoint | Covered | `AlertRuleScreen` ([AlertRuleScreen.tsx](packages/ui/screens/AlertRuleScreen.tsx)), `AlertsScreen` ([AlertsScreen.tsx](packages/ui/screens/AlertsScreen.tsx)), `AlertToastHost` ([AlertToastHost.tsx](packages/ui/AlertToastHost.tsx)), `AlertRepository` ([alertRepository.ts](packages/core/data/repositories/alertRepository.ts)), `parseThreshold` ([threshold.ts](packages/core/domain/threshold.ts)), `checkpoint.ts` ([checkpoint.ts](packages/core/domain/checkpoint.ts)) | Unit tests ([threshold.test.ts](packages/core/domain/__tests__/threshold.test.ts), [checkpoint.test.ts](packages/core/domain/__tests__/checkpoint.test.ts), [alertRepository.test.ts](packages/core/data/repositories/__tests__/alertRepository.test.ts)) + live E2E |
| **Recovery, rate limits & memory control:** Boundary overlap, `userFillsByTime` backfill, explicit `Gap` rows, 900/min limiter, bounded retention, resource cleanup | Covered | `WalletRepository` (`recover`, `RETAIN_VIEWED=12,000`, `RETAIN_BACKGROUND_WITH_HISTORY=2,500`, `RETAIN_BACKGROUND_NO_HISTORY=200`) ([walletRepository.ts](packages/core/data/repositories/walletRepository.ts)), `WeightLimiter` ([rateLimiter.ts](packages/core/data/remote/rateLimiter.ts)), `Session.dispose()` ([session.ts](packages/core/data/session.ts)) | Unit tests (`walletRepository.test.ts`, `rateLimiter.test.ts`, `syncManager.test.ts`) + Web 15-open/close leak check |
| **Offline-first cache:** Instant cached trades on launch with freshness timestamp; deferred REST while offline | Covered | `FillCache` (`CACHE_MAX_FILLS = 500`, versioned `v: 1` compact row validation) ([fillCache.ts](packages/core/data/local/fillCache.ts)), `SyncManager` ([syncManager.ts](packages/core/data/sync/syncManager.ts)) | `fillCache.test.ts`, `walletRepository.offline.test.ts`, `session.offline.test.ts` + Web & Android offline E2E |
| **Mobile lifecycle & deep links:** Background pause/flush, resume recovery, safe areas, keyboard, back nav, `walletdemo://wallets/<addr>`, web direct load/refresh, error routes | Covered | `systemLifecycle` ([lifecycle.ts](packages/core/data/sync/lifecycle.ts)), `+native-intent.tsx` ([+native-intent.tsx](apps/mobile/src/app/+native-intent.tsx)), `links.ts` ([links.ts](packages/core/domain/links.ts)), `UnknownWallet` ([UnknownWallet.tsx](packages/ui/UnknownWallet.tsx)), `UnsupportedLinkScreen` ([UnsupportedLinkScreen.tsx](packages/ui/screens/UnsupportedLinkScreen.tsx)), `vercel.json` + Workbox SPA fallback | `links.test.ts` + Android deep-link/background E2E + Web SPA/PWA E2E |
| **Security & user state:** 2 demo profiles, isolated persistence, synchronous teardown + abort on sign-out/switch/reset, `next=` link gating, untrusted API validation | Covered | `PROFILES` ([profiles.ts](packages/core/data/profiles.ts)), `SessionProvider` ([SessionProvider.tsx](packages/core/state/SessionProvider.tsx)), `AuthGate` ([AppLayout.tsx](packages/ui/navigation/AppLayout.tsx)), `storageKeys` (`hlwm:v1:p:<profileId>:…`) ([storage.ts](packages/core/data/local/storage.ts)) | Web & Android profile isolation, session reset, external `next=` rejection tests |
| **Performance instrumentation:** Web FCP, `open → first row`, `API wait` vs. `validate` vs. `merge+render → painted`, mobile frame times | Covered | `shared/perf.ts` ([perf.ts](packages/core/shared/perf.ts)), `Account → Performance timings` ([AccountScreen.tsx](packages/ui/screens/AccountScreen.tsx)) | Measured on production web build & Android release build (`dumpsys gfxinfo`) |

---

## System Design & Frontend Architecture

### 1. Monorepo & Dependency Boundaries

```
apps/
  mobile/        Expo Router app (iOS + Android). Thin route wrappers + native +native-intent.tsx.
                 Native projects generated via CNG (app.json); ios/ and android/ are gitignored.
  web/           Expo Web app (react-native-web). Shares every screen on narrow viewports (< 1024 px),
                 adds desktop shell + live signed-out landing page at >= 1024 px, plus PWA precaching.
packages/
  core/          @wallet-monitor/core — platform-agnostic TypeScript:
                 domain/ -> data/ (remote, local, repositories, sync, session) -> state/ -> viewmodels/
  ui/            @wallet-monitor/ui — theme tokens, components, feed hooks, navigation layouts, screens
```

**Strict one-way dependency rules:**
- `apps/*` → `packages/ui` → `packages/core`
- Inside `packages/core`: `viewmodels` → `state` / `repositories` → `data sources` (`remote`, `local`) → `domain` (zero dependencies)
- `packages/core` imports no React Native UI components or stylesheets; views contain no business logic, decimal math, or API calls.

**Why one React Native UI kit instead of a separate Next.js/DOM web app?**
On mobile viewports (`< 1024 px`), the web app and installed PWA must behave identically to the native mobile app. Sharing one set of screens via `react-native-web` eliminates duplicated feed, filter, alert, and state logic, while `useLayoutMode()` (`DESKTOP_MIN_WIDTH = 1024` in [responsive.ts](packages/ui/responsive.ts)) swaps only the outer desktop shell (`DesktopSignIn`, `DesktopShell`, `Sidebar`, `TopBar`, `Overview`) and table row presentation (`FillRow` `'table'` variant). Because there is no server component or backend logic, `expo export -p web` emits a purely static bundle served from Vercel CDN.

### 2. High-Level System Architecture

```mermaid
flowchart TB
    subgraph External["Hyperliquid Public APIs (No Backend)"]
        REST["POST https://api.hyperliquid.xyz/info\n(userFills, userFillsByTime)"]
        WSS["WSS wss://api.hyperliquid.xyz/ws\n(userFills + 30s heartbeat ping)"]
    end

    subgraph DataSources["Data Sources (packages/core/data)"]
        Info["InfoClient + global WeightLimiter\n(900/min budget, 15s timeout, 429 cooldown)"]
        Sock["HlSocket\n(1 shared WS, generation guard, backoff)"]
        Cache["FillCache\n(v:1 compact rows, max 500/wallet, 3s write-behind)"]
        KV["KV Storage\n(AsyncStorage native / localStorage web)"]
    end

    subgraph SessionRoot["Session Composition Root (packages/core/data/session.ts)"]
        Sync["SyncManager + systemLifecycle\n(AppState + NetInfo + 15s web grace)"]
        WRepo["WalletRepository x N\n(merge, dedup tid:oid, backfill, gaps, 100ms coalesce)"]
        ARepo["AlertRepository\n(rules, inbox cap 100, {v:1, t, keys} checkpoints)"]
    end

    subgraph Presentation["State & Presentation (packages/core)"]
        Stores["Observable Store(T) + useStoreSelector\n(per-wallet slice isolation)"]
        VMs["ViewModels & Pure Presenters\n(useWatchlist, useWalletFeed, useAlertRule, useAlerts, useLivePreview)"]
    end

    subgraph Views["Views (packages/ui & apps/*)"]
        SharedUI["Shared Screens & Virtualized FlatList\n(Watchlist, WalletFeed, AlertRule, Alerts, Account)"]
        DesktopUI["Web Desktop Shell >= 1024px\n(DesktopSignIn, DesktopShell, Sidebar, TopBar, Overview)"]
    end

    REST <--> Info
    WSS <--> Sock
    Info --> WRepo
    Sock --> WRepo
    Cache <--> KV
    ARepo <--> KV
    WRepo <--> Cache
    Sync --> Sock
    Sync --> WRepo
    Sync --> ARepo
    WRepo -->|"new fills (source)"| ARepo
    WRepo --> Stores
    ARepo --> Stores
    Sock --> Stores
    Sync --> Stores
    Stores --> VMs
    VMs --> SharedUI
    VMs --> DesktopUI
```

### 3. Reactive State, Rendering & Memory Control

The app avoids global context re-render cascades with small, typed external stores ([store.ts](packages/core/shared/store.ts)) read through React 19's `useSyncExternalStore`:

- **Selector-level subscriptions (`useStoreSelector`):** Each `WalletRow` / `SidebarWallet` subscribes only to its own `WalletRepository.state` slice (`fills.slice(0, 24)`, `sync`, `gaps`, `emptyReason`, `cachedAt`) using a custom `cardSliceEqual` check ([useWatchlistViewModel.ts](packages/core/viewmodels/useWatchlistViewModel.ts)). Updates to Trader 1 or paging older history at the bottom of a wallet never re-render unrelated rows.
- **Burst coalescing vs. immediate publishes:** Busy Hyperliquid wallets can emit multiple fills per second. `WalletRepository` buffers high-frequency state patches behind a `100 ms` coalescing timer (`notifyDelayMs = 100`), while user-initiated operations (`loadInitialHistory`, `loadOlder`, `restore`) call `publishNow()` immediately ([walletRepository.ts](packages/core/data/repositories/walletRepository.ts)).
- **Non-blocking filter input:** `useWalletFeedViewModel` separates controlled input state (`coin`) from `appliedCoin = useDeferredValue(coin)`, keeping typing responsive across thousands of fills, while `useStableSuggestions` freezes the 6 most-traded symbol chips after history loads so chips never jump under the user's tap/click ([useWalletFeedViewModel.ts](packages/core/viewmodels/useWalletFeedViewModel.ts)).
- **Pinned scrolling without list churn:** When scrolled past `1.5` rows (`PIN_ROWS = 1.5`), `useScrollPinning` holds `pinnedHead` steady, slices off newly arrived top fills, and counts `newCount` for the `"↑ N new trades"` pill. `sameRows()` reuses the exact prior `items` array reference when visible rows haven't changed so `FlatList` performs zero diffing while pinned ([useScrollPinning.ts](packages/ui/feed/useScrollPinning.ts), [feedRows.ts](packages/ui/feed/feedRows.ts)).
- **Fixed-height virtualization:** `FillRow` uses fixed heights (`ROW_HEIGHT = 64` on mobile lists, `TABLE_ROW_HEIGHT = 48` on desktop tables), enabling O(1) `getItemLayout` without dynamic row measurement, paired with `initialNumToRender={20}`, `maxToRenderPerBatch={20}`, `windowSize={11}`, and `removeClippedSubviews` on Android ([WalletFeed.tsx](packages/ui/WalletFeed.tsx)).
- **Bounded memory retention:** `WalletRepository.trimIfNeeded()` caps retained fills at `12,000` while a viewer is mounted (`RETAIN_VIEWED`), `2,500` when backgrounded with loaded history (`RETAIN_BACKGROUND_WITH_HISTORY`), and `200` for watchlist-only wallets (`RETAIN_BACKGROUND_NO_HISTORY`), updating `floorTime` so trimmed history stays recoverable via `"Load older trades"`.

---

## Design System

The visual language is adapted from **Mochatrade's public design system** (`mochatrade.com`): warm near-black surfaces in dark mode, warm paper surfaces in light mode, mocha as the single brand color, and saturated green/orange reserved strictly for buy/sell market data.

### 1. Theme Architecture & Runtime Switching

- **Single source of truth ([theme.ts](packages/ui/theme.ts)):** Both `themes.dark` and `themes.light` implement the exact same `Theme` schema (`palette`, `tone`, `warnText`, `type`, `common`). Every screen reads tokens via `useTheme()` and caches per-theme `StyleSheet` instances via `makeStyles()` ([ThemeProvider.tsx](packages/ui/ThemeProvider.tsx)).
- **Appearance persistence:** `ThemeProvider` reads `hlwm:v1:appearance` (`'system' | 'light' | 'dark'`) before mounting children to avoid a wrong-theme flash, keeps native chrome aligned via `expo-system-ui` (`SystemUI.setBackgroundColorAsync`) and `Appearance.setColorScheme`, and supports live switching from **Account → Appearance**, the desktop **Sidebar** footer, and the desktop **Sign-in** header.

### 2. Color Palette & Accessibility Contrast

| Token | Dark Hex | Light Hex | Semantic Role |
|---|---|---|---|
| `bg` | `#0b0908` | `#f7f5f1` | App canvas / page background |
| `surface` | `#171310` | `#ffffff` | Cards, panels, desktop sidebar & sign-in rail |
| `board` | `#1b1512` | `#efebe5` | Raised rows, table headers, hover fills, segmented track |
| `raised` | `#2a241f` | `#e5dfd7` | Active navigation items, selected controls |
| `border` / `line` | `#3a342f` / `#f1f0ef14` | `#ddd5cb` / `#2a1d171a` | Hairline panel borders (`border`) and inner row dividers (`line`) |
| `fg` / `fg2` | `#f1f0ef` / `#c6c5c2` | `#1d1916` / `#4a433d` | Primary & secondary ink (WCAG AA compliant) |
| `muted` / `faint` | `#8b8a87` / `#6c6b68` | `#6b645d` / `#a49b92` | Captions/timestamps (`muted`) and decorative dividers/addresses (`faint`) |
| `mocha` / `onMocha` | `#c4552d` / `#ffffff` | `#c4552d` / `#ffffff` | Primary CTA, unread badges, active alerts |
| `accentText` / `accentTint` | `#f2a283` / `#c4552d2e` | `#a8431f` / `#c4552d1a` | Alert chips & links (AA contrast adjusted per scheme) |
| `up` / `upText` / `upTint` | `#3d9a55` / `#52b06c` / `#3d9a5526` | `#3d9a55` / `#257a40` / `#2e804917` | Buy side tags, flow bars, arrival highlight, `Live` tone |
| `down` / `downText` / `downTint` | `#d9603a` / `#ec7650` / `#d9603a26` | `#d9603a` / `#b4441d` / `#c4552d17` | Sell side tags, flow bars, arrival highlight, error/offline tone |
| `gold` / `goldTint` | `#d4a24c` / `#d4a24c1f` | `#c48a2a` / `#c48a2a1f` | Stale/saved-data notices, gap markers, reconnect warnings |

### 3. Typography, Spacing & Shape Tokens

Seven font faces are bundled via `@expo-google-fonts` and loaded in [fonts.ts](packages/ui/fonts.ts) (`Geist` 400/500/600, `GeistMono` 400/500, `SourceSerif4` 400/400i):

| Role (`t.type.*`) | Font Family | Size / Line | Weight / Style | Usage |
|---|---|---|---|---|
| `heading` / `headingItalic` | `SourceSerif4` | 28 / 34 | 400 / italic | Screen titles, desktop hero (`46–60px`), brand italic accent |
| `title` | `Geist` | 16 / 21 | 600 | Wallet labels, list headings |
| `body` | `Geist` | 15 / 21 | 400 | Primary prose |
| `meta` / `small` | `Geist` | 13 / 18 & 12 / 16 | 400 | Secondary metadata, notes, freshness |
| `figure` / `figureMeta` | `GeistMono` | 15 / 20 & 12 / 16 | 500 / 400 | Prices, sizes, USD notionals, relative ages, hex addresses |
| `section` | `GeistMono` | 11 / 14 | 400 uppercase (`0.9` tracking) | Section headers, table column labels (`10.5px`) |

- **Spacing scale (`space`):** `xs: 4`, `sm: 8`, `md: 12`, `lg: 16`, `xl: 24`.
- **Corner radii (`radius`):** `sm: 6`, `md: 10`, `lg: 12`, `xl: 20`, `pill: 999`.

### 4. Responsive Layout & UX Principles

| Viewport Width | Platform | Layout Behavior |
|---|---|---|
| `< 1024 px` | Mobile (`iOS`, `Android`, narrow Web & phone PWA) | Native/Stack navigation (`AppStack`), single-column `SignInScreen`, `WatchlistScreen` rows, card-style `FillRow` (`list` variant) |
| `1024–1199 px` | Desktop Web | `DesktopSignIn` compact hero (`400 px` sign-in rail, flow strips hidden) and `DesktopShell` (`304 px` `Sidebar` + `TopBar` + `Overview` / `WalletFeed` `'table'` variant) |
| `>= 1200 px` | Roomy Desktop Web | `DesktopSignIn` expands hero headline (`60 px`), wider `460 px` sign-in rail, and 24-trade `FlowStrip` bars in `LivePreview` |

- **Core UX rules built into view models & components:**
  - **Chunking:** Addresses render in 4-character groups (`0x f5d8 1a13 … 3ec3 ad53`) with first/last groups emphasized (`addressChunks`); copy and screen readers receive the unbroken hex string.
  - **Recognition over recall:** Top 6 most-traded symbols as one-tap filter chips (`topSymbols`), threshold presets (`$1,000`–`$100,000`), segmented controls for Buy/Sell and Appearance.
  - **Inline validation:** Thresholds validate on blur/save first, then per keystroke after error, with a plain-English positive preview (`"You'll be alerted for any single trade worth $50 or more."`).
  - **Change blindness:** `ChangeFlash` and `EntranceFlash` ([motion.tsx](packages/ui/motion.tsx)) briefly tint rows with `sideTint()` on live arrivals and respect `AccessibilityInfo.isReduceMotionEnabled()`.
  - **Accessibility & error prevention:** `SideTag` pairs `"Buy"`/`"Sell"` words with color; `StatusDot`, `FlowStrip`, and `PressureBar` carry `accessibilityLabel`; destructive actions (`Clear inbox`, `Reset session`) require confirmation via [confirm.ts](packages/ui/confirm.ts).

---

## Offline-First, Sync, Recovery & Alerts

### 1. Boundary Overlap, Backfill & Gap State Machine

```mermaid
sequenceDiagram
    participant App as Session / SyncManager
    participant Cache as FillCache (KV)
    participant WS as HlSocket (WSS)
    participant REST as InfoClient (REST)

    App->>Cache: load() + alerts.load() + NetInfo (parallel, 1.5s cap)
    Cache-->>App: restore cached fills (provisional or withHistory + recoverFrom)
    App->>WS: start() & subscribe(userFills for <= 5 wallets)
    WS-->>App: isSnapshot: true (~30 newest fills)
    Note over App,REST: Only after snapshot arrives (or 4s timeout), fetch userFills
    App->>REST: userFills(address)
    REST-->>App: <= 2000 fills (deduped by tid:oid against stream)
    Note over WS,REST: On socket drop / background / offline: record pendingRecoveryFrom = newestRawTime
    WS-->>App: reconnect -> new isSnapshot: true
    App->>REST: userFillsByTime(startTime = pendingRecoveryFrom)
    alt rawCount < 2000
        REST-->>App: hole closed -> sync = "synced"
    else rawCount == 2000
        App->>REST: userFills(address)
        alt overlaps pageNewest
            REST-->>App: hole closed -> sync = "synced"
        else > ~4,000 missed fills
            App-->>App: record explicit GapRow -> sync = "gap"
        end
    end
```

### 2. Alert Processing & Checkpoint Format

- **Checkpoint schema (`Checkpoint` in [checkpoint.ts](packages/core/domain/checkpoint.ts)):**
  ```ts
  { v: 1, t: number, keys: string[] } // stored at hlwm:v1:p:<profileId>:cp:<address>
  ```
  - `t`: newest fill timestamp (ms) already classified by `AlertRepository`.
  - `keys`: `tid:oid` keys processed at timestamp `t` (bounded to `MAX_KEYS = 1000`, handling multiple fills sharing one block millisecond).
  - **Rule:** A fill counts as already processed if `fill.time < cp.t` or (`fill.time === cp.t && cp.keys.includes(fill.key)`). **Every** fill source (`snapshot`, `history`, `recovery`, `live`) advances the checkpoint, while **only** `source === 'live'` fills received while `isForeground()` is true, the rule is `enabled`, `fill.time >= enabledAt`, and `cmp(fill.notional, threshold.dec) >= 0` emit an alert and toast.
  - Because `AlertRepository.load()` completes in `SyncManager`'s `beforeConnect` hook before the socket starts, re-delivered fills on reconnect or app relaunch never alert twice.

### 3. Rate Limiting & Pagination Discipline

- **IP-scoped REST limiter (`globalLimiter` in [rateLimiter.ts](packages/core/data/remote/rateLimiter.ts)):** Enforces a sliding `900 weight / 60s` client budget below Hyperliquid's `1,200 / min / IP` limit, shared across profile switches, with `10s → 60s` exponential cooldown on HTTP `429`. Weight per request is estimated as `20 + ceil(rawCount / 20)`.
- **Backward pagination (`loadOlder()` in [walletRepository.ts](packages/core/data/repositories/walletRepository.ts)):** Because `userFillsByTime` returns the *earliest* `2,000` fills in `[startTime, endTime]`, a full `2,000`-item response would truncate the end nearest loaded history. `WalletRepository` estimates the time span targeting `1,000` fills from observed fill density, halves/narrows the window if truncated (`OLDER_MAX_ATTEMPTS = 4`), probes back to `0` if empty, and merges only complete non-truncated windows.

### 4. API & Precision Rules

| Topic | Design Decision |
|---|---|
| **Venue Scope** | Original USDC-quoted perp dex only (`!coin.startsWith('@') && !coin.includes('/') && !coin.includes(':')`). Spot (`@107`, `PURR/USDC`) and HIP-3 dexes (`xyz:...`) are excluded and counted in `outOfScope` (`rawCount` still drives the 2,000-page truncation check). |
| **Exact Decimals** | `px × sz` and threshold comparisons use BigInt-scaled `Dec` (`{ m: bigint, s: number }` in [decimal.ts](packages/core/domain/decimal.ts)), preventing float rounding errors (e.g. `0.07 × 100`) from missing exact thresholds like `$10,000`. |
| **Dedup Key** | `tid:oid` — `tid` alone is shared by both sides of a trade (observed when two monitored wallets traded with each other or on self-trades); `oid` disambiguates per order. |
| **Untrusted Input** | `parseFill()` validates strict regexes (`COIN_RE`, `UNSIGNED_DEC_RE`, `HASH_RE`, printable ASCII `TEXT_RE`) and `Number.isSafeInteger`; `FillCache.decodeCachedWallet()` re-runs `parseFill()` on cached rows so corrupted/tampered storage is safely discarded. |

---

## Security, State Isolation & Navigation

```mermaid
flowchart LR
    Link["Incoming Link\n(walletdemo://... or https://.../wallets/0x...)"] --> Clean["links.ts: mapIncomingLink() / sanitizeNextParam()\n(strip query/fragment, validate 0x+40 hex)"]
    Clean --> Gate{"AuthGate\n(signed in?)"}
    Gate -->|"No (carryLink=true)"| SignIn["/sign-in?next=/wallets/0x...\n(pending card + Cancel link)"]
    Gate -->|"No (after sign-out: carryLink=false)"| SignInPlain["/sign-in (next suppressed)"]
    Gate -->|"Yes"| Stack["Protected Stack (key=session.id)"]
    SignIn -->|"Choose profile"| NewSession["SessionProvider.signIn()\n-> new Session(profile)"]
    NewSession --> Stack
    Stack -->|"Sign out / Reset"| Dispose["Session.dispose()\n1. setAuth(signedOut, carryLink:false)\n2. unmount key=session.id\n3. abort.abort(), socket.stop()\n4. flush old profile writes\n5. disposed=true drops late async work"]
```

- **Storage isolation ([storage.ts](packages/core/data/local/storage.ts)):** All per-user state is namespaced under `hlwm:v1:p:<profileId>:` (`rules`, `inbox`, `cp:<address>`, `fills:<address>`), while appearance (`hlwm:v1:appearance`) and last active profile (`hlwm:v1:session`) are device-level.
- **No stale cross-session leaks:** `Session.dispose()` aborts all in-flight `fetch` calls via `AbortController`, stops `HlSocket`, marks `disposed = true` on `Session`, `WalletRepository`, and `AlertRepository`, unmounts the entire protected React tree via `key={session.id}`, and flushes pending debounced writes strictly to the ending profile's keys.
- **Safe rendering & links:** No `dangerouslySetInnerHTML`, `WebView`, or external URL execution; all API strings render inside `<Text>` nodes.

---

## Testing, Verification & Performance

### Automated Checks (Current Workspace)

- **TypeScript (`npm run typecheck --workspaces`):** `tsc --noEmit` passes cleanly with 0 errors across all 4 workspaces (`@wallet-monitor/core`, `@wallet-monitor/ui`, `@wallet-monitor/web`, `@wallet-monitor/mobile`).
- **ESLint (`eslint --max-warnings=0` across `apps/web/src`, `apps/mobile/src`, `packages/ui`, `packages/core`):** 0 errors, 0 warnings (including React Compiler rules via `eslint-config-expo`).
- **Unit Tests (`npm test -w @wallet-monitor/core`):** **15 suites, 123 tests passing** (`jest-expo`):
  - **Domain:** `decimal.test.ts`, `fills.test.ts`, `checkpoint.test.ts`, `threshold.test.ts`, `links.test.ts`, `config.test.ts`
  - **Remote:** `rateLimiter.test.ts`, `wsClient.test.ts`
  - **Local & Sync:** `fillCache.test.ts`, `syncManager.test.ts`
  - **Repositories & Session:** `walletRepository.test.ts`, `walletRepository.offline.test.ts`, `alertRepository.test.ts`, `session.offline.test.ts`
  - **Presenters:** `presenters.test.ts` (including `signed-out live preview` coverage for `presentPreviewRow`, `mergePreviewFills`, and `previewStatus`)
- **Production Web Build (`npm run build -w @wallet-monitor/web`):** `expo export -p web && workbox generateSW workbox-config.js` builds `apps/web/dist` (`1.5 MB` uncompressed JS bundle, `36` precached assets totaling `3.52 MB`).

### Platform E2E & Benchmarks

The end-to-end suites below were run against the live Hyperliquid API (headless Chrome 159 on macOS for web, and Android 16 / API 36 arm64 emulator release build for mobile) prior to adding the signed-out desktop front-page preview (`DesktopSignIn` + `useLivePreviewViewModel`), and `DesktopSignIn` / `useLivePreviewViewModel` have since passed static checks, unit tests, and production bundle compilation:

- **Web (production build & dev server, Chrome 159):**
  - Desktop & PWA (19 checks), Theme (18 checks), Flows (42 checks), Resilience (16 checks), Offline-first (11 checks) — all passing, including service-worker offline reload on `/wallets/<address>`, `scrollTop 1500 → 1500` while live fills arrive, `2,067 → 2,535` older paging, and zero listener/heap leak across 15 open/close cycles (`374 → 354` store listeners, `15.5 MB` post-GC heap).
  - *Measured web timings (captured on the 334 KB gzipped / 1.26 MB minified pre-landing-preview build on M4 Pro macOS over home Wi-Fi):*
    - **FCP (cold cache, sign-in):** median `96 ms` (`92–144 ms`) · **FCP (warm cache reload):** median `44 ms`
    - **Wallet open → first row (from WS snapshot):** `11–40 ms` (`16 ms` cached revisit) · **Direct URL load → first row:** `601–883 ms`
    - **Full history (2,000 fills):** API wait `666–878 ms` · validate `2–5 ms` · merge+render `2–4 ms`
    - **Filter keystroke on 2,000 rows with live fills:** `6–25 ms` painted (`4–16 ms` React commit)
- **Android (API 36 arm64 emulator, release build):**
  - 33/34 flow checks (1 timing-dependent transient `Connecting` screen dump), 7/7 network/profile checks, 8/8 offline-first checks (`500 → 570` backfilled fills on reconnect).
  - *Frame times (`adb shell dumpsys gfxinfo` on ~2,500 fills with ~3 live fills/sec):*
    - **Fling scrolling (1,799 frames):** `1` janky (`0.06%`), p50/p95/p99 `17 / 19 / 20 ms`, `0` slow UI-thread frames
    - **Slow drag (2,021 frames):** `12` janky (`0.59%`), p50/p95/p99 `19 / 23 / 32 ms`, `2` slow UI-thread frames
    - **Filter latency:** `16–51 ms` (`6–32 ms` React commit)
- **iOS (iPhone 17 Pro simulator, iOS 26.3):**
  - Builds and installs via `npm run ios` (`expo prebuild` + CocoaPods), renders live watchlist in light/dark mode with SF Symbols, and registers `walletdemo://` deep links (`xcrun simctl openurl`). Interactive iOS tapping flows were not automated (no simulator UI-automation driver available) and rely on shared logic with Android/Web plus reviewed iOS-specific config (`KeyboardAvoidingView`, decimal pad Save button, `inactive` AppState ignored, `headerTransparent: false`).
- **Not tested on physical devices or live upstream faults:** Physical iOS/Android hardware, real HTTP 429s, >4,000-fill gaps, and throttled/flaky networks (HTTP 429 and large gaps are covered via unit tests with fake API/socket implementations).

---

## Monorepo Layout & Running Locally

```text
apps/
  mobile/src/app/        Thin Expo Router screens + native-intent.tsx
  web/src/app/           Web Expo Router entrypoints (responsive switch on sign-in & (app)/_layout)
  web/src/desktop/       DesktopSignIn, DesktopShell, Sidebar, TopBar, Overview, pageInfo, a11y
  web/src/pwa/           Workbox service worker registration (production builds only)
  web/public/            index.html (no-flash theme reset), manifest.json, PWA icons
packages/
  core/config/           wallets.json (the single editable watchlist configuration)
  core/domain/           config, decimal, fills, threshold, checkpoint, links (+ __tests__)
  core/data/             remote/, local/, repositories/, sync/, session.ts, profiles.ts
  core/shared/           store.ts, backoff.ts, format.ts, log.ts, perf.ts
  core/state/            SessionProvider.tsx, hooks.ts
  core/viewmodels/       presenters.ts, connectionStatus.ts, screen & live-preview ViewModels
  ui/                    theme.ts, ThemeProvider.tsx, fonts.ts, responsive.ts, motion.tsx,
                         confirm.ts, components.tsx, SignInParts.tsx, WalletFeed.tsx,
                         AlertToastHost.tsx, UnknownWallet.tsx, UnsupportedLink.tsx,
                         feed/, navigation/, screens/
```

### Setup & Commands

Prerequisites: **Node 20+** (verified on Node 25). For native builds: Xcode (iOS Simulator) or Android SDK + JDK 17.

```bash
npm install            # installs and links all workspaces at repo root
npm run check          # runs typecheck, lint, and 123 unit tests via Turborepo
```

Individual workspace commands:

```bash
npm run dev:web        # web dev server on http://localhost:8081
npm run build:web      # expo export -p web + Workbox dist/sw.js
npm run serve:web      # serve apps/web/dist on http://localhost:4173
npm run ios            # apps/mobile native iOS simulator build
npm run android        # apps/mobile native Android emulator build
```

### Changing Monitored Wallets

Edit **`packages/core/config/wallets.json`** (up to 5 valid `0x` + 40-hex addresses; case-insensitive; invalid/duplicate/excess entries surface non-fatal warnings). Restart the dev server after editing so Metro re-bundles the JSON.

### Vercel Deployment

Configured in [vercel.json](apps/web/vercel.json) (`Root Directory = apps/web`, `framework: null`, installs workspace root via `cd ../.. && npm ci`, builds `@wallet-monitor/web`, SPA rewrites `/((?!_vercel).*) -> /`, `no-cache` for `sw.js` & `manifest.json`, immutable caching for `/_expo/static/*`, security headers). Vercel Web Analytics is enabled via `@vercel/analytics/react` in [\_layout.tsx](apps/web/src/app/_layout.tsx) with `/_vercel/*` excluded from both the SPA rewrite and Workbox's `navigateFallbackDenylist`. Deploy from the **repo root** so `packages/` is included:

```bash
vercel link --yes --project <name>
vercel project update <name> --root-directory apps/web
vercel deploy --prod
```

---

## Architecture Traceability (Follow-up Guide)

Quick file/symbol entry points for tracing any flow during technical review:

1. **WebSocket fill → UI row & alert toast:** `HlSocket.handleMessage` ([wsClient.ts](packages/core/data/remote/wsClient.ts)) → `Session` `onFills` → `parseFillBatch` ([fills.ts](packages/core/domain/fills.ts)) → `WalletRepository.onLive` → `mergeFills` + `AlertRepository.process` ([alertRepository.ts](packages/core/data/repositories/alertRepository.ts)) → `Store.set` (100 ms coalesced) → `useStoreSelector` → `WalletFeed` / `AlertToastHost`.
2. **Reconnect recovery & gap detection:** `HlSocket.handleDrop` → `WalletRepository.onDisconnected` (saves `pendingRecoveryFrom`) → `onSnapshot` → `WalletRepository.recover(from)` (`userFillsByTime` + optional `userFills` overlap check → `addGap` if >4,000 missed).
3. **Offline launch → backfill:** `Session.start()` → `SyncManager.start()` (`beforeConnect` loads alert checkpoints + `FillCache.load` + `NetInfo` in parallel, 1.5 s cap) → `WalletRepository.restore()` (`provisional` if snapshot-only, or `pendingRecoveryFrom` if full history) → socket reconnect triggers `recover()` & `resumeDeferredWork()`.
4. **Sign-out / profile isolation:** `AccountScreen` → `SessionProvider.signOut()` ([SessionProvider.tsx](packages/core/state/SessionProvider.tsx)) → clears auth (`carryLink: false`), unmounts `key={session.id}` tree, calls `Session.dispose()` (aborts fetch, stops socket, flushes dirty cache/rules/checkpoints to old profile keys, blocks late callbacks via `disposed`).
5. **Deep link while signed out:** `+native-intent.tsx` (`mapIncomingLink`) or web URL `/wallets/<addr>` → `AuthGate` ([AppLayout.tsx](packages/ui/navigation/AppLayout.tsx)) redirects to `/sign-in?next=/wallets/<addr>` → `useSignInViewModel` (`sanitizeNextParam`) → `SignIn` renders `Redirect href={vm.redirectTo} withAnchor` after profile selection.

---

## Known Gaps & Tradeoffs

- **Clock skew on `enabledAt`:** Rule activation timestamps use the local device clock (`Date.now()`) while fills carry server timestamps; a device clock several minutes fast can delay alerts briefly after enabling a rule.
- **Bounded recovery (>4,000 missed fills):** `recover()` does not page indefinitely past 4,000 missed fills to protect the 1,200/min IP rate limit; instead it shows an explicit `GapRow` and `"Live · gap in history"`.
- **Single-file UI primitives (`packages/ui/components.tsx`):** About 20 shared primitives live in one ~540-line module rather than separate per-component files; kept consolidated to prioritize data-layer correctness, offline sync, and desktop/mobile parity.
- **Alert checkpoint pruning cap:** `MAX_KEYS = 1000` per timestamp covers up to 1,000 fills sharing a single millisecond; assumes chronological block-time fill delivery.
- **PWA scope & confirmation dialogs:** Workbox precaches the app shell (`dist/sw.js`) for offline opens/reloads; background web push is intentionally out of scope. Web destructive confirmations use native `window.confirm` rather than a custom modal.
- **iOS interactive run & Android forced-theme nav bar:** iOS interactive flows and Android 3-button nav bar color override (`expo-navigation-bar`) remain unverified/unbundled as noted above.
