import { usePaths } from '@wallet-monitor/core/navigation/paths';
import { type Href, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { RefreshControl, ScrollView, type StyleProp, View, type ViewStyle } from 'react-native';
import { enter } from '../motion';
import { useTheme } from '../ThemeProvider';
import { useBreakpoint } from '../responsive';
import { space } from '../theme';

/**
 * Scrollable page body with a readable max width and padding that tightens on phones. Every
 * app page renders inside one of these, so spacing is consistent across ~40 screens.
 *
 * The content fades in rising 6px when the page mounts; the page's own background is opaque
 * from the first frame, so whatever was behind it (the previous page, the route placeholder)
 * is covered at once and never shows through the fade.
 */
export function Page({
  children,
  width = 1240,
  onRefresh,
  refreshing = false,
  contentStyle,
}: {
  children: React.ReactNode;
  width?: number;
  onRefresh?: () => void;
  refreshing?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const pad = atLeast('lg') ? space.xxl : atLeast('sm') ? space.xl : space.lg;
  return (
    <ScrollView
      style={t.common.screen}
      contentContainerStyle={[{ padding: pad, paddingBottom: pad * 2, maxWidth: width + pad * 2, width: '100%', alignSelf: 'center', gap: space.xl }, enter.page, contentStyle]}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.palette.muted} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}

/** Fixed (non-scrolling) page frame, for screens that own their list (live tape, trades). */
export function FixedPage({ children, width = 1240 }: { children: React.ReactNode; width?: number }) {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const pad = atLeast('lg') ? space.xxl : atLeast('sm') ? space.xl : space.lg;
  return (
    <View style={t.common.screen}>
      <View style={[{ flex: 1, padding: pad, paddingBottom: 0, maxWidth: width + pad * 2, width: '100%', alignSelf: 'center' }, enter.page]}>{children}</View>
    </View>
  );
}

/**
 * In-app navigation that works on both apps: `href('/markets/BTC')` is '/app/markets/BTC' on
 * web and '/markets/BTC' on phones.
 */
export function useNav() {
  const router = useRouter();
  const paths = usePaths();
  return useMemo(
    () => ({
      href: (p: string) => paths.to(p) as Href,
      go: (p: string) => router.push(paths.to(p) as Href),
      replace: (p: string) => router.replace(paths.to(p) as Href),
      back: (fallback = '/') => (router.canGoBack() ? router.back() : router.replace(paths.to(fallback) as Href)),
      paths,
    }),
    [paths, router],
  );
}
