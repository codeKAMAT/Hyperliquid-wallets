import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { describeError, isAbortError } from '../data/remote/hyperliquidApi';

/**
 * A small keyed request cache for REST reads (markets, account state, portfolio, candles):
 * one in-flight request per key, results shared by every screen that asks, stale-while-
 * revalidate on revisit, and optional polling that pauses while a web tab is hidden.
 */
export interface QueryState<T> {
  readonly data: T | undefined;
  readonly error: string | null;
  /** True while a request is in flight (first load or refresh). */
  readonly loading: boolean;
  readonly updatedAt: number;
}

interface Entry {
  snap: QueryState<unknown>;
  inflight: AbortController | null;
  listeners: Set<() => void>;
}

const cache = new Map<string, Entry>();
const EMPTY: QueryState<never> = { data: undefined, error: null, loading: false, updatedAt: 0 };

function entry(key: string): Entry {
  let e = cache.get(key);
  if (!e) {
    e = { snap: EMPTY, inflight: null, listeners: new Set() };
    cache.set(key, e);
  }
  return e;
}

function publish(e: Entry, patch: Partial<QueryState<unknown>>) {
  e.snap = { ...e.snap, ...patch };
  e.listeners.forEach((l) => l());
}

function hidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

export function runQuery<T>(key: string, fetcher: (signal: AbortSignal) => Promise<T>): void {
  const e = entry(key);
  if (e.inflight) return;
  const controller = new AbortController();
  e.inflight = controller;
  publish(e, { loading: true });
  fetcher(controller.signal).then(
    (data) => {
      e.inflight = null;
      publish(e, { data, error: null, loading: false, updatedAt: Date.now() });
    },
    (err: unknown) => {
      e.inflight = null;
      publish(e, { loading: false, error: isAbortError(err) ? e.snap.error : describeError(err) });
    },
  );
}

/** Read a cached value without subscribing (e.g. for the command palette). */
export function peekQuery<T>(key: string): T | undefined {
  return cache.get(key)?.snap.data as T | undefined;
}

export interface QueryOptions {
  /** Refetch on mount when the cached value is older than this. Default 30s. */
  readonly staleMs?: number;
  /** Poll at this interval while mounted (and the tab is visible). */
  readonly refreshMs?: number;
}

export function useQuery<T>(
  key: string | null,
  fetcher: (signal: AbortSignal) => Promise<T>,
  { staleMs = 30_000, refreshMs }: QueryOptions = {},
): QueryState<T> & { refetch: () => void } {
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const subscribe = useCallback(
    (cb: () => void) => {
      if (!key) return () => undefined;
      const e = entry(key);
      e.listeners.add(cb);
      return () => {
        e.listeners.delete(cb);
      };
    },
    [key],
  );
  const getSnap = useCallback(() => (key ? entry(key).snap : EMPTY), [key]);
  const snap = useSyncExternalStore(subscribe, getSnap, getSnap) as QueryState<T>;

  useEffect(() => {
    if (!key) return;
    const run = () => runQuery(key, (s) => fetcherRef.current(s));
    if (Date.now() - entry(key).snap.updatedAt > staleMs) run();
    if (!refreshMs) return;
    const id = setInterval(() => {
      if (!hidden()) run();
    }, refreshMs);
    return () => clearInterval(id);
  }, [key, staleMs, refreshMs]);

  const refetch = useCallback(() => {
    if (key) runQuery(key, (s) => fetcherRef.current(s));
  }, [key]);

  return { ...snap, refetch };
}
