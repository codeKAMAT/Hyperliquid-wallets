import { usePaper } from '@wallet-monitor/core/trade/store';
import { Redirect } from 'expo-router';
import React from 'react';
import { useNav } from '../Page';

/** /trade reopens the market you last traded (BTC the first time). */
export default function TradeIndex() {
  const { state } = usePaper();
  const nav = useNav();
  return <Redirect href={nav.href(`/trade/${encodeURIComponent(state.lastCoin || 'BTC')}`)} />;
}
