import RootLayout from '@wallet-monitor/ui/navigation/RootLayout';
import React from 'react';
import { useServiceWorker } from '../pwa/useServiceWorker';

export { unstable_settings } from '@wallet-monitor/ui/navigation/RootLayout';

export default function WebRootLayout() {
  useServiceWorker();
  return <RootLayout />;
}
