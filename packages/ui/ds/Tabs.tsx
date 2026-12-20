import React, { useState } from 'react';
import { type LayoutChangeEvent, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '../components';
import { wakeTag } from '../motion';
import { makeStyles, useTheme } from '../ThemeProvider';
import { font, radius, space } from '../theme';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };
type Rect = { x: number; w: number };

export interface TabItem<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly count?: number;
  readonly icon?: IconName;
}

/**
 * Underlined tabs for switching views of one object (wallet: Overview / Trades / Positions …).
 * A shared gliding underline slides between tabs on web; `trailing` puts an action at the end
 * of the bar on the same baseline rule.
 */
export function Tabs<T extends string>({ tabs, value, onChange, accessibilityLabel, trailing }: { tabs: readonly TabItem<T>[]; value: T; onChange: (v: T) => void; accessibilityLabel?: string; trailing?: React.ReactNode }) {
  const t = useTheme();
  const styles = useStyles();
  const [rects, setRects] = useState<Record<string, Rect>>({});
  const activeRect = rects[value];
  const measure = (key: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setRects((prev) => {
      const cur = prev[key];
      if (cur && Math.abs(cur.x - x) < 0.5 && Math.abs(cur.w - width) < 0.5) return prev;
      return { ...prev, [key]: { x, w: width } };
    });
  };
  return (
    <View style={styles.bar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail} contentContainerStyle={styles.row} accessibilityRole="tablist" accessibilityLabel={accessibilityLabel}>
        {activeRect ? (
          <View
            pointerEvents="none"
            aria-hidden
            {...wakeTag('pill-indicator')}
            style={[styles.tabIndicator, { width: activeRect.w, transform: [{ translateX: activeRect.x }] }]}
          />
        ) : null}
        {tabs.map((tab) => {
          const selected = tab.value === value;
          return (
            <Pressable
              key={tab.value}
              onLayout={measure(tab.value)}
              onPress={() => onChange(tab.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              style={({ hovered, focused }: PressState) => [
                styles.tab,
                selected && !activeRect && styles.tabSelected,
                hovered && !selected && !activeRect && { borderBottomColor: t.palette.border },
                focused && styles.focus,
              ]}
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
 * Compact pill switcher with a gliding active indicator for ranges and option sets (1D / 1W / 1M).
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
  const [rects, setRects] = useState<Record<string, Rect>>({});
  const activeRect = rects[value];
  const measure = (key: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setRects((prev) => {
      const cur = prev[key];
      if (cur && Math.abs(cur.x - x) < 0.5 && Math.abs(cur.w - width) < 0.5) return prev;
      return { ...prev, [key]: { x, w: width } };
    });
  };
  const board = (
    <View style={[styles.pills, full && styles.pillsFull]} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {activeRect ? (
        <View
          pointerEvents="none"
          aria-hidden
          {...wakeTag('pill-indicator')}
          style={[
            styles.pillSelected,
            styles.pillIndicator,
            size === 'sm' && styles.pillIndicatorSm,
            { width: activeRect.w, transform: [{ translateX: activeRect.x }] },
          ]}
        />
      ) : null}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onLayout={measure(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            style={({ hovered, focused }: PressState) => [
              styles.pill,
              size === 'sm' && styles.pillSm,
              full && styles.pillFull,
              selected && !activeRect && styles.pillSelected,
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
    row: { gap: space.xl, position: 'relative' },
    tab: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -StyleSheet.hairlineWidth },
    tabSelected: { borderBottomColor: p.brand },
    tabIndicator: { position: 'absolute', left: 0, bottom: 0, height: 2, backgroundColor: p.brand, borderRadius: 1 },
    text: { fontFamily: font.sans, fontSize: 14, fontWeight: '500', color: p.muted },
    count: { backgroundColor: p.board, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 1 },
    countText: { fontFamily: font.mono, fontSize: 11, color: p.muted },
    focus: { outlineColor: p.brand, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 },
    pills: { position: 'relative', flexDirection: 'row', backgroundColor: p.board, borderRadius: radius.md, padding: 3, alignSelf: 'flex-start' },
    pillsRail: { flexGrow: 0, flexShrink: 1, maxWidth: '100%' },
    pillsFull: { alignSelf: 'stretch' },
    pillFull: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
    pill: { height: 30, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 7, zIndex: 1 },
    pillSm: { height: 26, paddingHorizontal: 10, borderRadius: 6 },
    pillIndicator: { position: 'absolute', left: 0, top: 3, height: 30, borderRadius: 7 },
    pillIndicatorSm: { height: 26, borderRadius: 6 },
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
