/**
 * The tradeable universe beyond crypto. Hyperliquid's builder-deployed perp venues (HIP-3) list
 * US stocks, indices, ETFs, commodities and FX as `dex:TICKER` (`xyz:NVDA`). They trade around
 * the clock on the same matching engine as BTC; the cash markets they track do not, so outside
 * US hours prices follow the book and the oracle more loosely.
 *
 * This module only names and classifies tickers. Prices, leverage and listings come live from
 * the venue (metaAndAssetCtxs with `dex`), so a newly listed ticker shows up without a release,
 * just under its raw symbol until it is catalogued here.
 */
export type AssetClass = 'crypto' | 'stock' | 'index' | 'commodity' | 'fx';

/** The equities venue Wake reads. Every ticker on it is prefixed `xyz:`. */
export const STOCK_DEX = 'xyz';

export const ASSET_CLASS_LABEL: Readonly<Record<AssetClass, string>> = {
  crypto: 'Crypto',
  stock: 'Stocks',
  index: 'Indices & ETFs',
  commodity: 'Commodities',
  fx: 'FX',
};

export const ASSET_CLASSES: readonly AssetClass[] = ['crypto', 'stock', 'index', 'commodity', 'fx'];

type Entry = readonly [name: string, cls?: AssetClass];

/** Display names for the venue's tickers. Unlisted tickers fall back to the symbol as a stock. */
const CATALOG: Readonly<Record<string, Entry>> = {
  // Indices & ETFs
  SP500: ['S&P 500', 'index'],
  XYZ100: ['XYZ 100 (US tech)', 'index'],
  JP225: ['Nikkei 225', 'index'],
  KR200: ['KOSPI 200', 'index'],
  NIFTY: ['Nifty 50', 'index'],
  EWY: ['iShares MSCI South Korea', 'index'],
  EWZ: ['iShares MSCI Brazil', 'index'],
  EWT: ['iShares MSCI Taiwan', 'index'],
  EWJ: ['iShares MSCI Japan', 'index'],
  SOXL: ['Semiconductor Bull 3×', 'index'],
  SOXS: ['Semiconductor Bear 3×', 'index'],
  TQQQ: ['Nasdaq-100 Bull 3×', 'index'],
  SMH: ['VanEck Semiconductor', 'index'],
  XLE: ['Energy Select Sector', 'index'],
  TLT: ['20+ Year Treasury Bond', 'index'],
  KRE: ['Regional Banking', 'index'],
  XBI: ['Biotech', 'index'],
  URNM: ['Uranium Miners', 'index'],
  MAGS: ['Magnificent Seven', 'index'],
  KORU: ['South Korea Bull 3×', 'index'],
  // Commodities
  GOLD: ['Gold', 'commodity'],
  SILVER: ['Silver', 'commodity'],
  PLATINUM: ['Platinum', 'commodity'],
  PALLADIUM: ['Palladium', 'commodity'],
  COPPER: ['Copper', 'commodity'],
  CL: ['WTI crude oil', 'commodity'],
  BRENTOIL: ['Brent crude oil', 'commodity'],
  NATGAS: ['Natural gas', 'commodity'],
  HO: ['Heating oil', 'commodity'],
  // FX
  EUR: ['Euro / US dollar', 'fx'],
  GBP: ['British pound / US dollar', 'fx'],
  JPY: ['US dollar / Japanese yen', 'fx'],
  // Stocks
  NVDA: ['NVIDIA'],
  AAPL: ['Apple'],
  MSFT: ['Microsoft'],
  GOOGL: ['Alphabet'],
  AMZN: ['Amazon'],
  META: ['Meta Platforms'],
  TSLA: ['Tesla'],
  AVGO: ['Broadcom'],
  AMD: ['AMD'],
  INTC: ['Intel'],
  MU: ['Micron'],
  TSM: ['TSMC'],
  ASML: ['ASML'],
  ARM: ['Arm Holdings'],
  QCOM: ['Qualcomm'],
  AMAT: ['Applied Materials'],
  LRCX: ['Lam Research'],
  MRVL: ['Marvell'],
  SMCI: ['Supermicro'],
  DELL: ['Dell'],
  IBM: ['IBM'],
  ORCL: ['Oracle'],
  NOW: ['ServiceNow'],
  SNOW: ['Snowflake'],
  NET: ['Cloudflare'],
  CRWD: ['CrowdStrike'],
  PANW: ['Palo Alto Networks'],
  PLTR: ['Palantir'],
  APP: ['AppLovin'],
  NFLX: ['Netflix'],
  RDDT: ['Reddit'],
  RBLX: ['Roblox'],
  TTWO: ['Take-Two'],
  ZM: ['Zoom'],
  EBAY: ['eBay'],
  COST: ['Costco'],
  LLY: ['Eli Lilly'],
  MRNA: ['Moderna'],
  HIMS: ['Hims & Hers'],
  TWST: ['Twist Bioscience'],
  COIN: ['Coinbase'],
  HOOD: ['Robinhood'],
  MSTR: ['Strategy'],
  CRCL: ['Circle'],
  BMNR: ['BitMine'],
  IREN: ['IREN'],
  WULF: ['TeraWulf'],
  CRWV: ['CoreWeave'],
  NBIS: ['Nebius'],
  RKLB: ['Rocket Lab'],
  RIVN: ['Rivian'],
  GEV: ['GE Vernova'],
  BE: ['Bloom Energy'],
  CVX: ['Chevron'],
  BX: ['Blackstone'],
  ICE: ['Intercontinental Exchange'],
  ACN: ['Accenture'],
  GLW: ['Corning'],
  COHR: ['Coherent'],
  LITE: ['Lumentum'],
  AAOI: ['Applied Optoelectronics'],
  WDC: ['Western Digital'],
  STX: ['Seagate'],
  SNDK: ['Sandisk'],
  GME: ['GameStop'],
  DKNG: ['DraftKings'],
  BB: ['BlackBerry'],
  NOK: ['Nokia'],
  BABA: ['Alibaba'],
  UMC: ['United Microelectronics'],
  USAR: ['USA Rare Earth'],
  SMSN: ['Samsung Electronics'],
  HYUNDAI: ['Hyundai Motor'],
  SOFTBANK: ['SoftBank Group'],
  KIOXIA: ['Kioxia'],
  RELIANCE: ['Reliance Industries'],
};

