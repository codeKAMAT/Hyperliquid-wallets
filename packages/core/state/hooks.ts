import { useRef, useSyncExternalStore } from 'react';
import type { ReadableStore } from '../shared/store';

/**
 * Subscribe to a slice of an external store. Re-renders only when the selected value changes
 * (by `isEqual`), so e.g. a watchlist row doesn't re-render for another wallet's fills.
 */
export function useStoreSelector<S, T>(
  store: ReadableStore<S>,
  selector: (s: S) => T,
  isEqual: (a: T, b: T) => boolean = Object.is,
): T {
  const cache = useRef<{ s: S; sel: (s: S) => T; v: T } | null>(null);
  const getSnapshot = (): T => {
    const s = store.get();
    const c = cache.current;
    if (c && c.s === s && c.sel === selector) return c.v;
    const v = selector(s);
    if (c && isEqual(c.v, v)) {
      cache.current = { s, sel: selector, v: c.v };
      return c.v;
    }
    cache.current = { s, sel: selector, v };
    return v;
  };
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}

export function useStore<S>(store: ReadableStore<S>): S {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function shallowEqual<T extends object>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  const ka = Object.keys(a) as (keyof T)[];
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => Object.is(a[k], b[k]));
}

// Shared tickers: one interval per period no matter how many components display it, stopped
// when nobody is subscribed. The 15 s one drives relative times ("3m ago"), the 1 s one countdowns.
function makeTicker(periodMs: number) {
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | null = null;
  let now = Date.now();
  return {
    subscribe(l: () => void): () => void {
      listeners.add(l);
      if (!timer) {
        now = Date.now();
        timer = setInterval(() => {
          now = Date.now();
          listeners.forEach((fn) => fn());
        }, periodMs);
      }
      return () => {
        listeners.delete(l);
        if (listeners.size === 0 && timer) {
          clearInterval(timer);
          timer = null;
        }
      };
    },
    get: () => now,
  };
}
const slowTicker = makeTicker(15_000);
const secondTicker = makeTicker(1000);
const noSubscribe = () => () => undefined;

export function useNow(): number {
  return useSyncExternalStore(slowTicker.subscribe, slowTicker.get, slowTicker.get);
}

/** Re-render every second while `active` (countdowns). */
export function useSecondTicker(active: boolean): number {
  return useSyncExternalStore(active ? secondTicker.subscribe : noSubscribe, secondTicker.get, secondTicker.get);
}
