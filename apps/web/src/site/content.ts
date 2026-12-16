import type { IconName } from '@wallet-monitor/ui/components';
import type { Block } from './ui';

/**
 * Marketing, docs and legal copy in one place, so pages stay layout-only and copy can be
 * reviewed (and later moved to a CMS) without touching components.
 */

// ------------------------------------------------------------------ features

export interface Feature {
  readonly icon: IconName;
  readonly title: string;
  readonly body: string;
  readonly tag?: string;
}

export const FEATURE_GROUPS: readonly { readonly id: string; readonly title: string; readonly lede: string; readonly items: readonly Feature[] }[] = [
  {
    id: 'monitor',
    title: 'Monitor',
    lede: 'See every fill from the wallets you follow the moment it executes.',
    items: [
      { icon: 'bolt', title: 'Live tape', body: 'Every fill from every streamed wallet in one list, newest first. Pause it to read and new prints are counted, not shoved in under your cursor.', tag: 'Live' },
      { icon: 'wallet', title: 'Wallet profiles', body: 'Equity and PnL curves, open positions with liquidation prices, trade history, an activity heatmap and private notes for any address.' },
      { icon: 'bookmark', title: 'Watchlists', body: 'Group wallets by thesis: your desk, top 30-day PnL, whales over $10M. Share a list with your team or keep it private.' },
    ],
  },
  {
    id: 'research',
    title: 'Research',
    lede: 'Find who is worth following, and understand what they are doing.',
    items: [
      { icon: 'explore', title: 'Trader discovery', body: 'The top 240 Hyperliquid traders ranked by PnL, ROI or volume across 24h, 7d, 30d and all-time, enriched with live positions.' },
      { icon: 'markets', title: 'Markets', body: 'Every listed perp with mark price, 24h change, volume, open interest and funding, plus candles and who on your desk holds it.', tag: 'Live' },
      { icon: 'compare', title: 'Compare', body: 'Overlay up to four wallets’ returns, line up their risk metrics and see which positions they share.' },
    ],
  },
  {
    id: 'alerts',
    title: 'Alerts',
    lede: 'Get told about the trades that matter, once, wherever you are.',
    items: [
      { icon: 'target', title: 'Notional alerts', body: 'Set an exact USD threshold per wallet. Matching fills alert once, even across reconnects and backfills.', tag: 'Live' },
      { icon: 'send', title: 'Routing', body: 'Choose per event where alerts go: in-app, email, push, Slack, Telegram, Discord or a signed webhook.' },
      { icon: 'inbox', title: 'Inbox', body: 'Every alert that fired, with filters, unread state and one click through to the trade and the wallet behind it.' },
    ],
  },
  {
    id: 'workspace',
    title: 'Workspace',
    lede: 'Built for desks, not just individuals.',
    items: [
      { icon: 'team', title: 'Team and roles', body: 'Invite teammates as admins, members or viewers. Viewers can read everything and change nothing.' },
      { icon: 'history', title: 'Audit log', body: 'Who changed which rule, invited whom, rotated which key, and when. Searchable and exportable.' },
      { icon: 'reports', title: 'Reports and exports', body: 'Scheduled PDF and CSV digests of desk activity, and one-click CSV export of the live tape.' },
    ],
  },
  {
    id: 'developers',
    title: 'Developers',
    lede: 'Wake’s data, in your own tools.',
    items: [
      { icon: 'key', title: 'API keys', body: 'Scoped, revocable keys shown once. Read wallets, markets and alerts from your own dashboards.' },
      { icon: 'link', title: 'Webhooks', body: 'Signed JSON on alert.fired, wallet.position_opened and more, with retries and a delivery log.' },
      { icon: 'command', title: 'Keyboard first', body: '⌘K jumps to any page, wallet, market or trader. Paste an address to open it.' },
    ],
  },
  {
    id: 'everywhere',
    title: 'Everywhere',
    lede: 'One codebase, three platforms, and it keeps working offline.',
    items: [
      { icon: 'desktop', title: 'Web and PWA', body: 'Installable, with a service worker that serves the app shell offline and updates in the background.' },
      { icon: 'phone', title: 'iOS and Android', body: 'Native apps from the same React Native code, with SF Symbols on iOS and Material Symbols on Android.' },
      { icon: 'server', title: 'Offline-first', body: 'Recent trades restore instantly from device storage; anything missed while offline is backfilled on reconnect.' },
    ],
  },
];

