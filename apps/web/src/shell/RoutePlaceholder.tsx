import { Skeleton } from '@wallet-monitor/ui/ds/Feedback';
import { Grid } from '@wallet-monitor/ui/ds/Surface';
import { useBreakpoint } from '@wallet-monitor/ui/responsive';
import { space } from '@wallet-monitor/ui/theme';
import React from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * What the page area shows while a page's code is still downloading. Expo Router's lazy routes
 * render nothing in that gap, which read as a blank flash. This sits behind the page, in the
 * shape of a typical page (header, a row of figures, a main card) with the same padding as
 * `Page`, so the real page lands where the placeholder was. Every page paints an opaque
 * background, so once it renders the placeholder is simply covered. Its skeletons wait 150ms
 * before fading in, so a page whose code is already loaded never flashes it. Remount it per
 * path (key) so that grace period restarts on each navigation.
 */
export function RoutePlaceholder() {
  const { atLeast } = useBreakpoint();
  const pad = atLeast('lg') ? space.xxl : atLeast('sm') ? space.xl : space.lg;
  return (
    <View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, { padding: pad }]}>
      <View style={{ width: '100%', maxWidth: 1240, alignSelf: 'center', gap: space.xl }}>
        <View style={{ gap: 10, marginBottom: space.xs }}>
          <Skeleton w={84} h={10} r={4} />
          <Skeleton w={260} h={28} r={6} />
          <Skeleton w="48%" h={14} r={4} />
        </View>
        <Grid cols={4} min={2}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} h={96} r={12} />
          ))}
        </Grid>
        <Skeleton h={320} r={12} />
      </View>
    </View>
  );
}
