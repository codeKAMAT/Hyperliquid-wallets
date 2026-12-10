# Hyperliquid Wallet Monitor

Live monitor for up to five Hyperliquid wallets on **web, iOS and Android**. It is a TypeScript monorepo with two apps that share one core and one UI kit:

- **`apps/mobile`**: the Expo / React Native app for iOS and Android.
- **`apps/web`**: the web app. It is a full desktop layout in a wide window, the exact mobile screens on a phone, and an installable PWA that opens offline. It deploys to Vercel as a static site.

**Live web app:** https://hyperliquid-wallets-black.vercel.app (desktop layout at 1024 px and wider, the mobile screens on a phone, installable as a PWA).

Both read Hyperliquid's public API directly: REST `info` for history and the `userFills` WebSocket for live fills. There is no backend, wallet connection or signing.

- **Watchlist:** label, short address, most recent trade (side, symbol, value, age), connection status shown separately from the last-trade time, and the wallet's alert threshold if one is set.
  - Each row also draws a strip of the wallet's last 24 trades: bar colour is buy or sell, bar height is trade value. It shows at a glance whether a wallet is buying or selling and how busy it is.
- **Trade feed:** full address and newest-first USDC perp fills (symbol, side, price, size, notional, time). You can filter by symbol and side.
  - New fills appear live.
  - Scroll position and filters are kept while you read older rows, and a "↑ N new trades" pill takes you back to the top.
  - Older history pages in on demand.
- **Alerts:** set from a wallet's feed ("Set alert"): a USD threshold (with quick presets) plus an on/off switch.
  - A matching live trade raises an in-app banner ("Trader 1 sold $228.53 of SOL", with a View button).
  - The inbox shows an unread badge on the watchlist.
  - Everything is persisted per demo profile and per wallet, including the dedup checkpoints.
- **Recovery:** after a socket drop, network change or background period, the app backfills from REST. If a hole can't be closed, it shows it explicitly.
- **Offline-first:** each wallet's newest 500 trades are saved on the device.
  - The app opens to them instantly, labelled "Saved trades from 14:02".
  - When the network is down, it keeps showing them under an offline banner.
  - When the network returns, a sync manager reconnects and backfills from the saved point.
- **Deep links:** `walletdemo://wallets/<address>` (native) and `/wallets/<address>` (web), with sign-in gating, a retained destination, and validation.
- **Profiles:** two local demo profiles, with full state teardown on sign-out, profile switch or session reset.

---

## Monorepo layout

npm workspaces, with Turborepo running tasks (typecheck, lint, test, build) across them with caching.

```
apps/
  mobile/        Expo app (iOS + Android). Thin Expo Router routes; native config in app.json (CNG: no ios/ or android/ checked in).
  web/           Expo web app (react-native-web). Same routes, plus the desktop shell, PWA (manifest, Workbox
                 service worker, icons) and vercel.json.
    src/desktop/   DesktopShell (sidebar, top bar), Overview
    src/pwa/       service worker registration
    public/        index.html template, manifest.json, icons
packages/
  core/          @wallet-monitor/core: platform-agnostic. domain, data (remote, local, sync, repositories),
                 session state, view models, config/wallets.json, and the 119 unit tests.
  ui/            @wallet-monitor/ui: theme (light/dark), components, screens and navigators, written with
                 React Native primitives so the same code renders on iOS, Android and the web.
turbo.json, tsconfig.base.json, eslint.config.js   shared tooling
```

**Dependency rules.** Apps depend on `ui` and `core`; `ui` depends on `core`; `core` depends on no UI code. Route files in the apps are one-line re-exports of screens from `ui`, except where the platforms differ. The web app's protected layout picks the desktop shell or the mobile stack by window width, and only the mobile app has `+native-intent` for OS links.

**Why one UI kit instead of a separate Next.js site.** On a phone the web app has to look exactly like the mobile app, so it renders the very same screens through react-native-web, and only adds a desktop shell on top. A separate DOM UI would have meant two implementations of every screen to keep in step. The static export suits Vercel: there is no server code, and all data comes straight from Hyperliquid in the browser.

Packages are consumed as TypeScript source (no build step). Expo's Metro config detects the monorepo automatically (SDK 52+), and npm hoists a single copy of React and React Native to the root.

---

## Design

The visual language follows Mochatrade's public design system (colours, type and component styles read from mochatrade.com). The logo and wordmark are deliberately not used:
- **Light and dark.** The app follows the device setting. Account → Appearance can force Light or Dark, and that choice is saved on the device. Both themes have the same keys (`packages/ui/theme.ts`), and every screen styles itself from `useTheme()`, so neither theme is an afterthought.
- **Palette:** dark uses Mochatrade's warm near-black surfaces (`#0b0908`, `#171310`, `#1b1512`) with off-white text (`#f1f0ef`). Light uses a warm off-white (`#f7f5f1`) with white panels and near-black ink (`#1d1916`). I derived it from their cream and ink tokens, since their product UI is dark-only. Mocha (`#c4552d`) is the one brand colour. Buys are green and sells orange, with darker text shades in light mode so they keep AA contrast. Gold marks "needs attention" (saved data, gaps).
- **Type:** Geist for interface text, Geist Mono for every number (prices, sizes, times, addresses) and for small uppercase labels, and Source Serif 4 for screen titles and headlines, with an italic accent on sign-in. The fonts are bundled through `@expo-google-fonts` and loaded with `expo-font`, seven faces in all.
- **Colour is data.** In lists only buys and sells are saturated. Mocha is kept for primary actions, unread counts and alerts, so a wallet with an alert is easy to spot.
- **Lists, not cards.** Wallets, trades and alerts are full-width rows with hairline dividers. Inputs, the side filter and diagnostics sit on raised panels with thin borders, as in Mochatrade's product screens.
- **One status, shown once.** A single "Live" line sits at the top of the watchlist. Each wallet has a small dot on its monogram, and text only appears on a row when that wallet has its own problem. Connection-wide problems get one banner.
- **Say it in words.** Every trade row starts with a "Buy" or "Sell" tag, so the side never depends on colour alone. Each watchlist row shows its recent buying vs selling as one split bar labelled "62% buys" (last 24 trades), next to the latest trade.
- **The full address is labelled.** The brief asks for the selected wallet's full address. It sits in a "Wallet address" panel with a Copy button, which confirms with "Copied", instead of a bare line of hex. It is shown in groups of four characters (see UX principles below); Copy and screen readers get the unbroken address.
- **Standard controls.** Bell (with unread count) and account icons in the header, a search icon in the symbol filter, and segmented controls for the side filter and appearance. Icons come from `expo-symbols`: SF Symbols on iOS, Material Symbols on Android and web.
- **Desktop web is a real desktop layout.** At 1024 px and wider the web app shows a persistent watchlist sidebar (with the selected wallet highlighted), a top bar with the page title, live status, alerts and account, and the page in the main pane. Home is an overview table of every wallet plus recent alerts, and a wallet's trades are a table with Side, Symbol, Direction, Size, Price, Notional and Time columns. Narrower windows, including phones and the installed PWA, get the mobile app's screens unchanged.
- **Accessibility:** every icon button, status dot and bar has a spoken label, so colour is never the only cue. Text colours meet WCAG AA contrast in both themes; the faintest grey is used only for decoration.

