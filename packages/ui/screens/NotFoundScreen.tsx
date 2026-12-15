import { usePaths } from '@wallet-monitor/core/navigation/paths';
import { useRouter } from 'expo-router';
import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { UnsupportedLink } from '../UnsupportedLink';
import { useTheme } from '../ThemeProvider';

/** Unknown paths that reach the router directly (mostly web URLs typed or bookmarked). */
export default function NotFound() {
  const t = useTheme();
  const router = useRouter();
  const paths = usePaths();
  return (
    <SafeAreaView style={t.common.screen}>
      <UnsupportedLink onBack={() => router.replace(paths.home)} />
    </SafeAreaView>
  );
}
