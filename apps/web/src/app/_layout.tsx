import { computeRoute } from '@vercel/analytics';
import { Analytics } from '@vercel/analytics/react';
import RootLayout from '@wallet-monitor/ui/navigation/RootLayout';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import React from 'react';
import { useServiceWorker } from '../pwa/useServiceWorker';

export { unstable_settings } from '@wallet-monitor/ui/navigation/RootLayout';

export default function WebRootLayout() {
  useServiceWorker();
  const pathname = usePathname();
  const { address } = useGlobalSearchParams<{ address?: string }>();
  const route = computeRoute(pathname, typeof address === 'string' ? { address } : null);
  return (
    <>
      <RootLayout />
      <Analytics route={route} path={pathname} />
    </>
  );
}
