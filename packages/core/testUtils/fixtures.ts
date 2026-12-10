let tidSeq = 1_000_000;

/** Raw API-shaped fill (as userFills / WsFill return it). */
export function rawFill(over: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  const tid = (over.tid as number) ?? tidSeq++;
  return {
    coin: 'BTC',
    px: '100000.0',
    sz: '0.1',
    side: 'B',
    time: 1_700_000_000_000,
    startPosition: '0.0',
    dir: 'Open Long',
    closedPnl: '0.0',
    hash: '0x' + 'ab'.repeat(32),
    oid: 5_000_000 + (tid % 1000),
    crossed: true,
    fee: '0.5',
    tid,
    feeToken: 'USDC',
    twapId: null,
    ...over,
  };
}

/** Raw fills newest-first with times start, start-step, ... */
export function rawFills(n: number, start: number, step = 1000, over: Partial<Record<string, unknown>> = {}) {
  return Array.from({ length: n }, (_, i) => rawFill({ time: start - i * step, ...over }));
}