// ------------------------------------------------------------------ FAQ

export const FAQS: readonly { readonly q: string; readonly a: string }[] = [
  { q: 'Is the data real?', a: 'Yes. Prices, candles, positions, fills, the leaderboard and live trades all come from Hyperliquid’s public API. Accounts, teams, billing and invites are simulated in this demo and stored only on your device.' },
  { q: 'Can I trade in Wake?', a: 'On paper, yes. Every account gets $10,000 of simulated money to trade crypto, US stocks, indices, commodities and FX, or to copy another trader, against Hyperliquid’s live prices and order books. Orders never reach the exchange.' },
  { q: 'Do I need to connect a wallet?', a: 'No. Wake is read-only. It watches public addresses, never asks for keys or signatures, and can’t move funds.' },
  { q: 'How fast are alerts?', a: 'Live-desk wallets stream over a WebSocket, so an alert fires within about a second of the fill. Leaderboard wallets are polled every 20 seconds.' },
  { q: 'What happens if I go offline?', a: 'You keep what you had. When the connection comes back, Wake backfills missed fills by time and deduplicates them, so nothing is shown or alerted twice.' },
  { q: 'Can my whole desk use one workspace?', a: 'Yes. Invite teammates with roles, share watchlists, route alerts to a shared Slack channel, and review changes in the audit log.' },
  { q: 'Is there an API?', a: 'Team and Enterprise plans include scoped API keys and signed webhooks. In this demo the endpoints are illustrative.' },
];

// ------------------------------------------------------------------ changelog

export interface Release {
  readonly version: string;
  readonly date: string;
  readonly title: string;
  readonly summary: string;
  readonly items: readonly { readonly kind: 'new' | 'improved' | 'fixed'; readonly text: string }[];
}

export const CHANGELOG: readonly Release[] = [
  {
    version: '2.0',
    date: '2026-12-15',
    title: 'Wake: the monitor becomes a workspace',
    summary: 'A new brand, a design system, and the product around the live monitor: discovery, markets, alert rules, teams, billing and developer tools.',
    items: [
      { kind: 'new', text: 'Dashboard with live-desk equity, exposure, latest fills, movers and leaders.' },
      { kind: 'new', text: 'Trader discovery over the top 240 Hyperliquid traders, enriched with live positions.' },
      { kind: 'new', text: 'Markets and market detail with candles, funding and open interest.' },
      { kind: 'new', text: 'Wallet profiles for any address, compare up to four wallets, and watchlists.' },
      { kind: 'new', text: 'Four-step alert builder, rules table, notifications and scheduled reports.' },
      { kind: 'new', text: 'Team roles, invites, billing, invoices, API keys, webhooks and an audit log.' },
      { kind: 'new', text: 'Command palette (⌘K) across pages, wallets, markets and traders.' },
      { kind: 'improved', text: 'Info-API reads share one rate-limit budget and a keyed cache with stale-while-revalidate.' },
    ],
  },
  {
    version: '1.1',
    date: '2026-12-12',
    title: 'Desktop layout',
    summary: 'A front page that shows real trades before sign-in, and a desktop shell with a sidebar and KPI strip.',
    items: [
      { kind: 'new', text: 'Signed-out front page streaming the live desk.' },
      { kind: 'new', text: 'Overview KPIs and alert-rule coverage on desktop.' },
      { kind: 'improved', text: 'Light and dark themes with an explicit toggle.' },
    ],
  },
  {
    version: '1.0',
    date: '2026-12-10',
    title: 'Live wallet monitor',
    summary: 'Five Hyperliquid wallets, streamed live on web, iOS and Android, with offline history and trade-size alerts.',
    items: [
      { kind: 'new', text: 'One WebSocket for every wallet’s fills, newest first, with history on demand.' },
      { kind: 'new', text: 'Per-wallet notional alerts that fire once, even across reconnects.' },
      { kind: 'new', text: 'Offline-first: cached trades on launch, gap backfill on reconnect.' },
      { kind: 'new', text: 'Installable PWA with a service worker.' },
    ],
  },
];

