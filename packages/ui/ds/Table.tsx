import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Icon } from '../components';
import { makeStyles, useTheme } from '../ThemeProvider';
import { type Breakpoint, useBreakpoint } from '../responsive';
import { font, space } from '../theme';
import { Skeleton } from './Feedback';
import { VisuallyHidden } from './VisuallyHidden';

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
  /**
   * The cell holds its own control (button, switch, menu). In a pressable row it renders beside
   * the row's press target rather than inside it, so controls are never nested inside a button.
   * Put interactive columns last.
   */
  readonly interactive?: boolean;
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
  loading,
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
  /**
   * First load: placeholder rows in the table's own columns (header kept), so the layout is the
   * one the data will fill. A number sets how many. Ignored once rows exist, so a refetch keeps
   * showing the previous data rather than blinking back to placeholders.
   */
  loading?: boolean | number;
}) {
  const t = useTheme();
  const styles = useStyles();
  const { bp, atLeast } = useBreakpoint();
  const padX = atLeast('sm') ? space.xl : space.lg;
  const colGap = atLeast('sm') ? space.lg : space.md;
  const visible = columns.filter((c) => !c.hideBelow || ORDER.indexOf(bp) >= ORDER.indexOf(c.hideBelow));
  const cell = (c: Column<T>): ViewStyle => ({
    width: c.width,
    flex: c.width ? undefined : (c.flex ?? 1),
    minWidth: 0,
    alignItems: c.align === 'right' ? 'flex-end' : c.align === 'center' ? 'center' : 'flex-start',
  });
  const shown = maxRows ? rows.slice(0, maxRows) : rows;
  const dataCols = visible.filter((c) => !c.interactive);
  const actionCols = visible.filter((c) => c.interactive);
  return (
    <View>
      <View style={[styles.head, { paddingHorizontal: padX, gap: colGap }]}>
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
      {shown.length === 0 && loading ? (
        <View accessibilityRole="progressbar" accessibilityLabel="Loading">
          {Array.from({ length: typeof loading === 'number' ? loading : 6 }, (_, i) => (
            <View key={i} style={[styles.row, { paddingHorizontal: padX, gap: colGap }, dense && styles.rowDense]}>
              {visible.map((c, ci) => (
                <View key={c.key} style={cell(c)}>
                  {/* Widths vary by row and column, so the placeholder reads as text rather than as a grid of bars. */}
                  <Skeleton w={`${45 + ((i * 7 + ci * 13) % 40)}%`} h={12} r={4} />
                </View>
              ))}
            </View>
          ))}
        </View>
      ) : shown.length === 0 ? (
        <View style={{ padding: padX }}>{empty}</View>
      ) : (
        <View role="list">
          {shown.map((row, i) => {
            // A pressable row with a rowLabel speaks that one sentence; its data cells are hidden from AT.
            const spoken = !!onRowPress && !!rowLabel;
            const cellsOf = (cols: readonly Column<T>[], hide: boolean) =>
              cols.map((c) => (
                <View key={c.key} style={cell(c)} aria-hidden={hide}>
                  {c.render(row, i)}
                </View>
              ));
            const rowStyle = [styles.row, { paddingHorizontal: padX, gap: colGap }, dense && styles.rowDense, i === shown.length - 1 && { borderBottomWidth: 0 }];
            let body: React.ReactNode;
            if (!onRowPress) {
              body = <View style={rowStyle}>{cellsOf(visible, false)}</View>;
            } else {
              const split = actionCols.length > 0;
              const target = (
                <Pressable
                  onPress={() => onRowPress(row)}
                  accessibilityRole="button"
                  style={({ hovered, focused }: PressState) => [
                    split ? [styles.rowTarget, { paddingLeft: padX, gap: colGap }, dense && styles.rowDense] : rowStyle,
                    hovered && { backgroundColor: t.palette.board },
                    focused && styles.focus,
                  ]}
                >
                  {spoken ? <VisuallyHidden>{rowLabel(row)}</VisuallyHidden> : null}
                  {cellsOf(split ? dataCols : visible, spoken)}
                </Pressable>
              );
              body = split ? (
                <View style={[rowStyle, styles.rowSplit]}>
                  {target}
                  <View style={[styles.rowActions, { paddingRight: padX, gap: colGap }]}>{cellsOf(actionCols, false)}</View>
                </View>
              ) : (
                target
              );
            }
            return (
              <View key={keyOf(row)} role="listitem">
                {body}
              </View>
            );
          })}
        </View>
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
        flexShrink: 1,
        maxWidth: '100%',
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
  rowDense: { minHeight: 40, paddingVertical: 6 },
  // Pressable row with control cells: the press target and the controls are siblings.
  rowSplit: { paddingHorizontal: 0, paddingVertical: 0, alignItems: 'stretch' },
  rowTarget: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingLeft: space.xl, paddingVertical: 8, minHeight: 52 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingRight: space.xl },
  focus: { outlineColor: t.palette.brand, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: -2 },
}));
