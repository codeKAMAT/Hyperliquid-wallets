#!/usr/bin/env node
/**
 * Snapshots the public Hyperliquid leaderboard (stats-data, ~40 MB, no CORS) into a small JSON
 * file the app ships with: the top traders by 30-day PnL among accounts above $100k.
 * Discover enriches these rows live (positions, account value) through the info API.
 *
 *   node scripts/snapshot-leaderboard.mjs [limit=240]
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const URL = 'https://stats-data.hyperliquid.xyz/Mainnet/leaderboard';
const limit = Number(process.argv[2] ?? 240);
const out = join(dirname(fileURLToPath(import.meta.url)), '../packages/core/saas/leaderboard.snapshot.json');

const res = await fetch(URL);
if (!res.ok) throw new Error(`leaderboard HTTP ${res.status}`);
const { leaderboardRows } = await res.json();

const round = (s, dp) => Number(Number(s).toFixed(dp));
const rows = leaderboardRows
  .map((r) => {
    const w = Object.fromEntries(r.windowPerformances);
    return {
      a: r.ethAddress.toLowerCase(),
      n: r.displayName ?? null,
      av: round(r.accountValue, 0),
      p: ['day', 'week', 'month', 'allTime'].map((k) => [round(w[k]?.pnl ?? 0, 0), round(w[k]?.roi ?? 0, 5), round(w[k]?.vlm ?? 0, 0)]),
    };
  })
  .filter((r) => r.av >= 100_000 && Number.isFinite(r.p[2][0]))
  .sort((a, b) => b.p[2][0] - a.p[2][0])
  .slice(0, limit);

writeFileSync(out, JSON.stringify({ takenAt: Date.now(), source: URL, windows: ['day', 'week', 'month', 'allTime'], rows }) + '\n');
console.log(`wrote ${rows.length} rows to ${out}`);