// ------------------------------------------------------------------ blog

export interface Post {
  readonly slug: string;
  readonly title: string;
  readonly excerpt: string;
  readonly date: string;
  readonly minutes: number;
  readonly tag: 'Design' | 'Engineering' | 'Product';
  readonly body: readonly Block[];
}

export const POSTS: readonly Post[] = [
  {
    slug: 'designing-for-change-blindness',
    title: 'Designing a live feed people can actually read',
    excerpt: 'Rows that move while you read them are rows you misread. Why our live tape pauses, counts instead of inserting, and flashes exactly once.',
    date: '2026-12-14',
    minutes: 6,
    tag: 'Design',
    body: [
      { p: 'A busy Hyperliquid wallet can print several fills a second. On a naive feed, every new trade pushes the list down by a row. If you were halfway through reading a $2.4M BTC short, it is now one row lower, and the row you are looking at is a different trade. Nobody notices. That is the problem.' },
      { h2: 'Change blindness is the default' },
      { p: 'People are very bad at noticing changes they were not looking at. In a feed this shows up two ways: users miss new rows that arrive while they are reading, and they misattribute details because the row under their eyes changed.' },
      { h2: 'What we did' },
      { ul: [
        'Pause freezes the list. New prints are counted in a pill (“12 new”) instead of being inserted, and resuming jumps you to the top.',
        'Every new row flashes once in its side’s tint and then settles. Motion marks the change, and only once.',
        'Numbers use tabular figures so columns don’t shift as values change.',
        'Buy and sell are never colour alone: every row has a text tag, so the tape is readable in greyscale.',
      ] },
      { h2: 'Measuring it' },
      { p: 'The signal we watch is the time between opening the tape and the first click into a trade. With pause and counting, people spend less time scrolling back to find the row they meant.' },
      { quote: 'The best live UI is one that holds still when you are looking at it.' },
    ],
  },
  {
    slug: 'one-socket-five-wallets',
    title: 'One socket, five wallets, zero duplicate alerts',
    excerpt: 'How Wake streams Hyperliquid fills over a single WebSocket, backfills gaps after a reconnect, and makes sure an alert never fires twice.',
    date: '2026-12-11',
    minutes: 8,
    tag: 'Engineering',
    body: [
      { p: 'Wake follows its live desk over one WebSocket with a userFills subscription per wallet. The interesting work is not the happy path. It is what happens when the connection drops, the laptop sleeps, or the server replays a snapshot.' },
      { h2: 'Snapshots, then deltas' },
      { p: 'Each subscription begins with a snapshot of recent fills, followed by live deltas. Both go through the same parser and the same merge: fills are keyed by transaction hash and trade id, sorted newest first, and deduplicated.' },
      { code: 'merge(existing, incoming)\n  → key by `${hash}:${tid}`\n  → keep newest-first order\n  → drop anything already seen' },
      { h2: 'Gaps after a reconnect' },
      { p: 'When the socket comes back we know the newest fill we had. We ask the REST API for fills by time from that point and merge them in. If the gap is too large, we mark it and let the user load it on demand rather than spending the whole rate-limit budget.' },
      { h2: 'Alerting exactly once' },
      { p: 'An alert is keyed by the same fill identity, and the set of alerted keys is persisted. A replayed snapshot or a backfilled fill that was already alerted is ignored. Old fills that arrive during backfill never alert at all: only fills newer than the rule’s creation time can fire.' },
      { note: 'Every rule here is covered by unit tests in packages/core, with fixtures recorded from the real API.' },
    ],
  },
  {
    slug: 'rate-limits-as-a-design-constraint',
    title: 'Rate limits are a design constraint',
    excerpt: 'Hyperliquid’s info API weighs each request. Here is how one shared budget, a keyed cache and stale-while-revalidate keep 40 screens inside it.',
    date: '2026-12-13',
    minutes: 5,
    tag: 'Engineering',
    body: [
      { p: 'Every info request costs weight: a clearinghouse state is 2, most reads are 20, candles add one for every 60 bars, and fills are heavier still. The budget is shared by everything a browser does, so a dashboard with ten widgets can starve the page you navigate to next.' },
      { h2: 'One limiter, one cache' },
      { ul: [
        'All reads go through a single token-bucket limiter that knows each request’s weight.',
        'Results are cached by key. Two widgets asking for the same thing share one request in flight.',
        'Cached data renders at once and refreshes in the background (stale-while-revalidate).',
        'Polling pauses when the tab is hidden.',
      ] },
      { h2: 'Designing around it' },
      { p: 'Some choices are product choices. The leaderboard source is a 40 MB file with no CORS, so Wake ships a build-time snapshot of the top 240 traders and enriches only what is on screen with live account state.' },
    ],
  },
  {
    slug: 'one-design-system-three-platforms',
    title: 'One design system for web, iOS and Android',
    excerpt: 'Tokens, type roles and about 25 components that render natively on phones and as real HTML on the web, from one React Native codebase.',
    date: '2026-12-15',
    minutes: 7,
    tag: 'Design',
    body: [
      { p: 'Wake’s components are written once in React Native and run on iOS, Android and the web through react-native-web. That only works if the system is strict about a few things.' },
      { h2: 'Tokens before components' },
      { p: 'Colour, spacing, radius and type are tokens with the same names in light and dark. Components never use raw hex. Moving Wake onto the v1 palette, mocha on warm surfaces, was a token change plus a new set of avatar hues.' },
      { h2: 'Type roles, not font sizes' },
      { p: 'There are 17 roles, from display to figure-meta. Headlines use Source Serif 4, interface text uses Geist, and numbers use Geist Mono with tabular figures, so a column of prices lines up and doesn’t jitter as it updates.' },
      { h2: 'Platform-true details' },
      { ul: [
        'Icons map to SF Symbols on iOS, Material Symbols on Android and the web.',
        'Dialogs become bottom sheets on small screens.',
        'Buttons are 44pt or taller on touch devices (Fitts’s law).',
        'Links render as real anchors on the web, so middle-click and “copy link” work.',
      ] },
    ],
  },
];