---

## UX principles

Each principle below maps to something you can see in the app.

| Principle | Where it shows up |
|---|---|
| **Chunking** | The full address is shown in groups of four (`0x f5d8 1a13 … 3ec3 ad53`). The first and last groups, the ones people actually compare, are in full-strength ink. Amounts use thousands separators. Account is split into short sections: profile, Appearance, Diagnostics and a collapsed Performance timings. |
| **Inline validation** | The alert amount is checked when you leave the field or press Save, not while you are still typing the first time. After the first error it re-checks on every keystroke, so the message clears as soon as the input is fixed. A valid amount shows a plain-language preview under the field ("You'll be alerted for any single trade worth $50 or more."), so success is visible as well as failure. |
| **Progressive disclosure** | A watchlist row shows only the latest trade and the buy/sell split; the full history is one tap away. Alert setup sits behind "Set alert". Performance timings are collapsed under Account until you choose "Show". Connection problems get one banner, and a wallet row only shows a note when that wallet has its own problem. |
| **Recognition over recall** | A wallet's six most-traded symbols appear under the filter as one-tap chips, so there's no ticker to remember or type. Tapping the active chip clears it. The chips are picked when the wallet's history loads and then held still, so live trades never reorder them under your finger. Alert amounts have presets ($1,000 to $100,000), side and appearance use segmented controls, profiles are picked from a list, and a wallet's rule shows as a chip on its row. |
| **Change blindness** | A newly arrived trade row fades in with a buy/sell tint. On the watchlist, the desktop overview and the sidebar, a wallet's row tints when its latest trade changes. While you read older trades the list never moves; a "↑ N new trades" pill appears instead. Alerts arrive as a toast and an unread badge. Highlights respect the OS reduce-motion setting: they switch off without animating. |
| **Error prevention** | "Clear inbox" and "Reset session" ask first: a native alert with a destructive button on iOS and Android, the browser's dialog on the web. The alert amount uses a decimal keypad and presets, and an invalid amount can't be saved. |
| **Feedback** | Copy confirms with "Copied". There is one live, reconnecting or offline status, and saved data says "Up to date as of HH:MM". |
| **Fitts's and Jakob's laws** | Touch targets are at least 40 px, with extra hit area on small controls. Icons and placement follow each platform: bell and account in the header, back at the top left, standard SF and Material symbols. |

The view models produce all of this; the screens only render it. The address chunks, top symbols and threshold preview are pure presenters with unit tests (`packages/core/viewmodels/presenters.ts`). The highlights live in `packages/ui/motion.tsx` and the confirmation in `packages/ui/confirm.ts`.

---

## Running locally

Prerequisites: Node 20+ (tested on Node 25). For iOS: Xcode 26 (built with 26.6) with an iOS Simulator and CocoaPods. For Android: Android SDK with an emulator image and JDK 17.

```bash
npm install            # once, at the repo root: installs and links every workspace
```

### Changing the wallets

Edit **`packages/core/config/wallets.json`**. It is the only place wallets are defined, and both apps read it. Rules:
- Up to 5 entries; extras are ignored with an on-screen warning.
- Addresses must be `0x` + 40 hex characters and are case-insensitive.
- Invalid or duplicate entries are skipped with a warning; the app never crashes on bad config.

Restart the dev server after editing (Metro bundles the JSON).

### Web

```bash
npm run dev:web        # dev server on http://localhost:8081 (desktop layout at >= 1024 px wide, mobile below)
```

Wallet links work as normal URLs, including direct load and refresh: `http://localhost:8081/wallets/0xf5d81a135f756ca16544e53c20fc20643ec3ad53`.

Production build (the one used for the timings below, and what Vercel serves):

```bash
npm run build:web      # turbo -> expo export -p web, then Workbox generates dist/sw.js
npm run serve:web      # static server with SPA fallback on http://localhost:4173
```

The service worker is registered only in production builds, so the dev server's bundles are never cached. To install the PWA, open the production site in Chrome or Edge (install icon in the address bar), or on iOS use Share → Add to Home Screen.

### Deploying the web app to Vercel

`apps/web/vercel.json` holds the build settings, so the project needs only one setting in Vercel:

1. Import the Git repository in Vercel and set **Root Directory** to `apps/web`. Leave the framework preset as "Other"; `vercel.json` sets `"framework": null`.
2. Vercel runs `npm ci` at the repo root (installing every workspace from the one lockfile), then `npx turbo run build --filter=@wallet-monitor/web`, which builds only the web app. The output is `apps/web/dist`. Keep "Include files outside the Root Directory" on (the default).
3. `vercel.json` also adds the single-page-app rewrite (every path serves `index.html`, so `/wallets/<address>` works on reload), `no-cache` for `sw.js` and the manifest, immutable caching for the hashed bundles in `/_expo/static/`, and basic security headers.

From the CLI, run from the **repo root**, not `apps/web`: the build installs the whole workspace, so the upload must include `packages/`.

```bash
vercel link --yes --project <name>
vercel project update <name> --root-directory apps/web
vercel deploy            # preview; add --prod for production
```

