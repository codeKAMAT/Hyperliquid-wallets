import { Stack, useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { isAddress, shortAddress } from '@wallet-monitor/core/domain/config';
import { Button, CenterMessage } from './components';
import { useTheme } from './ThemeProvider';

/** Shown for links to addresses that are malformed or not in the configured watchlist. */
export function UnknownWallet({ raw }: { raw: string }) {
  const t = useTheme();
  const router = useRouter();
  const valid = isAddress(raw);
  return (
    <View style={t.common.screen}>
      <Stack.Screen options={{ title: 'Unknown wallet' }} />
      <CenterMessage
        title={valid ? 'Wallet not in your watchlist' : 'Invalid wallet link'}
        body={
          valid
            ? `${shortAddress(raw.toLowerCase())} isn't one of the configured wallets, so it can't be opened.`
            : "This link doesn't contain a valid wallet address (0x followed by 40 hex characters)."
        }
      >
        <Button title="Back to watchlist" onPress={() => router.dismissTo('/')} style={{ marginTop: 16 }} />
      </CenterMessage>
    </View>
  );
}
