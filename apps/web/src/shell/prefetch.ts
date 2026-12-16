/// <reference types="expo/types/metro-require" />

/**
 * Warms a page's code before the click. Routes are split into their own chunks (ADR 0009), so
 * the first visit to a page otherwise waits on a download while its area sits empty. Two
 * triggers, the way Next.js links work:
 *
 * - intent: hovering or focusing a link starts its download, a few hundred ms before the click;
 * - idle: once the first page has painted, the sidebar's destinations load one at a time while
 *   the browser has nothing else to do (skipped when the user asks to save data).
 *
 * The context below imports the same route files Expo Router loads lazily, so Metro serves the
 * same chunks: warming one only moves its download earlier, and it is never fetched twice.
 */
type LazyContext = { keys(): string[]; (key: string): Promise<unknown> };

const ROUTES = require.context('../app/app', true, /\.tsx$/, 'lazy') as unknown as LazyContext;

const warmed = new Set<string>();

/** Route file → path segments, without `index`, groups or the extension. */
function segmentsOf(key: string): string[] {
  return key
    .replace(/^\.\//, '')
    .replace(/\.tsx$/, '')
    .split('/')
    .filter((s) => s !== 'index' && !/^\(.*\)$/.test(s));
}

function segmentMatches(pattern: string, value: string): boolean {
  return pattern === value || /^\[[^.\]]+\]$/.test(pattern);
}

/** The page file for an app-relative path, plus every layout above it. */
export function routeFilesFor(path: string, keys: readonly string[]): string[] {
  const parts = path.split(/[?#]/)[0].split('/').filter(Boolean);
  const out: string[] = [];
  for (const key of keys) {
    const segs = segmentsOf(key);
    const last = segs[segs.length - 1];
    if (last === '_layout') {
      const dir = segs.slice(0, -1);
      if (dir.length <= parts.length && dir.every((s, i) => segmentMatches(s, parts[i]))) out.push(key);
    } else if (last?.startsWith('+')) {
      continue;
    } else if (segs.length === parts.length && segs.every((s, i) => segmentMatches(s, parts[i]))) {
      out.push(key);
    }
  }
  return out;
}

/** Starts downloading the code for an app-relative path ('/markets/BTC'). Safe to call often. */
export function prefetchRoute(path: string): void {
  for (const key of routeFilesFor(path, ROUTES.keys())) {
    if (warmed.has(key)) continue;
    warmed.add(key);
    ROUTES(key).catch(() => warmed.delete(key));
  }
}

type IdleWindow = { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };

/**
 * Warms each path in turn during idle time. Returns a cancel function. Does nothing when the
 * browser reports Save-Data.
 */
export function prefetchWhenIdle(paths: readonly string[]): () => void {
  if (typeof window === 'undefined') return () => {};
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData) return () => {};
  const w = window as Window & IdleWindow;
  let i = 0;
  let handle: number | undefined;
  let cancelled = false;
  const step = () => {
    if (cancelled || i >= paths.length) return;
    prefetchRoute(paths[i++]);
    schedule();
  };
  const schedule = () => {
    handle = w.requestIdleCallback ? w.requestIdleCallback(step, { timeout: 4000 }) : window.setTimeout(step, 400);
  };
  // Let the first page finish painting and fetching before anything else is queued.
  const start = window.setTimeout(schedule, 1500);
  return () => {
    cancelled = true;
    window.clearTimeout(start);
    if (handle !== undefined) {
      if (w.cancelIdleCallback) w.cancelIdleCallback(handle);
      window.clearTimeout(handle);
    }
  };
}
