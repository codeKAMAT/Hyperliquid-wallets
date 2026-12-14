import snapshot from './leaderboard.snapshot.json';

/**
 * The public Hyperliquid leaderboard, snapshotted at build time (scripts/snapshot-leaderboard.mjs):
 * the source is a 40 MB file without CORS, so browsers cannot read it directly. Positions and
 * account values on Discover and wallet pages are fetched live on top of this.
 */
export type LeaderWindow = 'day' | 'week' | 'month' | 'allTime';
export const LEADER_WINDOWS: readonly LeaderWindow[] = ['day', 'week', 'month', 'allTime'];
export const WINDOW_LABEL: Record<LeaderWindow, string> = { day: '24h', week: '7d', month: '30d', allTime: 'All-time' };

export interface LeaderRow {
  readonly rank: number;
  readonly address: string;
  readonly name: string | null;
  readonly accountValue: number;
  readonly pnl: Readonly<Record<LeaderWindow, number>>;
  readonly roi: Readonly<Record<LeaderWindow, number>>;
  readonly volume: Readonly<Record<LeaderWindow, number>>;
}

type RawRow = { a: string; n: string | null; av: number; p: number[][] };

function toRow(r: RawRow, i: number): LeaderRow {
  const pick = (k: number) =>
    Object.fromEntries(LEADER_WINDOWS.map((w, wi) => [w, Number(r.p[wi]?.[k] ?? 0)])) as Record<LeaderWindow, number>;
  return { rank: i + 1, address: r.a, name: r.n, accountValue: r.av, pnl: pick(0), roi: pick(1), volume: pick(2) };
}

export const LEADERBOARD: { readonly takenAt: number; readonly rows: readonly LeaderRow[] } = {
  takenAt: snapshot.takenAt,
  rows: (snapshot.rows as RawRow[]).map(toRow),
};

export type LeaderSort = 'pnl' | 'roi' | 'volume' | 'accountValue';

export function rankLeaders(rows: readonly LeaderRow[], window: LeaderWindow, sort: LeaderSort, query = ''): LeaderRow[] {
  const q = query.trim().toLowerCase();
  const filtered = q ? rows.filter((r) => r.address.includes(q) || (r.name ?? '').toLowerCase().includes(q)) : [...rows];
  const key = (r: LeaderRow) => (sort === 'accountValue' ? r.accountValue : r[sort][window]);
  return filtered.sort((a, b) => key(b) - key(a));
}

export function findLeader(address: string): LeaderRow | undefined {
  const a = address.toLowerCase();
  return LEADERBOARD.rows.find((r) => r.address === a);
}

/** A readable handle for an address without a display name: "Whale 0x87f9". */
export function leaderName(r: Pick<LeaderRow, 'name' | 'address'>): string {
  return r.name ?? `Trader ${r.address.slice(0, 6)}`;
}
