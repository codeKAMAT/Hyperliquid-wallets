import { useLayoutMode } from '@wallet-monitor/ui/responsive';
import WatchlistScreen from '@wallet-monitor/ui/screens/WatchlistScreen';
import React from 'react';
import { Overview } from '../../desktop/Overview';

/** Desktop: overview table (the watchlist lives in the sidebar). Phones: the mobile watchlist. */
export default function Home() {
  return useLayoutMode() === 'desktop' ? <Overview /> : <WatchlistScreen />;
}
