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
import { useQuery } from './query';

/** Live market contexts for every listed perp, refreshed every 15s. */
export function useMarkets() {
  return useQuery<Market[]>('markets', (s) => fetchMarkets(s), { staleMs: 10_000, refreshMs: 15_000 });
}

export function useMarket(coin: string | undefined): { market: Market | undefined; loading: boolean; error: string | null } {
  const q = useMarkets();
  const market = useMemo(() => q.data?.find((m) => m.coin === coin), [q.data, coin]);
  return { market, loading: q.loading && !q.data, error: q.error };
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