The root `.vercelignore` keeps `node_modules`, build output and the generated `apps/mobile/android` and `ios` trees out of the upload (the CLI does not apply `.gitignore`). No environment variables are needed.

### iOS (Simulator)

```bash
npm run ios            # in apps/mobile: expo run:ios (prebuild, pod install, build, install, start Metro)
```

This is a development build, not Expo Go: the custom `walletdemo://` scheme needs a real native build. No Apple account is needed for the simulator.

Test deep links (app closed, backgrounded, or open on another screen):

```bash
xcrun simctl openurl booted "walletdemo://wallets/0xf5d81a135f756ca16544e53c20fc20643ec3ad53"
xcrun simctl openurl booted "walletdemo://wallets/0x0000000000000000000000000000000000000001"   # not in watchlist
xcrun simctl openurl booted "walletdemo://wallets/garbage"                                     # invalid
```

### Android (emulator or device)

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 17)   # or Homebrew: /opt/homebrew/opt/openjdk@17
export ANDROID_HOME=$HOME/Library/Android/sdk
npm run android        # in apps/mobile: expo run:android (debug-signed APK, installs on the running emulator)
```

Test deep links:

```bash
adb shell am start -W -a android.intent.action.VIEW -d "walletdemo://wallets/0xf5d81a135f756ca16544e53c20fc20643ec3ad53" com.example.hlwalletmonitor
```

The APK is in `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`; you can install it with `adb install`. For performance measurements, use a release build, which bundles the JS and is signed with the debug key: `cd apps/mobile && npx expo run:android --variant release`.

### Tests, typecheck and lint

```bash
npm test               # turbo: 119 unit tests in packages/core (jest-expo)
npm run typecheck      # turbo: tsc --noEmit in all four workspaces
npm run lint           # turbo: ESLint (shared config) in all four workspaces
npm run check          # all three
```

---

## What I tested

Everything below was run against the live Hyperliquid API with the five configured wallets. The flows were driven by throwaway scripts: puppeteer for web, and adb input/uiautomator/screenshots/logcat for Android. The scripts aren't in this repo.

### All platforms
- `npm test`: 119 unit tests, all passing. They cover:
  - **Domain:** decimal math and display formatting, fill parsing, merge and dedup, checkpoints, link and threshold validation, config parsing.
  - **Remote:** the rate limiter, and the WebSocket client lifecycle against a fake socket.
  - **Local:** the offline cache. Round trip, corrupt or tampered rows, version mismatch, write-behind, and storage failure.
  - **Repositories:**
    - `WalletRepository` sync, recovery and gap logic against a fake API.
    - Restoring saved trades, then backfilling from the saved point or recording a gap.
    - What gets saved, and work deferred while offline.
    - `AlertRepository` rules, dedup and persistence.
  - **SyncManager:** start order, slow or failing storage, offline at launch, offline and online, background and foreground, stop.
  - **Session (integration):** one session saves, and a new one shows the saved trades before the socket opens, then backfills. Saved trades are per profile.
  - **Presenters:** every view-model display rule (status, banners, freshness, empty and footer states, rule and alert text, the trade strip, monograms, compact amounts, address chunks, most-traded symbols, the threshold preview).
- `npm run typecheck` and `npm run lint` are clean in all four workspaces (run through Turborepo).
- **After the move to the monorepo** every suite below was re-run against the new `apps/web` and `apps/mobile`, and the results match the single-app runs.
- **Vercel build, simulated:** on a clean copy of the repo, `npm ci` at the root then `npx turbo run build --filter=@wallet-monitor/web` (the commands in `apps/web/vercel.json`) produces `apps/web/dist` with `index.html`, the bundle, `manifest.json`, icons and `sw.js`.
- **Vercel, deployed:** https://hyperliquid-wallets-black.vercel.app was built by Vercel from this repo with the settings above. The desktop and PWA suite (19 checks) passes against the live URL, including service-worker control and an offline reload of a wallet deep link. Deep links, `sw.js` (no-cache, `Service-Worker-Allowed: /`), the manifest and the security headers are served as configured.

### Web: tested
Headless Chrome 159 on macOS, against both the dev server and the production build. All checks pass. After the move to the monorepo, the suites below were re-run at phone width against the `apps/web` dev server, so the phone view is the mobile app's. After the UX-principles changes they were run again: flows 42, resilience 16, offline-first 11, theme 18 and desktop/PWA 19, all passing.

**Desktop and PWA (19 checks, production build):**
- At 1440 px, sign-in leads to the desktop shell. The overview table and the sidebar list all five wallets, and the overview shows the Watchlist and Recent alerts cards.
- Choosing a wallet in the sidebar keeps the shell, highlights that wallet (`aria-current="page"`), updates the URL to `/wallets/<address>`, and shows the full address panel (chunked on screen, unbroken in its accessible name) and the trade table with its column headers. Alerts and Account open in the main pane.
- Resizing to 412 px removes the sidebar and shows the mobile watchlist with its header icons. Resizing back restores the shell.
- PWA: the manifest is linked and valid (standalone, 512 px and maskable icons, all loading). The service worker activates and controls the page after a reload. With the network off, a deep link to a wallet still loads the app from the service worker cache and shows the offline status.
- No uncaught errors.

**Theme (18 checks, re-run in the monorepo):** a separate check ran each scheme with `prefers-color-scheme` emulated. It confirmed that the app follows the system scheme, that Account → Appearance overrides it and survives a reload, that "System" restores it, and that Copy puts the full address on the clipboard.

**Flows (42 checks; re-run after the UX-principles changes, all pass):**
- A wallet link opened while signed out goes to sign-in with the destination retained. "Cancel link" discards it. Signing in continues to the wallet, and Back goes to the watchlist.
- Refreshing a wallet URL works. Unknown, invalid and unsupported paths each show their error screen with a way back.
- The address is shown in four-character groups, and its accessible name is the unbroken address. The most-traded symbol chips appear. Tapping one applies that filter and marks it active, and tapping it again clears it.
- New-trades pill: while reading older rows, the scroll position holds exactly as live fills arrive (scrollTop 1500 → 1500). The pill returns to the top.
- Symbol + side filters apply, the filtered count is shown, and filters survive navigating away and back.
- "Load older trades" adds history (2,067 → 2,535 fills).
- Threshold validation rejects 0 and non-numeric input. A valid amount shows the positive preview before saving. A saved rule shows on the feed.
- A live fill above the threshold raises the in-app banner and the unread count on the watchlist. Opening an alert goes to the wallet.
- The inbox and rules persist across a reload.
- Sign-out lands on sign-in without a pending link. The second profile has its own empty rules and inbox.
- Performance timings are collapsed on Account until "Show" is pressed.
- Session reset asks for confirmation first, then returns to sign-in with a notice, and protected routes then require a profile.
- An external `next=` parameter is ignored.

**Resilience (16 checks):**
- **Socket drop:** a forced WebSocket close shows "Reconnecting". The reconnect backfills with one `userFillsByTime` request, only for the wallet whose history was loaded, and no gap appears.
- **Offline:** emulated offline shows the offline banner and makes no reconnect attempts.
  - The loaded trades stay on screen, with an "Up to date as of" time.
  - When the network returns, the socket reconnects and resyncs.
- **Hidden tab:** the app pauses after the 15 s grace period and the socket closes. Becoming visible again triggers a backfill, with the screen and filters preserved.
- **Resource growth:** 15 open/close cycles of a wallet screen create no new sockets and no new REST calls. Store listeners go 374 → 354, and the heap after GC stays at 15.5 MB.

**Offline-first (11 checks):** the test cuts the network at the app level, then reloads. The page's assets still load, as they would for an installed app; see Known gaps for web.
- **Saving:** while online, all 5 wallets' trades are saved to device storage.
- **Network down:**
  - The watchlist shows each wallet's saved latest trade 150 ms after navigation.
  - The offline banner appears, every wallet row says "Saved trades from HH:MM", and every wallet is marked Offline.
  - The app makes no Hyperliquid connection attempts and no REST requests.
  - Trader 1's feed shows its 500 newest saved trades, with no error.
- **Network back:** Trader 1 backfills with one `userFillsByTime` request from its saved point, not a full reload. The feed then goes Live, with no saved-data notice and no gap.

### Android: tested
Emulator running Android 16 (API 36, arm64). The flows below were first run on the debug build, then re-run on the release build after the final changes, including the MVVM and offline work.
- The flows were run again on a fresh release build (after `expo prebuild`) once light/dark mode and the new layout were in: 33 of 34 checks, all 7 network/profile checks and all 8 offline-first checks pass.
- After the move to the monorepo, the release build was regenerated and built from `apps/mobile` (`expo prebuild`, then `expo run:android --variant release`), and the same suites give the same result: 33 of 34, 7 of 7 and 8 of 8.
- After the UX-principles changes (confirm dialogs, chunked address, symbol chips, change highlights, collapsed timings), the release build was rebuilt and the suites re-run: again 33 of 34, 7 of 7 and 8 of 8. Both session-reset flows now go through the native confirm dialog. The one later tweak, re-picking the symbol chips once full history loads, was verified on web only.
- **Light and dark:** the app follows `cmd uimode night yes/no`. Account → Appearance switches the theme in place without resetting navigation. Copy puts the full address on the clipboard, and both the button's "Copied" state and Android's own clipboard preview appear.
- The one miss is timing-dependent: the intermediate status after resume. In release the reconnect can finish before a screen dump catches it. It has passed on some runs and failed on others.
- Performance was measured on the release build only.
- **Deep links:**
  - A cold-start link while signed out opens sign-in with the destination kept, and doesn't select a profile. Signing in opens the linked wallet, and hardware Back goes to the watchlist.
  - A link opened while the app is on another screen opens the target, and Back returns to the previous screen.
  - A link opened while the app is backgrounded also works.
  - Invalid, unknown-wallet and unsupported links each show their screen, and "Back to watchlist" returns to the root watchlist (no back arrow left behind).
- **Feed:**
  - While scrolled down, rows hold their position as live fills arrive, and the pill returns to the latest.
  - The keyboard opens for the filter, and hardware Back closes the keyboard first.
  - The BTC filter applies.
- **Lifecycle:** backgrounding logs "socket paused, checkpoints flushed". Returning to the foreground reconnects and backfills ("recovered with one page"), on the same screen with the same filter.
- **Alerts:**
  - An invalid threshold shows an error, and the rule saves.
  - The in-app banner appears for a live fill above the threshold.
  - After force-stop and relaunch, the rule is restored and the inbox is capped at 100. Opening an alert navigates to the wallet and unread drops by one.
- **Network:** turning the network off shows the offline banner, and turning it back on recovers.
- **Offline-first (release build, 8 checks):**
  - Load Trader 1's history, then turn off Wi-Fi and mobile data, force-stop the app and relaunch it.
  - The watchlist shows every wallet's saved latest trade, with the offline banner, "Saved trades from HH:MM" on each row, and every wallet marked Offline.
  - Trader 1's feed shows its 500 saved trades, with no error.
  - Turning the network back on goes Live with no gap. The saved list is kept and extended by the backfill (500 → 570 trades), not reloaded from scratch.
- **Profiles:** sign-out works, profile B is isolated, session reset works, and cancelling a pending link works.

### iOS: partially tested
- **Build:** `npm run ios` builds and installs on the iPhone 17 Pro simulator (iOS 26.3), and the app launches to the sign-in screen. It was rebuilt after `expo-symbols` and `expo-clipboard` were added. The watchlist renders in light and dark, switching live with `simctl ui booted appearance`, and the header icons render as SF Symbols. After the move to the monorepo it was regenerated and built from `apps/mobile` (`expo prebuild`, CocoaPods, `expo run:ios`); Metro bundles the shared packages and the live watchlist renders.
- **Scheme:** `walletdemo://` is registered. `simctl openurl` brings up iOS's "Open in 'HL Wallet Monitor'?" confirmation.
- **Not exercised on iOS:** the Copy button, the Appearance setting, sign-in, the feed, filters, the keyboard, swipe-back, alerts, background/resume, and deep links past that confirmation. I had no UI-automation tool for the simulator, so I couldn't tap through them.
  - The logic is shared with Android and web.
  - The iOS-specific choices were reviewed but not run on iOS: `KeyboardAvoidingView` with `padding`, a decimal pad with a Save button (no return key), ignoring `inactive` for pausing, safe-area insets, and `headerTransparent: false` for iOS 26.

