import { Fill, compareNewestFirst, parseFill } from '../../domain/fills';
import { DebouncedWriter, KV, safeJsonParse, storageKeys } from './storage';

/** Newest fills kept per wallet for offline use. Enough to read recent activity, small enough for web storage. */
export const CACHE_MAX_FILLS = 500;
/** Write-behind interval: an active wallet changes several times a second; persist at most this often. */
export const CACHE_WRITE_DELAY_MS = 3000;

/** A gap that is known to exist inside the saved range (see WalletRepository). */
export interface CachedGap {
  readonly from: number;
  readonly to: number | null;
  readonly reason: string;
}

/** What a wallet repository saves for offline use, and gets back on the next start. */
export interface CachedWallet {
  /** Wall-clock time the snapshot was taken. */
  readonly savedAt: number;
  /** Validated in-scope fills, newest first, at most CACHE_MAX_FILLS. */
  readonly fills: readonly Fill[];
  /** All fills with time >= floorTime are in `fills` (except `gaps`). Null = only a snapshot window. */
  readonly floorTime: number | null;
  /** Newest time known complete; the next sync backfills from here. */
  readonly recoverFrom: number | null;
  /** History beyond the WebSocket snapshot had been loaded. */
  readonly hadHistory: boolean;
  /** The saved list reaches the start of the wallet's available history. */
  readonly exhausted: boolean;
  readonly gaps: readonly CachedGap[];
}

/** Local data source for offline fills. Implementations must never throw. */
export interface FillCacheSource {
  load(address: string): Promise<CachedWallet | null>;
  /** Schedule a save; `snapshot` is called when the write actually happens (latest state wins). */
  schedule(address: string, snapshot: () => CachedWallet): void;
  flush(): Promise<void>;
}

const VERSION = 1;

/**
 * Compact row: [coin, px, sz, side, time, dir, hash, tid, oid, crossed, fee, feeToken, closedPnl, liquidation].
 * Rows are re-validated with the same parser as API data on load: storage is treated as untrusted.
 */
type Row = [string, string, string, string, number, string, string, number, number, 0 | 1, string, string, string, 0 | 1];

function toRow(f: Fill): Row {
  return [f.coin, f.px, f.sz, f.side, f.time, f.dir, f.hash, f.tid, f.oid, f.crossed ? 1 : 0, f.fee, f.feeToken, f.closedPnl, f.liquidation ? 1 : 0];
}

function fromRow(r: unknown): Fill | null {
  if (!Array.isArray(r) || r.length !== 14) return null;
  const [coin, px, sz, side, time, dir, hash, tid, oid, crossed, fee, feeToken, closedPnl, liquidation] = r;
  const parsed = parseFill({ coin, px, sz, side, time, dir, hash, tid, oid, crossed: crossed === 1, fee, feeToken, closedPnl, liquidation: liquidation === 1 ? {} : null });
  return parsed.kind === 'fill' ? parsed.fill : null;
}

const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const timeOrNull = (v: unknown): number | null => (isTime(v) ? v : null);

/** Encode for storage (exported for tests). */
export function encodeCachedWallet(w: CachedWallet, maxFills = CACHE_MAX_FILLS): string {
  return JSON.stringify({
    v: VERSION,
    savedAt: w.savedAt,
    floorTime: w.floorTime,
    recoverFrom: w.recoverFrom,
    hadHistory: w.hadHistory,
    exhausted: w.exhausted,
    gaps: w.gaps.map((g) => [g.from, g.to, g.reason]),
    rows: w.fills.slice(0, maxFills).map(toRow),
  });
}

/** Decode and validate; anything unexpected yields null or drops the bad rows (exported for tests). */
export function decodeCachedWallet(text: string | null | undefined, maxFills = CACHE_MAX_FILLS): CachedWallet | null {
  const data = safeJsonParse(text) as Record<string, unknown> | undefined;
  if (!data || typeof data !== 'object' || data.v !== VERSION || !isTime(data.savedAt) || !Array.isArray(data.rows)) return null;
  const seen = new Set<string>();
  const fills: Fill[] = [];
  for (const r of data.rows) {
    const f = fromRow(r);
    if (f && !seen.has(f.key)) {
      seen.add(f.key);
      fills.push(f);
    }
  }
  fills.sort(compareNewestFirst);
  const gaps: CachedGap[] = [];
  if (Array.isArray(data.gaps)) {
    for (const g of data.gaps) {
      if (Array.isArray(g) && isTime(g[0]) && (g[1] === null || isTime(g[1])) && typeof g[2] === 'string' && g[2].length <= 200) {
        gaps.push({ from: g[0], to: g[1], reason: g[2] });
      }
    }
  }
  return {
    savedAt: data.savedAt,
    fills: fills.slice(0, maxFills),
    floorTime: timeOrNull(data.floorTime),
    recoverFrom: timeOrNull(data.recoverFrom),
    hadHistory: data.hadHistory === true,
    exhausted: data.exhausted === true,
    gaps,
  };
}

/**
 * Per-profile offline cache of each wallet's newest fills, on top of the app's key-value store
 * (AsyncStorage on iOS/Android, localStorage on web). One key per wallet, written behind
 * (at most once per CACHE_WRITE_DELAY_MS per wallet) and flushed on background and sign-out.
 */
export class FillCache implements FillCacheSource {
  private readonly writer: DebouncedWriter;

  constructor(
    private readonly kv: KV,
    private readonly profileId: string,
    private readonly maxFills = CACHE_MAX_FILLS,
    writeDelayMs = CACHE_WRITE_DELAY_MS,
  ) {
    this.writer = new DebouncedWriter(kv, writeDelayMs);
  }

  async load(address: string): Promise<CachedWallet | null> {
    try {
      const key = storageKeys.fills(this.profileId, address);
      const values = await this.kv.getMany([key]);
      return decodeCachedWallet(values[key], this.maxFills);
    } catch {
      return null;
    }
  }

  schedule(address: string, snapshot: () => CachedWallet): void {
    this.writer.schedule(storageKeys.fills(this.profileId, address), () => encodeCachedWallet(snapshot(), this.maxFills));
  }

  flush(): Promise<void> {
    return this.writer.flush();
  }
}
