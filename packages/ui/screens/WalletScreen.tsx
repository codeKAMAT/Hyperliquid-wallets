import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { findWallet } from '@wallet-monitor/core/domain/config';
import { UnknownWallet } from '../UnknownWallet';
import { WalletFeed } from '../WalletFeed';

export default function WalletScreen() {
  const { address } = useLocalSearchParams<{ address: string }>();
  const raw = typeof address === 'string' ? address : '';
  const wallet = findWallet(raw);
  if (!wallet) return <UnknownWallet raw={raw} />;
  // key: a different wallet is a different screen instance (no state carried across).
  return <WalletFeed key={wallet.address} wallet={wallet} />;
}
