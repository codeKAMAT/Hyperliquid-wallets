import { useMemo } from 'react';
import {
  type AccountState,
  type Candle,
  type CandleInterval,
  type FundingPoint,
  type L2Book,
  type Market,
  type Portfolio,
  fetchAccountState,
  fetchCandles,
  fetchFundingHistory,
  fetchL2Book,
  fetchMarkets,
  fetchPortfolio,
  fetchRecentFills,
} from './info';
import { STOCK_DEX, splitCoin } from '../trade/assets';
import { useQuery } from './query';

/** Live market contexts for every listed perp, refreshed every 15s. */
export function useMarkets() {
  return useQuery<Market[]>('markets', (s) => fetchMarkets(s), { staleMs: 10_000, refreshMs: 15_000 });
}

/**
 * Stocks, indices, commodities and FX on the builder-deployed equities venue (`xyz:NVDA`), same
 * shape and cadence as the crypto list. `enabled: false` keeps a mounted screen from polling it.
 */
export function useStockMarkets(enabled = true) {
  return useQuery<Market[]>(enabled ? `markets:${STOCK_DEX}` : null, (s) => fetchMarkets(s, STOCK_DEX), { staleMs: 10_000, refreshMs: 15_000 });
}

/** Crypto and equities venues as one list, for the trade terminal's picker and the markets table. */
export function useUniverse(): { data: Market[] | undefined; loading: boolean; error: string | null; updatedAt: number; refetch: () => void } {
  const crypto = useMarkets();
  const stocks = useStockMarkets();
  const data = useMemo(() => (crypto.data || stocks.data ? [...(crypto.data ?? []), ...(stocks.data ?? [])] : undefined), [crypto.data, stocks.data]);
  const refetchCrypto = crypto.refetch;
  const refetchStocks = stocks.refetch;
  return {
    data,
    loading: crypto.loading || stocks.loading,
    // Either venue alone is still useful; only report an error when nothing loaded.
    error: data ? null : (crypto.error ?? stocks.error),
    updatedAt: Math.max(crypto.updatedAt, stocks.updatedAt),
    refetch: useMemo(() => () => (refetchCrypto(), refetchStocks()), [refetchCrypto, refetchStocks]),
  };
}

/** One market by venue-qualified coin; reads only the venue it lives on. */
export function useMarket(coin: string | undefined): { market: Market | undefined; loading: boolean; error: string | null } {
  const onStocks = !!coin && splitCoin(coin).dex === STOCK_DEX;
  const crypto = useMarkets();
  const stocks = useStockMarkets(onStocks);
  const q = onStocks ? stocks : crypto;
  const market = useMemo(() => q.data?.find((m) => m.coin === coin), [q.data, coin]);
  // Before the first request settles, say "loading" rather than "not found".
  return { market, loading: !q.data && !q.error && (q.loading || !q.updatedAt), error: q.error };
}

export const CANDLE_RANGES = {
  '1D': { interval: '15m', ms: 86_400_000 },
  '1W': { interval: '1h', ms: 7 * 86_400_000 },
  '1M': { interval: '4h', ms: 30 * 86_400_000 },
  '3M': { interval: '1d', ms: 90 * 86_400_000 },
} as const satisfies Record<string, { interval: CandleInterval; ms: number }>;
export type CandleRange = keyof typeof CANDLE_RANGES;

export function useCandles(coin: string | undefined, range: CandleRange) {
  const { interval, ms } = CANDLE_RANGES[range];
  return useQuery<Candle[]>(
    coin ? `candles:${coin}:${range}` : null,
    (s) => {
      const end = Date.now();
      return fetchCandles(coin!, interval, end - ms, end, s);
    },
    { staleMs: 60_000, refreshMs: 60_000 },
  );
}

/** Chart timeframes on the trade terminal: candle interval and how much history to show. */
export const TERMINAL_INTERVALS = {
  '1m': 3 * 3_600_000,
  '5m': 12 * 3_600_000,
  '15m': 2 * 86_400_000,
  '1h': 7 * 86_400_000,
  '4h': 30 * 86_400_000,
  '1d': 180 * 86_400_000,
} as const satisfies Record<CandleInterval, number>;

/** Candles by interval (the terminal), refreshed faster for short timeframes. */
export function useIntervalCandles(coin: string | undefined, interval: CandleInterval) {
  const span = TERMINAL_INTERVALS[interval];
  const refreshMs = interval === '1m' || interval === '5m' ? 15_000 : 60_000;
  return useQuery<Candle[]>(
    coin ? `candles:${coin}:i${interval}` : null,
    (s) => {
      const end = Date.now();
      return fetchCandles(coin!, interval, end - span, end, s);
    },
    { staleMs: refreshMs, refreshMs },
  );
}

/** Positions and margin for any address. Cheap (weight 2), polled every 20s while visible. */
export function useAccountState(address: string | undefined, refreshMs = 20_000) {
  return useQuery<AccountState>(address ? `account:${address.toLowerCase()}` : null, (s) => fetchAccountState(address!, s), {
    staleMs: 15_000,
    refreshMs,
  });
}

/** Equity and PnL history per window. Changes slowly; cached for 5 minutes. */
export function usePortfolio(address: string | undefined) {
  return useQuery<Portfolio>(address ? `portfolio:${address.toLowerCase()}` : null, (s) => fetchPortfolio(address!, s), {
    staleMs: 300_000,
  });
}

/** The latest page of fills for a wallet that is not streamed live. */
export function useRecentFills(address: string | undefined) {
  return useQuery(address ? `fills:${address.toLowerCase()}` : null, (s) => fetchRecentFills(address!, s), { staleMs: 60_000 });
}

/** Live top-of-book depth (bids/asks) for one perpetual contract. */
export function useL2Book(coin: string | undefined) {
  return useQuery<L2Book>(coin ? `l2book:${coin}` : null, (s) => fetchL2Book(coin!, s), { staleMs: 3_000, refreshMs: 4_000 });
}

/** Hourly funding rate history over the last 7 days for one market. */
export function useFundingHistory(coin: string | undefined) {
  return useQuery<FundingPoint[]>(
    coin ? `funding:${coin}` : null,
    (s) => fetchFundingHistory(coin!, Date.now() - 7 * 86_400_000, s),
    { staleMs: 120_000 },
  );
}