### Not tested anywhere
- **Physical phones:** all mobile testing was on a simulator or emulator.
- **Rate limits and large gaps:** a real HTTP 429 from Hyperliquid, and a gap too large to close (more than about 4,000 missed fills), were only exercised in unit tests with a fake API.
- **Slow networks:** only full offline and forced socket drops were tested, not throttled or flaky connections.
- **Android process-death restore** (see Known gaps).

---

## Architecture and data flow

**MVVM, with an offline-first data layer.** Dependencies point one way: views → view models → repositories → data sources. `domain/` depends on nothing.

```
View          apps/*/src/app (Expo Router routes), packages/ui (screens, components, theme), apps/web/src/desktop
  │           renders view-model output; owns only list mechanics (scroll pinning, paint timing)
  ▼
ViewModel     packages/core/viewmodels: one hook per screen (watchlist, wallet row, feed, alert rule,
  │           inbox, toast, account, sign-in, connection banner). Returns display-ready state
  │           and actions. Display rules are pure presenters, unit-tested without React.
  ▼
Repository    packages/core/data/repositories: the single source of truth the UI reads
  │             WalletRepository × N   merges snapshot / live / history / older pages,
  │                                    recovery and gaps, restores from and writes to the cache
  │             AlertRepository        rules, inbox, dedup checkpoints (per profile)
  ▼
Sync          packages/core/data/sync: SyncManager (offline-first start, connectivity, background and
  │           foreground) on top of a lifecycle adapter (AppState + NetInfo)
  ▼
Data sources  remote  core/data/remote   InfoClient (REST /info: timeouts, abort, rate limiter)
              │                         HlSocket (one WebSocket: subscriptions, heartbeat, backoff)
              local   core/data/local    FillCache (saved trades), KV (AsyncStorage; localStorage on web)

Domain        packages/core/domain: pure entities and rules (exact decimals, fill parsing/merge/dedup,
              thresholds, checkpoints, links, wallet config)
Shared        packages/core/shared: observable store, formatting, backoff, logging, perf marks
```

