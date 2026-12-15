import { computeRoute } from '@vercel/analytics';
import { Analytics } from '@vercel/analytics/react';
import { PathsProvider } from '@wallet-monitor/core/navigation/paths';
import { AppProviders } from '@wallet-monitor/ui/navigation/RootLayout';
import { Slot, useGlobalSearchParams, usePathname } from 'expo-router';
import React from 'react';
import { useServiceWorker } from '../pwa/useServiceWorker';

export { RootErrorBoundary as ErrorBoundary } from '@wallet-monitor/ui/pages/ErrorViews';

/** Dynamic segments, so analytics groups /app/markets/BTC and /app/markets/ETH as one route. */
const ROUTE_PARAMS = ['address', 'coin', 'id', 'slug', 'doc', 'token'] as const;

/**
 * Web root: the marketing site owns `/`, auth screens sit at the root (`/sign-in`), and the
 * signed-in product is mounted under `/app` (PathsProvider tells shared view models so).
 */
export default function WebRootLayout() {
  useServiceWorker();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const dynamic: Record<string, string> = {};
  for (const k of ROUTE_PARAMS) if (typeof params[k] === 'string') dynamic[k] = params[k];
  const route = computeRoute(pathname, Object.keys(dynamic).length ? dynamic : null);
  return (
    <PathsProvider base="/app">
      <AppProviders>
        <Slot />
      </AppProviders>
      <Analytics route={route} path={pathname} />
    </PathsProvider>
  );
}
