import type { Tone } from '@wallet-monitor/core/viewmodels/connectionStatus';
import { useAlertsInboxViewModel } from '@wallet-monitor/core/viewmodels/useAlertsViewModel';
import { useConnectionViewModel } from '@wallet-monitor/core/viewmodels/useConnectionViewModel';
import { useWatchlistViewModel } from '@wallet-monitor/core/viewmodels/useWatchlistViewModel';
import { IconButton, StatusText } from '@wallet-monitor/ui/components';
import { makeStyles, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { font, radius, space } from '@wallet-monitor/ui/theme';
import { usePathname, useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { pageInfo } from './pageInfo';

/** Page title for the current route, connection status and the alerts/account shortcuts. */
export function TopBar() {
  const t = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const pathname = usePathname();
  const vm = useWatchlistViewModel();
  const connection = useConnectionViewModel();
  const inbox = useAlertsInboxViewModel();
  const page = pageInfo(pathname);

  return (
    <View style={styles.topBar}>
      <View style={styles.topTitle}>
        <Text style={styles.pageTitle} accessibilityRole="header" numberOfLines={1}>
          {page.title}
        </Text>
        {page.subtitle ? (
          <Text style={styles.pageSubtitle} numberOfLines={1}>
            {page.subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.topActions}>
        {pathname === '/alerts' && inbox.unread > 0 ? (
          <Pressable
            onPress={inbox.markAllRead}
            accessibilityRole="button"
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.textButton,
              (pressed || hovered) && styles.textButtonHover,
            ]}
          >
            <Text style={styles.textButtonLabel}>Mark all read</Text>
          </Pressable>
        ) : null}
        {connection.banner ? (
          <StatusText tone={connection.banner.tone} label={CONNECTION_LABEL[connection.banner.tone]} />
        ) : (
          <StatusText tone="ok" label="Live" />
        )}
        <View style={styles.topDivider} />
        <IconButton icon="bell" label={`Alerts, ${vm.unread} unread`} onPress={() => router.navigate('/alerts')} count={vm.unread} />
        <IconButton icon="account" label="Account" onPress={() => router.navigate('/account')} />
      </View>
      <View style={[styles.topRule, { backgroundColor: t.palette.border }]} />
    </View>
  );
}

/** Short status for the top bar; the full explanation is the banner in the page itself. */
const CONNECTION_LABEL: Record<Tone, string> = { ok: 'Live', warn: 'Reconnecting', bad: 'Offline', idle: 'Paused' };

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    topBar: {
      height: 68,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.lg,
      paddingHorizontal: space.xl,
      backgroundColor: p.bg,
    },
    topTitle: { flex: 1, minWidth: 0 },
    pageTitle: { fontFamily: font.serif, fontSize: 23, lineHeight: 29, fontWeight: '400', color: p.fg, letterSpacing: -0.2 },
    pageSubtitle: { fontFamily: font.sans, fontSize: 12.5, lineHeight: 17, color: p.muted },
    topActions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    topDivider: { width: StyleSheet.hairlineWidth, height: 22, backgroundColor: p.border, marginHorizontal: space.xs },
    topRule: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
    textButton: {
      paddingHorizontal: space.md,
      height: 32,
      justifyContent: 'center',
      borderRadius: radius.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      backgroundColor: p.surface,
    },
    textButtonHover: { backgroundColor: p.board },
    textButtonLabel: { fontFamily: font.sans, fontSize: 12.5, fontWeight: '600', color: p.fg },
  };
});
