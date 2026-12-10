import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { UnsupportedLink } from '../UnsupportedLink';
import { useTheme } from '../ThemeProvider';

/**
 * Target for incoming OS links that aren't wallet links (see +native-intent). It lives in the
 * protected stack, like the wallet error screens, so "Back to watchlist" returns to the existing
 * watchlist instead of stacking a second one on top of whatever was open.
 */
export default function UnsupportedLinkScreen() {
  const t = useTheme();
  const router = useRouter();
  return (
    <View style={t.common.screen}>
      <UnsupportedLink onBack={() => router.dismissTo('/')} />
    </View>
  );
}