- **`Session` (`packages/core/data/session.ts`)** is the composition root. There is one per signed-in profile. It wires the layers together and tears all of it down on sign-out, profile switch or session reset.
- **`packages/core/state/`** provides the active session to the view models through React context, plus `useSyncExternalStore` hooks that subscribe with selectors.
- **No screen talks to the network or storage.** Screens read only repository state, through their view model. The network and device storage both write into the repositories.

**State and rendering.** State lives in small observable stores that view models read through selectors, so a watchlist row re-renders only when its own wallet's summary changes. `WalletRepository` coalesces live updates to at most one notification every 100 ms per wallet, because busy wallets send several messages per second. One-off results someone is waiting for, like history or an older page, publish immediately.

### Code organisation

- **Dependencies point one way:** apps → `packages/ui` → `packages/core`, and inside core: view models → repositories → data sources, with `domain/` depending on nothing. Core has no components or styles. Routes in `apps/*/src/app` are one-line re-exports.
- **Display rules are pure functions.** Every formatting and display decision (status, banners, freshness, rule text, address chunks, top symbols, threshold preview, and more) is a pure presenter with unit tests. Views don't compute; they render view-model output.
- **One job per file or hook.** For example, the trade feed's list mechanics are three small modules: `feed/useScrollPinning.ts` (hold position, count new trades), `feed/useFreshKeys.ts` (which rows just arrived) and `feed/feedRows.ts` (gap rows). The desktop layout is `DesktopShell`, `Sidebar`, `TopBar` and `pageInfo`.
- **One source for each rule.** Theme tokens drive every colour, and `sideTint()` is the only place that picks the buy/sell tint for tags and highlights. Thresholds are parsed and validated in one domain function shared by the input and the repository.
- **Types do the checking:** strict TypeScript, no `any`, readonly view-model interfaces, and exact decimals for money. ESLint (including the React Compiler rules) is clean in every workspace.
- **Comments say why, not what.** For example, they explain why the chips are held still, or why a highlight skips the first value.
- **Known tradeoff:** `packages/ui/components.tsx` still holds about 20 small shared components in one 540-line file. Splitting it is mechanical; I put the time into the feed and desktop shell instead.

### Offline-first and sync

The pattern is the one people know from broker apps:
- The last known data is on screen immediately, with its time.
- Offline is a clear, explicit state.
- Data refreshes by itself on reconnect.
- Saved data is never presented as live.

**Start.** `SyncManager` loads alert checkpoints, restores each wallet's saved trades from `FillCache` and asks the OS for connectivity, all in parallel. Then it connects; if the OS already reports offline, it doesn't try. Storage reads are capped at 1.5 s, so slow storage never holds up the live connection. A read that finishes after live data arrived is ignored.

**Saved data is labelled until reconciled.**
- A restored list carries `cachedAt`. Watchlist rows and the feed show "Saved trades from 14:02. Updating…", and the status says Connecting or Offline.
- A wallet saved with history is treated exactly like a reconnect. The first snapshot triggers a `userFillsByTime` backfill from the saved "complete up to" time. If that can't close the hole (more than about 4,000 missed fills), a gap row is shown.
- A wallet saved with only the snapshot window is a placeholder. The fresh snapshot replaces it.

**Offline.**
- NetInfo reports offline, so the socket closes and makes no reconnect attempts. The banner reads "You're offline since 14:05. Showing trades saved on this device…".
- History and older-page requests made while offline are deferred, with no error shown. "Load older trades" is disabled.

**Back online.**
- The socket reconnects, and each wallet backfills from where its data broke off.
- Deferred REST requests run, and loads that failed while the network was down are retried.

**Background.** The socket is paused, and the cache and alert state are flushed, since the OS may kill the app. Returning to the foreground reconnects and backfills.

**What's saved.**
- The newest 500 in-scope fills per wallet, as compact rows. Each wallet also saves its floor, its resume point and known gaps.
- Saved data is versioned (`v:1`) and namespaced per profile.
- Writes are write-behind: at most one per wallet every 3 s, plus a flush on background, offline and sign-out. A disconnect also re-saves quiet wallets, so the saved time is when the data was last in sync.
- On load, every row is re-validated with the same parser as API data. Corrupted or tampered storage can't inject bad data, and a wrong version or corrupt payload is ignored.