/** Display names for the crypto perps people ask about most; others show their ticker. */
const CRYPTO_NAMES: Readonly<Record<string, string>> = {
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
  SOL: 'Solana',
  HYPE: 'Hyperliquid',
  XRP: 'XRP',
  DOGE: 'Dogecoin',
  BNB: 'BNB',
  SUI: 'Sui',
  AVAX: 'Avalanche',
  LINK: 'Chainlink',
  ADA: 'Cardano',
  TON: 'Toncoin',
  ENA: 'Ethena',
  PUMP: 'Pump',
  kPEPE: 'Pepe (×1000)',
};

/** Benchmarks proper; everything else in the index class is an exchange-traded fund. */
const BENCHMARKS = new Set(['SP500', 'XYZ100', 'JP225', 'KR200', 'NIFTY']);

export type AssetKind = 'Crypto' | 'Stock' | 'Index' | 'ETF' | 'Commodity' | 'FX';

export interface AssetInfo {
  /** Venue-qualified coin as the API names it (`BTC`, `xyz:NVDA`). */
  readonly coin: string;
  /** '' for the main crypto venue. */
  readonly dex: string;
  /** What people call it: `NVDA`. */
  readonly symbol: string;
  readonly name: string;
  readonly cls: AssetClass;
  /** Singular label for a badge: "Stock", "ETF", "Index". */
  readonly kind: AssetKind;
}

const KIND: Readonly<Record<AssetClass, AssetKind>> = { crypto: 'Crypto', stock: 'Stock', index: 'Index', commodity: 'Commodity', fx: 'FX' };

export function splitCoin(coin: string): { dex: string; symbol: string } {
  const i = coin.indexOf(':');
  return i < 0 ? { dex: '', symbol: coin } : { dex: coin.slice(0, i), symbol: coin.slice(i + 1) };
}

/** `xyz:NVDA` → `NVDA`; crypto tickers pass through. */
export function displaySymbol(coin: string): string {
  return splitCoin(coin).symbol;
}

export function assetInfo(coin: string): AssetInfo {
  const { dex, symbol } = splitCoin(coin);
  if (!dex) return { coin, dex, symbol, name: CRYPTO_NAMES[symbol] ?? symbol, cls: 'crypto', kind: 'Crypto' };
  const entry = CATALOG[symbol];
  const cls = entry?.[1] ?? 'stock';
  const kind = cls === 'index' && !BENCHMARKS.has(symbol) ? 'ETF' : KIND[cls];
  return { coin, dex, symbol, name: entry?.[0] ?? symbol, cls, kind };
}

/** True for anything that tracks a traditional market (and so has market hours). */
export function hasMarketHours(coin: string): boolean {
  const cls = assetInfo(coin).cls;
  return cls === 'stock' || cls === 'index';
}

// ------------------------------------------------------------------ US market session

export type SessionPhase = 'pre' | 'regular' | 'after' | 'closed';

export interface UsSession {
  readonly phase: SessionPhase;
  readonly label: string;
  /** What the phase means for a trader, in a sentence. */
  readonly hint: string;
}

const WEEKDAY: Readonly<Record<string, number>> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
let nyFormat: Intl.DateTimeFormat | null = null;

/** New York wall-clock weekday and minute of day, DST-correct via the IANA zone. */
export function newYorkClock(now: number): { weekday: number; minute: number } {
  try {
    nyFormat ??= new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const parts = Object.fromEntries(nyFormat.formatToParts(now).map((p) => [p.type, p.value]));
    return { weekday: WEEKDAY[parts.weekday] ?? 0, minute: (Number(parts.hour) % 24) * 60 + Number(parts.minute) };
  } catch {
    // No time-zone data (very old engines): assume Eastern Standard Time.
    const d = new Date(now - 5 * 3_600_000);
    return { weekday: d.getUTCDay(), minute: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }
}

/**
 * Where the US cash session is right now (exchange holidays aside). The perp keeps trading in
 * every phase; this is about how closely its price is anchored.
 */
export function usSession(now: number): UsSession {
  const { weekday, minute } = newYorkClock(now);
  const weekend = weekday === 0 || weekday === 6;
  if (!weekend && minute >= 570 && minute < 960) return { phase: 'regular', label: 'US market open', hint: 'Deepest liquidity and tightest spreads.' };
  if (!weekend && minute >= 240 && minute < 570) return { phase: 'pre', label: 'Pre-market', hint: 'The perp trades; the cash market is thin. Expect wider spreads.' };
  if (!weekend && minute >= 960 && minute < 1200) return { phase: 'after', label: 'After hours', hint: 'The perp trades; the cash market is thin. Expect wider spreads.' };
  return { phase: 'closed', label: 'US market closed', hint: 'The perp still trades 24/7, priced by its own book until the open.' };
}
