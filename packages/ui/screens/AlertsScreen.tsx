import { Stack } from 'expo-router';
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, CenterMessage, Chevron } from '../components';
import { confirmDestructive } from '../confirm';
import { makeStyles, useTheme } from '../ThemeProvider';
import { font, space } from '../theme';
import { useAlertsInboxViewModel } from '@wallet-monitor/core/viewmodels/useAlertsViewModel';

export default function AlertsInbox() {
  const t = useTheme();
  const styles = useStyles();
  const vm = useAlertsInboxViewModel();
  // Error prevention: clearing can't be undone, so ask first.
  const clearInbox = async () => {
    const ok = await confirmDestructive({ title: 'Clear inbox?', message: `This deletes all ${vm.rows.length} alerts for ${vm.profileName}. It can't be undone.`, confirmLabel: 'Clear' });
    if (ok) vm.clear();
  };
  const insets = useSafeAreaInsets();
  const empty = vm.rows.length === 0;

  return (
    <View style={t.common.screen}>
      <Stack.Screen
        options={{
          title: vm.title,
          headerRight: () =>
            vm.unread > 0 ? (
              <Pressable onPress={vm.markAllRead} hitSlop={8} accessibilityRole="button">
                <Text style={styles.headerLink}>Mark all read</Text>
              </Pressable>
            ) : null,
        }}
      />
      <FlatList
        data={vm.rows}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{ paddingBottom: insets.bottom + 16, flexGrow: empty ? 1 : undefined }}
        ListHeaderComponent={empty ? undefined : <Text style={styles.hint}>Tap an alert to open that wallet&apos;s trades.</Text>}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => vm.open(item)}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: t.palette.surface }]}
            accessibilityRole="button"
            accessibilityLabel={item.accessibilityLabel}
          >
            <View style={[styles.dot, !item.read && styles.dotUnread]} />
            <View style={[styles.sideBar, { backgroundColor: item.side === 'B' ? t.palette.up : t.palette.down }]} />
            <View style={styles.main}>
              <View style={styles.line}>
                <Text style={[styles.title, !item.read && styles.unread]} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={[t.type.figure, !item.read && styles.unread]}>{item.amount}</Text>
              </View>
              <View style={styles.line}>
                <Text style={[t.type.meta, styles.grow]} numberOfLines={1}>
                  {item.detail}
                </Text>
                <Text style={t.type.figureMeta}>{item.ago}</Text>
              </View>
              <Text style={[t.type.small, styles.matched]} numberOfLines={1}>
                {item.matched}
              </Text>
            </View>
            <Chevron />
          </Pressable>
        )}
        ListEmptyComponent={
          <CenterMessage title="No alerts yet" body="Open a wallet from the watchlist and tap “Set alert”. Large trades that match will show up here." />
        }
        ListFooterComponent={
          empty ? undefined : (
            <View style={styles.footer}>
              <Text style={t.type.small}>Keeps the latest 100 alerts for {vm.profileName}.</Text>
              <Button title="Clear inbox" kind="danger" onPress={clearInbox} />
            </View>
          )
        }
      />
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
  headerLink: { fontFamily: font.sans, color: p.fg, fontSize: 15, fontWeight: '500', paddingHorizontal: 4 },
  hint: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: p.muted, paddingHorizontal: space.lg, paddingVertical: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: space.lg,
    paddingVertical: space.md,
    backgroundColor: p.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.border,
  },
  dot: { width: 8, height: 8, borderRadius: 4, marginLeft: 6, marginRight: 4 },
  dotUnread: { backgroundColor: p.fg },
  sideBar: { width: 3, alignSelf: 'stretch', borderRadius: 2, marginRight: space.md },
  main: { flex: 1, minWidth: 0, gap: 2, marginRight: space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
  title: { flex: 1, fontFamily: font.sans, fontSize: 15, lineHeight: 20, fontWeight: '400', color: p.fg2 },
  unread: { fontWeight: '600', color: p.fg },
  matched: { color: p.muted },
  footer: { padding: space.lg, gap: space.md, alignItems: 'center' },
  };
});