### API interpretation

These choices were checked against the live API while building.

| Topic | Decision |
|---|---|
| Scope | The original perp dex only. Spot fills (`@107`, `PURR/USDC`) and HIP-3 builder-dex perps (`xyz:NATGAS`) are counted and hidden, and the UI says how many were hidden. All original-dex perps are USDC-quoted. |
| Side | `B` → **Buy**, `A` → **Sell**. This is the execution side. `dir` ("Open Long", "Close Short", "Long > Short", …) is shown as secondary text because side alone doesn't mean opening a position. |
| Notional | `px × sz` computed with **exact decimal math** (BigInt-scaled), so a fill of exactly $10,000 meets a $10,000 threshold. With floats, `0.07 × 100 = 7.000000000000001` and similar drift breaks "meets or exceeds". |
| Dedup key | `tid:oid`. `tid` is the API's unique trade id, but both sides of a trade share it: two monitored wallets trading with each other showed the same `tid`. `oid` keeps both sides of a self-trade. |
| `userFills` | At most the 2,000 newest fills, newest first. Used for the initial history window. |
| `userFillsByTime` | At most 2,000 per response, the **earliest** 2,000 in `[startTime, endTime]`, oldest first. Only the 10,000 most recent fills are available at all. |
| WS snapshot | Only about 30 fills, oldest first. The `isSnapshot` key is absent on live messages. A duplicate subscribe returns an `error` frame. |
| 2,000 cap | Detected on the **raw** count (spot and other-venue fills count toward the cap), and raw times are used as pagination cursors. |
| Weights | 20 + 1 per 20 items returned (a 2,000-fill page costs about 120 of the 1,200/min/IP budget). |

### Merging snapshot, history and live (no loss, no duplicates)

A wallet's `fills` list is newest-first, deduplicated by key, and **complete from a floor time up to the live head**. The invariant holds because:

1. **Subscribe first, then fetch.** The shared socket subscribes every wallet. History (`userFills`) is requested only after that wallet's snapshot arrives, so the request time is later than the subscription time. The REST window and the stream therefore overlap: there is no hole at the boundary, and overlapping fills are dropped by key. If the socket isn't live within 4 s, history loads anyway and is marked as needing a backfill once the subscription comes up.
2. **Continuity breaks are remembered.** A socket drop, pause, or history fetched while not live sets `pendingRecoveryFrom`, the newest time known to be complete. The next snapshot triggers recovery from there.
3. **Wallets nobody has opened** hold only the snapshot plus live fills (they're on the watchlist only). On reconnect they simply restart from the fresh snapshot instead of spending rate-limit budget on backfills.
4. **Late responses can't cross wallets.** Each wallet's data is keyed and owned by its own store: a slow response for wallet A merges into A, never into the screen showing B. Everything is aborted when the session ends.

### Recovery and gaps

`recover(from)`:
1. Request `userFillsByTime(startTime = from)`. If it returns fewer than 2,000 raw fills, the hole is closed and the wallet is synced.
2. If it returns a full page, also fetch the newest 2,000 (`userFills`). If that page reaches back to the end of step 1's page, the hole is closed.
3. Otherwise, more than about 4,000 fills were missed. The app records a **Gap** instead of paging through thousands of fills against the rate limit. The gap appears as a warning row at the exact position in the list, and the status reads "Live · gap in history".
4. On an upstream error, a gap row explains the failure. Retries use backoff (4 s doubling up to 120 s, 6 attempts) and there is a manual "Retry now". The gap disappears when recovery succeeds.

### Older history

"Load older trades" pages backwards with `userFillsByTime`. Because the endpoint returns the *earliest* 2,000 fills in a window, a full page means the window was truncated and would leave a hole next to the data already loaded. So:
- the app picks a window expected to hold about 1,000 fills, estimated from the observed fill density;
- it narrows the window if a page comes back full;
- it merges only complete windows.

An empty window triggers one probe back to time 0. "Start of available history" is shown when nothing older exists, which for busy wallets is the 10,000-fill API limit. Paging is an explicit button rather than infinite scroll, so a short filtered list can't trigger a chain of requests.

### Rate limits and retries

- A module-global sliding-window limiter keeps REST usage under a 900/min budget (the hard limit is 1,200). It is global because the limit is per IP and must survive profile switches.
- After an HTTP 429 the limiter imposes a 10 s → 60 s cooldown.
- REST calls time out after 15 s and are abortable.
- WebSocket reconnects use exponential backoff with jitter (1 s → 30 s). The attempt counter resets only after a connection has stayed healthy for 20 s, so a socket that opens and immediately dies still backs off.
- There are no reconnect attempts while the OS reports no network; reconnection happens immediately when it returns.
- A ping every 30 s keeps quiet wallets' connections alive (the server drops connections idle for 60 s). If nothing arrives for 50 s, the socket is treated as half-open and replaced.

### Connection health vs. last trade

The status (the dot on each wallet's monogram, and the line at the top of its feed) comes only from socket and subscription state plus data completeness:
- Live
- Subscribing
- Reconnecting
- Offline
- Paused
- Live · backfilling
- Live · gap in history
- Live · backfill failed

"Last trade 3h ago" is shown next to it and is independent. A quiet wallet on a healthy socket stays **Live**, and heartbeats prove the link.

---

## Alerts and checkpoints

- **Rule** (per profile + wallet): `{ threshold, enabled, enabledAt, updatedAt }`.
  - The threshold must be a finite number greater than 0 and at most $1T. Input like `10,000` and `$2,500.50` is accepted, and 0, negatives, `abc`, `1e5` and `Infinity` are rejected inline.
  - `enabledAt` is set on an off → on transition only, so editing the amount doesn't re-arm the rule.
- **An alert fires only when all of these hold:**
  - the fill arrived as a *live* WebSocket update (not a snapshot, history, recovery or older page)
  - the app is in the foreground
  - the rule is enabled
  - `fill.time ≥ enabledAt`
  - `px × sz ≥ threshold` (exact decimal comparison)
  - the fill is not already behind the checkpoint
- **Checkpoint** (per profile + wallet): `{ v: 1, t, keys }`.
  - `t` is the newest fill time already classified for alerting; `keys` holds the `tid:oid` keys of fills at exactly `t` (several fills of one block share a millisecond).
  - A fill counts as processed if `time < t`, or if `time == t` and its key is in `keys`.
  - **Every** fill the app learns about advances the checkpoint, from any source. So if the stream re-delivers a fill after a reconnect or relaunch, it is already behind the checkpoint and can't alert twice, and history never alerts.
  - It's O(1) in size (not an ever-growing set of ids). It relies on Hyperliquid delivering a user's fills in block-time order, which held in testing.
- **Persistence:** checkpoint writes are debounced (1 s per key) and flushed on background and sign-out. Rules and the inbox write within 150 ms.
  - The inbox keeps the newest 100 alerts per profile, with read state.
  - Storage keys are namespaced `hlwm:v1:p:<profileId>:…`, plus the wallet address for checkpoints.
  - Corrupt stored JSON falls back to defaults.
- **Opening an alert** (banner or inbox) marks it read and navigates to the wallet. If that wallet is already on screen, the banner just closes.

---

## Mobile lifecycle, links and navigation

- **Background:** native pauses as soon as the app enters `background` (iOS `inactive` is ignored). The socket closes, timers stop and checkpoints are flushed. There is no reliance on background execution. Web pauses after a tab has been hidden for 15 s, to avoid reconnect churn on quick tab switches.
- **Resume:** the current screen and filters stay put. The banner shows "Connecting…", then the status shows "Live · backfilling", then "Live". The socket reconnects and resubscribes, and opened wallets backfill from their newest known fill. Alerts don't fire for time spent away.
- **Relaunch:** the last profile, rules, inbox and checkpoints are restored, and the app fetches fresh history and resumes live monitoring.
- **Connectivity:** NetInfo gives an offline banner, no reconnect attempts while offline, and an immediate reconnect when the network returns.
- **Links:** `+native-intent.tsx` maps an incoming OS URL to an internal path.
  - Only `wallets/<address>` (normalized to lowercase) or `/` pass through.
  - Query strings and fragments are dropped, so a link can't select a profile or carry a redirect.
  - Malformed wallet links go to an in-app "Invalid wallet link" screen, and anything else goes to "This link isn't supported". Both screens live in the signed-in stack, so their "Back to watchlist" button returns to the existing watchlist rather than stacking a new one.
  - Valid addresses that aren't configured show "Wallet not in your watchlist".
- **Back:** `unstable_settings.anchor = 'index'` puts the watchlist underneath a deep-linked wallet, on both cold start and after sign-in, so Back goes to the previous screen or else to the watchlist. Android hardware back and iOS swipe-back use the native stack, and web keeps normal browser history.
- **Keyboard and safe areas:** the filter input sits above the list, and the list uses `keyboardDismissMode="on-drag"`. The alert form uses `KeyboardAvoidingView` with a visible "Save alert" button, since iOS's decimal pad has no return key. Lists and the toast respect safe-area insets (Android is edge-to-edge).

## Security and user state

- **Profiles:** two local demo profiles; sign-in is choosing one, with no credentials. All screens except sign-in sit behind the `(app)` layout guard.
- **Link while signed out:** the guard redirects to `/sign-in?next=/wallets/<address>`.
  - `next` is re-validated: only wallet paths are accepted, so `https://…`, `//host` and other routes are dropped. The link never selects a profile by itself.
  - Any other link opened while signed out is dropped, and sign-in shows a notice saying so.
  - "Cancel link" discards it. After a user-initiated sign-out, the screen you were on is *not* turned into a pending destination.
- **Sign-out, switch and reset:**
  - visible state is cleared synchronously
  - the protected stack is unmounted (keyed by session id)
  - the socket stops, all REST calls abort and the stores are disposed
  - the old profile's pending writes are flushed to *its own* keys
  - every async continuation checks `session.alive` or an abort signal, so a late response can't restore the old screen or raise its alerts
  - "Reset session (simulate expiry)" exercises this path
- **Untrusted API data:**
  - every fill is validated (types, decimal formats, safe integer ids, bounded printable strings)
  - malformed entries are counted and skipped, never crash the app
  - everything renders as React Native `<Text>` (no HTML injection path), and no URLs from API data are opened
- **Secrets:** none collected or embedded (no keys, no signing).

---

## Performance

**How it's measured:** the app instruments itself with `performance.now()` marks. Results appear under **Account → Performance timings** (tap Show) and as `[perf] …` console lines (logcat `ReactNativeJS` on Android). "Painted" means the first `requestAnimationFrame` after React commits, which is the next frame. It approximates pixels on screen; it isn't a GPU timestamp.

| Mark | Meaning |
|---|---|
| open | The watchlist row is pressed. For a link or direct load, it's when the wallet screen mounts. |
| first row | The first trade row has been laid out. |
| API wait | The REST request is sent until the body is received and parsed. |
| validate | Fills are checked and normalized. |
| merge+render | The store applies the fills until the next frame after the commit. |

### Web (production build)
**Setup:**
- Built with `npm run build:web` and served locally with `npm run serve:web`.
- Headless Chrome 159 on a MacBook Pro (M4 Pro), on home Wi-Fi in India, talking to `api.hyperliquid.xyz`.
- The JS bundle is 334 KB gzipped (1.26 MB minified).

| Measurement | Result |
|---|---|
| First Contentful Paint, fresh load (cold cache, sign-in screen) | median **96 ms** (5 runs: 92–144) |
| First Contentful Paint, reload while signed in (warm cache) | median **44 ms** |
| Open wallet from watchlist → first row | **11–40 ms**. Rows come from the WebSocket snapshot already in memory. |
| Full history behind it (2,000 newest fills, `userFills`) | API wait **666–878 ms** · validate **2–5 ms** · merge+render **2–4 ms** |
| Re-open in the same session | **16 ms**, no network |
| Direct URL load of a wallet page → first row | **601–883 ms**: socket connect + subscribe + snapshot. The history API wait (679–943 ms) runs in parallel, and render after its response takes 3–5 ms. |
| Filter keystroke on a 2,000-row list with live fills arriving → list painted | **6–25 ms** (React commit 4–16 ms) |

Network latency is almost all of the API wait. Client work after the response is a few milliseconds even for 2,000 fills.

### Android (release build): frame times
**Setup:**
- A release build (`npx expo run:android --variant release`) on the Android 16 / API 36 arm64 emulator (60 Hz, host-GPU emulation) on the same Mac.
- Measured with `adb shell dumpsys gfxinfo com.example.hlwalletmonitor` (reset, interact, read) on Trader 1's feed, with about 2,500 fills loaded and about 3 live fills per second arriving throughout.
- "Janky" is gfxinfo's deadline-based count.

| Interaction | Frames | Janky | p50 / p90 / p95 / p99 | Slow UI-thread frames |
|---|---|---|---|---|
| Fling scrolling (50 flings, 30 s) | 1,799 | **1 (0.06%)** | 17 / 18 / 19 / 20 ms | 0 |
| Slow drag scrolling (30 drags) | 2,021 | **12 (0.59%)** | 19 / 21 / 23 / 32 ms | 2 |
| Typing in the symbol filter (BTC, ETH, SOL typed and deleted key by key) | 129 | 72 (56%) | 17 / 19 / 20 / 32 ms | 1 |
| *Control:* typing in the plain alert-threshold field (no list) | 48 | 25 (52%) | 17 / 18 / 18 / 20 ms | 0 |

- **Scrolling** stays at the frame rate while live fills keep arriving: under 1% janky frames and at most 2 slow UI-thread frames.
- **Frame-time floor:** the emulator's GPU time is 15–18 ms per frame (gfxinfo GPU percentiles), so this is the floor here. It's also why gfxinfo's legacy ">16 ms" counter is high: 61% during slow drags.
- **Typing:** the deadline misses are almost all flagged "slow issue draw commands" (RenderThread → emulated GPU while the keyboard is up). The control field with no list shows the same rate, so they come from the emulator rather than the list. What the list adds while typing is small: 1 slow UI-thread frame and a p99 of 32 ms vs 20 ms, when a keystroke swaps in a different set of rows.
- **Filter latency** measured in the app is 16–51 ms (React commit 6–32 ms) on about 2,500 rows.
- **Wallet open on Android:** first row 34 ms from the snapshot. The history API wait is 575 ms, validate 12 ms, and merge+render 15 ms for 2,000 fills.

I didn't have a physical Android device. Frame times on real hardware should be lower than these emulator numbers.

### What keeps it fast
- **List rendering:** `FlatList` with fixed-height rows (`getItemLayout`), memoized rows, and `windowSize` 11. Android also gets `removeClippedSubviews`.
- **Pinned scrolling:** while you read older rows, new fills are counted rather than inserted. The list keeps the same data array, so it does no work.
- **Live bursts:** fills are coalesced into at most one store notification per 100 ms per wallet. One-off results (history, older pages) publish immediately.
- **Subscriptions:** selector-based, so a watchlist row re-renders only for its own wallet.
- **Filter input:** `useDeferredValue`, so a long list never blocks typing.
- **Bounded memory:** retention is capped (see Known gaps), checkpoints are O(1), and the inbox is capped at 100.

---

## Known gaps and tradeoffs

- **Clock skew:** `enabledAt` uses the device clock and fill times are server time. A device clock several minutes fast would suppress alerts for that long after enabling a rule.
- **Gap instead of deep backfill:** if more than about 4,000 fills were missed (for example, a very busy wallet after a long background period), the gap is shown rather than paged through. This is a deliberate rate-limit tradeoff. The data on both sides of the gap is correct.
- **Retention:** retained fills are capped per wallet: about 12,000 while viewed, 2,500 when history was loaded but the wallet isn't viewed, and 200 for watchlist-only wallets. Trimmed rows can be reloaded with "Load older trades".
- **Watchlist "most recent trade":** comes from the about-30-fill WebSocket snapshot. If none of those is an in-scope perp fill (Trader 5 trades mostly HIP-3 perps), the app looks further back once with `userFills`.
- **No Android process-death restore of filters:** filters survive navigation and background/resume within a process. After the OS kills the app, it relaunches at the restored profile's watchlist.
- **Web background behavior:** web pauses after a 15 s hidden grace period. During that window the socket stays connected but no alerts fire, because the tab isn't foreground.
- **iOS verified only up to launch:** see "What I tested". The iOS flows share their code with Android and web, but they haven't been tapped through on iOS.
- **Mobile performance from an emulator only:** the frame-time numbers come from an Android emulator with GPU emulation, not a phone.
- **Perf instrumentation ships in production builds:** a few `performance.now()` marks per wallet open and filter change, shown under Account → Performance timings (collapsed by default). It's cheap, but a real product would sample it or put it behind a flag.
- **PWA scope:** the service worker precaches the app shell only, so the web app opens and reloads offline and then shows the saved trades from its own cache. It does not do background sync or web push notifications; alerts fire only while the app is open, as on native. A new deploy takes over on the next load (`skipWaiting`), so an open tab keeps the old version until it reloads.
- **Offline scope:** only the newest 500 trades per wallet are saved, and older pages need the network.
  - After a restart, a wallet whose history was saved starts from those 500 plus the backfill. Older trades come in with "Load older trades", rather than as a fresh 2,000-fill download.
  - Alerts only fire for live trades, so nothing alerts while offline.
- **Light theme is derived:** Mochatrade's product screens are dark, so the light palette is built from their cream and ink tokens rather than taken from a published light theme. Not localized.
- **Most-traded chips are a snapshot:** the symbol chips are picked from the history loaded when a wallet opens and are not re-ranked while you watch. This is deliberate (moving targets cause mis-taps), but a symbol that becomes busy mid-session won't appear until the wallet is reopened.
- **Confirmation on the web uses the browser dialog:** `window.confirm` is accessible and can't be missed, but it is unstyled. A themed modal would match the app better.
- **Forced theme vs. Android's navigation bar:** when Appearance forces the opposite of the phone's setting, Android's 3-button navigation bar keeps the phone's colours (gesture navigation is unaffected). Fixing it would need `expo-navigation-bar`, which I left out.
