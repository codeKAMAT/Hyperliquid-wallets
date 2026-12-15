import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAnnouncementInset } from '@wallet-monitor/core/viewmodels/newUiAnnouncement';
import { useAlertToastViewModel } from '@wallet-monitor/core/viewmodels/useAlertsViewModel';
import { Icon } from './components';
import { makeStyles, useTheme } from './ThemeProvider';
import { font, radius } from './theme';

/**
 * In-app banner for the newest alert, anchored to the bottom so it never covers header
 * navigation. Lives inside the protected layout, so it dies with the session.
 */
export function AlertToastHost() {
  const t = useTheme();
  const styles = useStyles();
  const { toast, open, dismiss } = useAlertToastViewModel();
  const insets = useSafeAreaInsets();
  // Sits above the new-UI announcement while that card shares the bottom edge.
  const lift = useAnnouncementInset();
  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 12 + lift }]}>
      <View style={styles.toast}>
        <View style={styles.accent} />
        <Pressable onPress={open} style={styles.main} accessibilityRole="button" accessibilityLabel={toast.accessibilityLabel}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={2}>
              {toast.title}
            </Text>
            <Text style={styles.body} numberOfLines={1}>
              {toast.body}
            </Text>
          </View>
          <View style={styles.view}>
            <Text style={styles.viewText}>View</Text>
          </View>
        </Pressable>
        <Pressable onPress={dismiss} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dismiss alert">
          <View style={styles.close}>
            <Icon name="close" size={18} color={t.palette.muted} />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  toast: {
    width: '100%',
    maxWidth: 560,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: p.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: p.border,
    paddingLeft: 12,
    paddingRight: 10,
    paddingVertical: 12,
    gap: 10,
    shadowColor: p.shadow,
    shadowOpacity: t.scheme === 'dark' ? 0.65 : 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  accent: { width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: p.mocha },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: font.sans, color: p.fg, fontWeight: '600', fontSize: 15, lineHeight: 20 },
  body: { fontFamily: font.sans, color: p.muted, fontSize: 13, lineHeight: 18, marginTop: 1 },
  view: { backgroundColor: p.mocha, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 7 },
  viewText: { fontFamily: font.sans, color: p.onMocha, fontWeight: '600', fontSize: 13 },
  close: { padding: 4 },
  };
});