// ------------------------------------------------------------------ docs

export interface Doc {
  readonly slug: string;
  readonly section: 'Get started' | 'Using Wake' | 'Developers' | 'Reference';
  readonly title: string;
  readonly summary: string;
  readonly body: readonly Block[];
}

export const DOCS: readonly Doc[] = [
  {
    slug: 'quickstart',
    section: 'Get started',
    title: 'Quickstart',
    summary: 'From sign-up to your first alert in about two minutes.',
    body: [
      { ol: [
        'Create an account, or open a demo profile from the sign-in page.',
        'Name your workspace and pick the wallets to follow. The live desk is preselected.',
        'Set a notional threshold for your first alert, for example $250,000.',
        'Choose where alerts go. In-app is always on.',
        'Open the Live tape and watch fills arrive.',
      ] },
      { note: 'Everything in setup can be changed later in Settings.' },
    ],
  },
  {
    slug: 'concepts',
    section: 'Get started',
    title: 'Core concepts',
    summary: 'Live desk, watchlists, rules and the workspace.',
    body: [
      { h3: 'Live desk' },
      { p: 'Wallets streamed over a WebSocket. Every fill arrives within about a second, and alerts work on these wallets.' },
      { h3: 'Tracked wallets' },
      { p: 'Any other address you follow. Wake reads their state over REST every 20 seconds.' },
      { h3: 'Watchlists' },
      { p: 'Named groups of wallets. A wallet can be in several lists.' },
      { h3: 'Rules' },
      { p: 'A trigger (a single fill at or above a notional) on a wallet, delivered to channels.' },
    ],
  },
  {
    slug: 'alerts',
    section: 'Using Wake',
    title: 'Alerts',
    summary: 'Create rules, choose channels, and understand when alerts fire.',
    body: [
      { p: 'Open Alerts → Rules → New rule. The builder takes four steps: trigger, wallets, threshold and delivery. The summary sentence at the bottom always says exactly what will happen.' },
      { h3: 'When does a rule fire?' },
      { ul: ['On a single fill whose notional (size × price) is at or above the threshold.', 'Once per fill, even if the fill is replayed after a reconnect.', 'Only for fills newer than the rule.'] },
      { h3: 'Thresholds' },
      { p: 'Use plain numbers or separators: 250000, 250,000 and 250k are all accepted. Validation runs when you leave the field.' },
    ],
  },
  {
    slug: 'live-tape',
    section: 'Using Wake',
    title: 'Live tape',
    summary: 'Filter, pause and export every fill from your desk.',
    body: [
      { p: 'Filter by wallet, side and minimum size. Press Pause to freeze the list while you read; new fills are counted in the header instead of shifting rows.' },
      { p: 'Export the current tape as CSV from Reports.' },
    ],
  },
  {
    slug: 'discover',
    section: 'Using Wake',
    title: 'Discover and compare traders',
    summary: 'Find traders on the leaderboard and compare them side by side.',
    body: [
      { p: 'Discover ranks the top 240 traders by PnL, ROI, volume or account value for each window. Track sends a trader to a watchlist.' },
      { p: 'Compare overlays up to four wallets’ cumulative returns and shows the positions they share.' },
      { note: 'The leaderboard is a snapshot taken at build time. Account values and positions are live.' },
    ],
  },
  {
    slug: 'keyboard-shortcuts',
    section: 'Using Wake',
    title: 'Keyboard shortcuts',
    summary: 'Get around without the mouse.',
    body: [
      { ul: ['⌘K / Ctrl+K: open the command palette', '↑ ↓: move through results', 'Enter: open', 'Esc: close any dialog or menu'] },
      { p: 'Paste a 0x address into the palette to open that wallet directly.' },
    ],
  },
  {
    slug: 'api',
    section: 'Developers',
    title: 'REST API',
    summary: 'Authenticate with a key and read wallets, markets and alerts.',
    body: [
      { note: 'Illustrative. This demo has no backend, so these endpoints are not live.', tone: 'warn' },
      { p: 'Create a key in Settings → API keys. Send it as a bearer token.' },
      { code: 'curl https://api.wake.example/v1/wallets/0xf5d8…ad53/positions \\\n  -H "Authorization: Bearer $WAKE_API_KEY"' },
      { h3: 'Endpoints' },
      { ul: ['GET /v1/wallets/:address', 'GET /v1/wallets/:address/positions', 'GET /v1/wallets/:address/fills', 'GET /v1/markets', 'GET /v1/alerts', 'POST /v1/rules'] },
    ],
  },
  {
    slug: 'webhooks',
    section: 'Developers',
    title: 'Webhooks',
    summary: 'Receive signed events and verify them.',
    body: [
      { note: 'Illustrative. Deliveries in this demo are simulated.', tone: 'warn' },
      { p: 'Each delivery is a JSON POST with a Wake-Signature header: an HMAC-SHA256 of the raw body with your endpoint secret. Respond with 2xx within 10 seconds. Failures are retried with exponential backoff for 24 hours.' },
      { code: '{\n  "type": "alert.fired",\n  "wallet": "0xf5d8…ad53",\n  "coin": "BTC",\n  "side": "sell",\n  "notional": 2410000,\n  "time": 1765800000000\n}' },
    ],
  },
  {
    slug: 'data-sources',
    section: 'Reference',
    title: 'Data sources and limits',
    summary: 'Where every number comes from, and how fresh it is.',
    body: [
      { ul: [
        'Fills (live desk): Hyperliquid WebSocket userFills, about 1 second.',
        'Account state and positions: info clearinghouseState, refreshed every 20 seconds.',
        'Markets: info metaAndAssetCtxs, refreshed every 15 seconds.',
        'Candles: info candleSnapshot, refreshed every 60 seconds.',
        'Equity and PnL history: info portfolio, cached for 5 minutes.',
        'Leaderboard: build-time snapshot of the top 240 traders by 30-day PnL.',
      ] },
      { p: 'All info reads share one rate-limit budget and are paused while the tab is hidden.' },
    ],
  },
];

