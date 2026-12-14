import React, { createContext, useContext, useMemo } from 'react';

/**
 * Where the signed-in app lives in the URL space. The phone apps mount it at the root
 * (`/wallets/0x…`); the web app mounts it under `/app` so the marketing site owns `/`.
 * View models build every in-app href through this, never from string literals, so the same
 * view model drives both.
 */
export interface AppPaths {
  /** '' on native, '/app' on web. */
  readonly base: string;
  readonly home: string;
  readonly alerts: string;
  readonly account: string;
  /** Auth screens always live at the root. */
  readonly signIn: string;
  wallet(address: string): string;
  walletAlert(address: string): string;
  /** Prefix an app-relative path ('/settings/billing') with the base. */
  to(path: string): string;
  /** Remove the base from a full pathname, for validation; null when the path is outside the app. */
  strip(pathname: string): string | null;
}

export function createPaths(base: string): AppPaths {
  const clean = base.replace(/\/+$/, '');
  const to = (path: string) => {
    const p = path.startsWith('/') ? path : `/${path}`;
    if (!clean) return p;
    return p === '/' ? clean : `${clean}${p}`;
  };
  return {
    base: clean,
    home: to('/'),
    alerts: to('/alerts'),
    account: to('/account'),
    signIn: '/sign-in',
    wallet: (address) => to(`/wallets/${address.toLowerCase()}`),
    walletAlert: (address) => to(`/wallets/${address.toLowerCase()}/alert`),
    to,
    strip(pathname) {
      if (!clean) return pathname || '/';
      if (pathname === clean || pathname === `${clean}/`) return '/';
      return pathname.startsWith(`${clean}/`) ? pathname.slice(clean.length) : null;
    },
  };
}

const PathsContext = createContext<AppPaths>(createPaths(''));

export function PathsProvider({ base, children }: { base: string; children: React.ReactNode }) {
  const paths = useMemo(() => createPaths(base), [base]);
  return <PathsContext.Provider value={paths}>{children}</PathsContext.Provider>;
}

export function usePaths(): AppPaths {
  return useContext(PathsContext);
}
