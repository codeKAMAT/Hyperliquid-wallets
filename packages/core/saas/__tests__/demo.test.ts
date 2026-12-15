import { seedAudit, seedDeliveries, seedInvoices, seedNotifications, seedWebhooks } from '../demo';

const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);

/** Every list the UI shows as a log or history must arrive newest first, never in the future. */
function expectNewestFirst(times: readonly number[]) {
  for (let i = 1; i < times.length; i++) expect(times[i]).toBeLessThanOrEqual(times[i - 1]);
  expect(Math.max(...times)).toBeLessThanOrEqual(NOW);
}

describe('demo seeds', () => {
  it('orders webhook deliveries newest first', () => {
    for (const seed of [1, 11, 23, 99]) expectNewestFirst(seedDeliveries(seed, NOW).map((d) => d.at));
    for (const hook of seedWebhooks(NOW)) expectNewestFirst(hook.deliveries.map((d) => d.at));
  });

  it('orders the audit log, notifications and invoices newest first', () => {
    expectNewestFirst(seedAudit(NOW).map((e) => e.at));
    expectNewestFirst(seedNotifications(NOW).map((n) => n.at));
    expectNewestFirst(seedInvoices(NOW).map((i) => i.issuedAt));
  });

  it('is deterministic for a given seed and clock', () => {
    expect(seedDeliveries(7, NOW)).toEqual(seedDeliveries(7, NOW));
    expect(seedAudit(NOW)).toEqual(seedAudit(NOW));
  });
});