// ------------------------------------------------------------------ legal

export const LEGAL: Record<'terms' | 'privacy' | 'cookies' | 'acceptable-use', { readonly title: string; readonly updated: string; readonly body: readonly Block[] }> = {
  terms: {
    title: 'Terms of Service',
    updated: '2026-12-15',
    body: [
      { note: 'Wake is a portfolio demonstration. These terms are a template showing the page design, not a contract.', tone: 'warn' },
      { h2: '1. The service' },
      { p: 'Wake displays public data from the Hyperliquid blockchain. It does not execute trades, hold funds or give investment advice.' },
      { h2: '2. Your account' },
      { p: 'You are responsible for activity in your workspace and for keeping API keys secret.' },
      { h2: '3. Acceptable use' },
      { p: 'Don’t use Wake to break the law, overload the service, or scrape it at a rate that harms other users.' },
      { h2: '4. No advice' },
      { p: 'Nothing in Wake is a recommendation to buy or sell. Past performance of any wallet says nothing certain about the future.' },
      { h2: '5. Changes' },
      { p: 'We will tell you about material changes in the app and by email at least 14 days before they apply.' },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    updated: '2026-12-15',
    body: [
      { note: 'Wake is a portfolio demonstration. In this demo everything you enter stays on your device.', tone: 'warn' },
      { h2: 'What we collect' },
      { ul: ['Account details you give us: name, email, workspace name.', 'Preferences and rules you create.', 'Anonymous page-view analytics, without cookies.'] },
      { h2: 'What we don’t collect' },
      { ul: ['Private keys, seed phrases or signatures.', 'The contents of your notes for any purpose other than showing them to you.'] },
      { h2: 'Where it is stored' },
      { p: 'In this demo: your browser’s storage only. Clearing site data removes it.' },
      { h2: 'Your rights' },
      { p: 'Export your data or delete your workspace at any time from Settings.' },
    ],
  },
  cookies: {
    title: 'Cookie Policy',
    updated: '2026-12-15',
    body: [
      { p: 'Wake doesn’t set advertising or tracking cookies. Analytics are cookieless and aggregate.' },
      { p: 'Local storage keeps your theme, session and workspace on this device.' },
    ],
  },
  'acceptable-use': {
    title: 'Acceptable Use',
    updated: '2026-12-15',
    body: [
      { ul: ['No harassment of the people behind public addresses.', 'No attempts to break or bypass rate limits.', 'No reselling of data without permission.'] },
    ],
  },
};

// ------------------------------------------------------------------ company

export const VALUES: readonly { readonly title: string; readonly body: string }[] = [
  { title: 'Real data or nothing', body: 'If a number is on screen, it came from the chain. Where something is simulated, the product says so.' },
  { title: 'Calm under load', body: 'Markets are loud. The interface shouldn’t be. Motion marks change once, and lists hold still while you read.' },
  { title: 'One decision per screen', body: 'Forms ask for one thing at a time, with defaults that are right most of the time.' },
];

export const ROLES: readonly { readonly title: string; readonly team: string; readonly place: string }[] = [
  { title: 'Senior Product Designer', team: 'Design', place: 'Remote · GMT±4' },
  { title: 'Founding Frontend Engineer (React Native)', team: 'Engineering', place: 'Remote' },
  { title: 'Backend Engineer, Streaming', team: 'Engineering', place: 'Remote' },
  { title: 'Developer Advocate', team: 'Growth', place: 'Remote' },
];

export const STATUS_COMPONENTS: readonly { readonly id: string; readonly name: string; readonly description: string }[] = [
  { id: 'info', name: 'Hyperliquid info API', description: 'Account state, markets, candles' },
  { id: 'ws', name: 'Hyperliquid WebSocket', description: 'Live fills for the desk' },
  { id: 'app', name: 'Wake web app', description: 'This site and the signed-in app' },
  { id: 'alerts', name: 'Alert delivery', description: 'In-app, email, push, Slack' },
];
