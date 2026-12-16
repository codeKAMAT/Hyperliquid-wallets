import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '../components';
import { makeStyles, useTheme } from '../ThemeProvider';
import { font, radius, space } from '../theme';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

export interface TabItem<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly count?: number;
  readonly icon?: IconName;
}

/**
 * Underlined tabs for switching views of one object (wallet: Overview / Trades / Positions …).
 * `trailing` puts an action for the current tab ("Close all") at the end of the bar, on the same
 * baseline rule, so the underline runs the full width instead of stopping short of the button.
 */
export function Tabs<T extends string>({ tabs, value, onChange, accessibilityLabel, trailing }: { tabs: readonly TabItem<T>[]; value: T; onChange: (v: T) => void; accessibilityLabel?: string; trailing?: React.ReactNode }) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.bar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail} contentContainerStyle={styles.row} accessibilityRole="tablist" accessibilityLabel={accessibilityLabel}>
        {tabs.map((tab) => {
          const selected = tab.value === value;
          return (
            <Pressable
              key={tab.value}
              onPress={() => onChange(tab.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              style={({ hovered, focused }: PressState) => [styles.tab, selected && styles.tabSelected, hovered && !selected && { borderBottomColor: t.palette.border }, focused && styles.focus]}
            >
              {tab.icon ? <Icon name={tab.icon} size={16} color={selected ? t.palette.fg : t.palette.muted} /> : null}
              <Text style={[styles.text, selected && { color: t.palette.fg }]}>{tab.label}</Text>
              {tab.count !== undefined ? (
                <View style={[styles.count, selected && { backgroundColor: t.palette.accentTint }]}>
                  <Text style={[styles.countText, selected && { color: t.palette.accentText }]}>{tab.count}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
  );
}

/**
 * Compact pill switcher for ranges and small option sets (1D / 1W / 1M). `scrollable` puts a
 * longer set (five wallets) on a horizontal rail, so it scrolls on a phone instead of overflowing
 * its card; every option stays visible rather than folding into a menu. Heights are fixed, not
 * left to font metrics: sm is 32 and md is 36, so a row of filters lines up with an sm TextField
 * and sm Buttons. `full` shares the width equally, for a control that spans a form column (the
 * ticket's leverage) and should line up with the full-width rows above and below it.
 */
export function Pills<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  size = 'md',
  scrollable = false,
  full = false,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel?: string;
  size?: 'sm' | 'md';
  scrollable?: boolean;
  full?: boolean;
}) {
  const t = useTheme();
  const styles = useStyles();
  const board = (
    <View style={[styles.pills, full && styles.pillsFull]} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            style={({ hovered, focused }: PressState) => [
              styles.pill,
              size === 'sm' && styles.pillSm,
              full && styles.pillFull,
              selected && styles.pillSelected,
              hovered && !selected && { backgroundColor: t.palette.raised },
              focused && styles.focus,
            ]}
          >
            <Text style={[styles.pillText, size === 'sm' && styles.pillTextSm, selected && { color: t.palette.fg }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  return scrollable && !full ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillsRail}>
      {board}
    </ScrollView>
  ) : (
    board
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    bar: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border },
    rail: { flex: 1, minWidth: 0 },
    trailing: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    row: { gap: space.xl },
    tab: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -StyleSheet.hairlineWidth },
    tabSelected: { borderBottomColor: p.brand },
    text: { fontFamily: font.sans, fontSize: 14, fontWeight: '500', color: p.muted },
    count: { backgroundColor: p.board, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 1 },
    countText: { fontFamily: font.mono, fontSize: 11, color: p.muted },
    focus: { outlineColor: p.brand, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 },
    pills: { flexDirection: 'row', backgroundColor: p.board, borderRadius: radius.md, padding: 3, alignSelf: 'flex-start' },
    pillsRail: { flexGrow: 0, flexShrink: 1, maxWidth: '100%' },
    pillsFull: { alignSelf: 'stretch' },
    pillFull: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
    pill: { height: 30, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 7 },
    pillSm: { height: 26, paddingHorizontal: 10, borderRadius: 6 },
    pillSelected: {
      backgroundColor: t.scheme === 'dark' ? p.raised : p.surface,
      shadowColor: p.shadow,
      shadowOpacity: t.scheme === 'dark' ? 0 : 0.08,
      shadowRadius: 2,
      shadowOffset: { width: 0, height: 1 },
    },
    pillText: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, fontWeight: '500', color: p.muted },
    pillTextSm: { fontSize: 12.5, lineHeight: 16 },
  };
});
