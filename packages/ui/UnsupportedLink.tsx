import React from 'react';
import { View } from 'react-native';
import { Button, CenterMessage } from './components';

export function UnsupportedLink({ onBack }: { onBack: () => void }) {
  return (
    <CenterMessage title="This link isn't supported" body="Links can open a wallet from the watchlist, e.g. walletdemo://wallets/0x…">
      <View style={{ marginTop: 16 }}>
        <Button title="Back to watchlist" onPress={onBack} />
      </View>
    </CenterMessage>
  );
}
