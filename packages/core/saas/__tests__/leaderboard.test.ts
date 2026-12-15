import { LEADERBOARD, findLeader, leaderName, rankLeaders } from '../leaderboard';

describe('leaderboard snapshot', () => {
  it('ships ranked rows with every window', () => {
    expect(LEADERBOARD.rows.length).toBeGreaterThan(100);
    const r = LEADERBOARD.rows[0];
    expect(r.address).toMatch(/^0x[0-9a-f]{40}$/);
    expect(Object.keys(r.pnl).sort()).toEqual(['allTime', 'day', 'month', 'week']);
  });

  it('sorts by the chosen metric and window', () => {
    const byRoi = rankLeaders(LEADERBOARD.rows, 'week', 'roi');
    for (let i = 1; i < byRoi.length; i++) expect(byRoi[i - 1].roi.week).toBeGreaterThanOrEqual(byRoi[i].roi.week);
    const byValue = rankLeaders(LEADERBOARD.rows, 'day', 'accountValue');
    expect(byValue[0].accountValue).toBe(Math.max(...LEADERBOARD.rows.map((r) => r.accountValue)));
  });

  it('filters by address fragment and does not mutate the input', () => {
    const target = LEADERBOARD.rows[5];
    const before = LEADERBOARD.rows.map((r) => r.address);
    const hits = rankLeaders(LEADERBOARD.rows, 'month', 'pnl', target.address.slice(2, 12).toUpperCase());
    expect(hits.map((h) => h.address)).toContain(target.address);
    expect(LEADERBOARD.rows.map((r) => r.address)).toEqual(before);
  });

  it('finds rows case-insensitively and names anonymous traders', () => {
    const r = LEADERBOARD.rows[0];
    expect(findLeader(r.address.toUpperCase().replace('0X', '0x'))?.rank).toBe(r.rank);
    expect(leaderName({ name: null, address: '0xabcdef0123' })).toBe('Trader 0xabcd');
    expect(leaderName({ name: 'Whale', address: '0x1' })).toBe('Whale');
  });
});
