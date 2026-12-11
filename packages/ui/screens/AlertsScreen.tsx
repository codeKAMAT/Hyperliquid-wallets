import { Stack } from 'expo-router';
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAlertsInboxViewModel } from '@wallet-monitor/core/viewmodels/useAlertsViewModel';
import { Button, CenterMessage, Chevron, SideTag } from '../components';
import { confirmDestructive } from '../confirm';
import { useLayoutMode } from '../responsive';
import { makeStyles, useTheme } from '../ThemeProvider';
import { font, space } from '../theme';

export default function AlertsInbox() {
  const t = useTheme();
  const styles = useStyles();
  const vm = useAlertsInboxViewModel();
  const desktop = useLayoutMode() === 'desktop';
  // Error prevention: clearing can't be undone, so ask first.
  const clearInbox = async () => {
    const ok = await confirmDestructive({ title: 'Clear inbox?', message: `This deletes all ${vm.rows.length} alerts for ${vm.profileName}. It can't be undone.`, confirmLabel: 'Clear' });
    if (ok) vm.clear();
  };
  const insets = useSafeAreaInsets();
  const empty = vm.rows.length === 0;

  const list = (
    <FlatList
      data={vm.rows}
      keyExtractor={(a) => a.id}
      contentContainerStyle={{ paddingBottom: desktop ? 0 : insets.bottom + 16, flexGrow: empty ? 1 : undefined }}
      ListHeaderComponent={
        empty ? undefined : (
          <View style={[styles.hintRow, desktop && styles.hintRowDesktop]}>
            <Text style={styles.hint}>Tap an alert to open that wallet&apos;s trades.</Text>
            {desktop ? <Text style={t.type.small}>{vm.rows.length} total</Text> : null}
          </View>
        )
      }
      renderItem={({ item }) => (
        <Pressable
          onPress={() => vm.open(item)}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            styles.row,
            desktop && styles.rowDesktop,
            (pressed || hovered) && { backgroundColor: t.palette.board },
          ]}
          accessibilityRole="button"
          accessibilityLabel={item.accessibilityLabel}
        >
          <View style={[styles.dot, !item.read && styles.dotUnread]} />
          {desktop ? (
            <View style={styles.sideTagWrap}>
              <SideTag side={item.side} />
            </View>
          ) : (
            <View style={[styles.sideBar, { backgroundColor: item.side === 'B' ? t.palette.up : t.palette.down }]} />
          )}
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
          <View style={[styles.footer, desktop && styles.footerDesktop]}>
            <Text style={t.type.small}>Keeps the latest 100 alerts for {vm.profileName}.</Text>
            <Button title="Clear inbox" kind="danger" onPress={clearInbox} />
          </View>
        )
      }
    />
  );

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
      {desktop ? (
        <View style={styles.desktopWrap}>
          <View style={[styles.desktopCard, empty && styles.desktopCardEmpty]}>{list}</View>
        </View>
      ) : (
        list
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    headerLink: { fontFamily: font.sans, color: p.fg, fontSize: 15, fontWeight: '500', paddingHorizontal: 4 },
    desktopWrap: { flex: 1, padding: space.xl, maxWidth: 1080, width: '100%', alignSelf: 'center', minHeight: 0 },
    desktopCard: { ...t.common.panel, flexShrink: 1, maxHeight: '100%', overflow: 'hidden' },
    desktopCardEmpty: { minHeight: 320, justifyContent: 'center' },
    hintRow: { paddingHorizontal: space.lg, paddingVertical: 10 },
    hintRowDesktop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: space.xl,
      paddingVertical: 14,
      backgroundColor: p.board,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.border,
    },
    hint: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: p.muted },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingRight: space.lg,
      paddingVertical: space.md,
      backgroundColor: p.bg,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.line,
    },
    rowDesktop: { paddingHorizontal: space.xl, paddingVertical: 14, backgroundColor: p.surface, gap: space.md },
    dot: { width: 8, height: 8, borderRadius: 4, marginLeft: 6, marginRight: 4 },
    dotUnread: { backgroundColor: p.mocha },
    sideBar: { width: 3, alignSelf: 'stretch', borderRadius: 2, marginRight: space.md },
    sideTagWrap: { marginRight: 2 },
    main: { flex: 1, minWidth: 0, gap: 2, marginRight: space.sm },
    line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    grow: { flex: 1 },
    title: { flex: 1, fontFamily: font.sans, fontSize: 15, lineHeight: 20, fontWeight: '400', color: p.fg2 },
    unread: { fontWeight: '600', color: p.fg },
    matched: { color: p.muted },
    footer: { padding: space.lg, gap: space.md, alignItems: 'center' },
    footerDesktop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: space.xl,
      paddingVertical: space.md,
      backgroundColor: p.board,
    },
  };
});
