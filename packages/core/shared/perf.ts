import { Store } from './store';

export const perfNow = (): number => (globalThis.performance?.now ? globalThis.performance.now() : Date.now());

export interface WalletOpenRecord {
  readonly id: number;
  readonly address: string;
  readonly label: string;
  /** performance.now() at tap (or screen mount for links/back navigation). */
  readonly openedAt: number;
  readonly trigger: 'tap' | 'mount';
  /** First trade row laid out, and whether it came from the WebSocket snapshot (in memory already, or arriving after connect) or REST history. */
  readonly firstRowAt: number | null;
  readonly firstRowSource: 'snapshot' | 'history' | null;
  readonly historyRequestAt: number | null;
  /** Body received + JSON.parse'd (end of API wait). */
  readonly historyReceivedAt: number | null;
  /** Fills validated/normalised. */
  readonly historyResponseAt: number | null;
  readonly historyAppliedAt: number | null;
  readonly historyPaintedAt: number | null;
  readonly historyCount: number | null;
}

export interface HistoryTiming {
  readonly requestStartedAt: number;
  readonly responseReceivedAt: number;
  readonly responseParsedAt: number;
  readonly appliedAt: number;
  readonly count: number;
}

const MAX_RECORDS = 20;
let seq = 0;
const pendingTaps = new Map<string, number>();
const records = new Map<number, WalletOpenRecord>();
export const perfLog = new Store<readonly WalletOpenRecord[]>([]);

/** Watchlist row press: start the clock before navigation work happens. */
export function markWalletTap(address: string): void {
  pendingTaps.set(address, perfNow());
}

/** Starts a wallet-open measurement; the screen keeps only the returned id. */
export function beginWalletOpen(address: string, label: string): number {
  const tap = pendingTaps.get(address);
  pendingTaps.delete(address);
  const rec: WalletOpenRecord = {
    id: ++seq,
    address,
    label,
    openedAt: tap ?? perfNow(),
    trigger: tap !== undefined ? 'tap' : 'mount',
    firstRowAt: null,
    firstRowSource: null,
    historyRequestAt: null,
    historyReceivedAt: null,
    historyResponseAt: null,
    historyAppliedAt: null,
    historyPaintedAt: null,
    historyCount: null,
  };
  records.set(rec.id, rec);
  for (const id of records.keys()) {
    if (records.size <= MAX_RECORDS) break;
    records.delete(id);
  }
  perfLog.set([...records.values()].reverse());
  return rec.id;
}

function update(id: number, patch: Partial<WalletOpenRecord>, log: boolean): void {
  const prev = records.get(id);
  if (!prev) return;
  const rec = { ...prev, ...patch };
  records.set(id, rec);
  perfLog.set([...records.values()].reverse());
  if (log) logRecord(rec);
}

export function perfFirstRow(id: number, source: 'snapshot' | 'history'): void {
  if (records.get(id)?.firstRowAt !== null) return;
  update(id, { firstRowAt: perfNow(), firstRowSource: source }, true);
}

/** Attaches REST history timing to this open; false if it was loaded before the open (an earlier visit) or already attached. */
export function perfHistory(id: number, t: HistoryTiming): boolean {
  const rec = records.get(id);
  if (!rec || rec.historyAppliedAt !== null || t.requestStartedAt < rec.openedAt - 50) return false;
  update(
    id,
    {
      historyRequestAt: t.requestStartedAt,
      historyReceivedAt: t.responseReceivedAt,
      historyResponseAt: t.responseParsedAt,
      historyAppliedAt: t.appliedAt,
      historyCount: t.count,
    },
    false,
  );
  return true;
}

export function perfHistoryPainted(id: number): void {
  update(id, { historyPaintedAt: perfNow() }, true);
}

function logRecord(rec: WalletOpenRecord): void {
  if (rec.firstRowAt === null) return;
  const parts = [`[perf] ${rec.label}: first row ${(rec.firstRowAt - rec.openedAt).toFixed(0)}ms (${rec.firstRowSource})`];
  if (rec.historyReceivedAt !== null && rec.historyRequestAt !== null && rec.historyResponseAt !== null) {
    parts.push(`API wait ${(rec.historyReceivedAt - rec.historyRequestAt).toFixed(0)}ms`);
    parts.push(`validate ${(rec.historyResponseAt - rec.historyReceivedAt).toFixed(0)}ms`);
  }
  if (rec.historyPaintedAt !== null && rec.historyResponseAt !== null) {
    parts.push(`merge+render→painted ${(rec.historyPaintedAt - rec.historyResponseAt).toFixed(0)}ms for ${rec.historyCount} fills`);
  }
  console.log(parts.join(' · '));
}

export interface FilterRecord {
  readonly id: number;
  readonly label: string;
  readonly filter: string;
  /** First un-applied input change → filtered list committed by React. */
  readonly commitMs: number;
  /** First un-applied input change → next frame after the commit. */
  readonly paintedMs: number;
  readonly shown: number;
  readonly total: number;
}
let filterSeq = 0;
export const filterPerfLog = new Store<readonly FilterRecord[]>([]);

export function recordFilterPerf(r: Omit<FilterRecord, 'id'>): void {
  filterPerfLog.set([{ ...r, id: ++filterSeq }, ...filterPerfLog.get()].slice(0, 10));
  console.log(
    `[perf] ${r.label} filter ${r.filter}: input→list painted ${r.paintedMs.toFixed(0)}ms (commit ${r.commitMs.toFixed(0)}ms) · ${r.shown} of ${r.total} rows`,
  );
}

export function webFirstContentfulPaint(): number | null {
  try {
    const entries = globalThis.performance?.getEntriesByName?.('first-contentful-paint') as { startTime: number }[] | undefined;
    return entries && entries.length ? entries[0].startTime : null;
  } catch {
    return null;
  }
}
