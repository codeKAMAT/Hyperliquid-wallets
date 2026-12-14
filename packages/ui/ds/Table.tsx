import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Icon } from '../components';
import { makeStyles, useTheme } from '../ThemeProvider';
import { type Breakpoint, useBreakpoint } from '../responsive';
import { font, space } from '../theme';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

export interface Column<T> {
  readonly key: string;
  readonly header: string;
  /** Fixed width in px, or a flex weight (default 1). */
  readonly width?: number;
  readonly flex?: number;
  readonly align?: 'left' | 'right' | 'center';
  /** Hide the column below this breakpoint (progressive disclosure on phones). */
  readonly hideBelow?: Breakpoint;
  readonly sortable?: boolean;
  readonly render: (row: T, index: number) => React.ReactNode;
}

export interface SortState {
  readonly key: string;
  readonly dir: 'asc' | 'desc';
}

const ORDER: Breakpoint[] = ['xs', 'sm', 'md', 'lg', 'xl'];

/**
 * Data table built from flex rows. Numbers right-aligned in a monospace face so digits line up;
 * secondary columns drop away on narrow screens instead of forcing a horizontal scroll.
 */
export function DataTable<T>({
  columns,
  rows,
  keyOf,
  onRowPress,
  rowLabel,
  sort,
  onSort,
  empty,
  dense,
  maxRows,
}: {
  columns: readonly Column<T>[];
  rows: readonly T[];
  keyOf: (row: T) => string;
  onRowPress?: (row: T) => void;
  rowLabel?: (row: T) => string;
  sort?: SortState;
  onSort?: (key: string) => void;
  empty?: React.ReactNode;
  dense?: boolean;
  maxRows?: number;
}) {
  const t = useTheme();
  const styles = useStyles();
  const { bp } = useBreakpoint();
  const visible = columns.filter((c) => !c.hideBelow || ORDER.indexOf(bp) >= ORDER.indexOf(c.hideBelow));
  const cell = (c: Column<T>): ViewStyle => ({
    width: c.width,
    flex: c.width ? undefined : (c.flex ?? 1),
    minWidth: 0,
    alignItems: c.align === 'right' ? 'flex-end' : c.align === 'center' ? 'center' : 'flex-start',
  });
  const shown = maxRows ? rows.slice(0, maxRows) : rows;
  return (
    <View accessibilityRole="list">
      <View style={styles.head}>
        {visible.map((c) => {
          const active = sort?.key === c.key;
          const content = (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Text style={[styles.th, active && { color: t.palette.fg }]} numberOfLines={1}>
                {c.header}
              </Text>
              {active ? <Icon name={sort.dir === 'desc' ? 'arrowDown' : 'arrowUp'} size={12} color={t.palette.fg} /> : null}
            </View>
          );
          return c.sortable && onSort ? (
            <Pressable key={c.key} onPress={() => onSort(c.key)} style={cell(c)} accessibilityRole="button" accessibilityLabel={`Sort by ${c.header}`}>
              {content}
            </Pressable>
          ) : (
            <View key={c.key} style={cell(c)}>
              {content}
            </View>
          );
        })}
      </View>
      {shown.length === 0 ? (
        <View style={{ padding: space.xl }}>{empty}</View>
      ) : (
        shown.map((row, i) => {
          const inner = visible.map((c) => (
            <View key={c.key} style={cell(c)}>
              {c.render(row, i)}
            </View>
          ));
          const rowStyle = [styles.row, dense && { minHeight: 40, paddingVertical: 6 }, i === shown.length - 1 && { borderBottomWidth: 0 }];
          return onRowPress ? (
            <Pressable
              key={keyOf(row)}
              onPress={() => onRowPress(row)}
              accessibilityRole="button"
              accessibilityLabel={rowLabel?.(row)}
              style={({ hovered, focused }: PressState) => [rowStyle, hovered && { backgroundColor: t.palette.board }, focused && styles.focus]}
            >
              {inner}
            </Pressable>
          ) : (
            <View key={keyOf(row)} style={rowStyle}>
              {inner}
            </View>
          );
        })
      )}
    </View>
  );
}

/** Standard table cell text. */
export function Cell({ children, mono, strong, muted, align, color }: { children: React.ReactNode; mono?: boolean; strong?: boolean; muted?: boolean; align?: 'left' | 'right'; color?: string }) {
  const t = useTheme();
  return (
    <Text
      numberOfLines={1}
      style={{
        fontFamily: mono ? font.mono : font.sans,
        fontSize: 13,
        lineHeight: 18,
        color: color ?? (muted ? t.palette.muted : strong ? t.palette.fg : t.palette.fg2),
        fontWeight: strong ? '600' : '400',
        textAlign: align,
        fontVariant: mono ? ['tabular-nums'] : undefined,
      }}
    >
      {children}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingHorizontal: space.xl,
    height: 36,
    backgroundColor: t.palette.board,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: t.palette.border,
  },
  th: { ...t.type.section, fontSize: 10.5 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingHorizontal: space.xl,
    minHeight: 52,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: t.palette.line,
  },
  focus: { outlineColor: t.palette.brand, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: -2 },
}));
