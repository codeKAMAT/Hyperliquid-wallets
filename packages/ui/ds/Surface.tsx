import React from 'react';
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { makeStyles, useTheme } from '../ThemeProvider';
import { useBreakpoint } from '../responsive';
import { font, radius, space } from '../theme';

type Gap = keyof typeof space | number;
const gapOf = (g: Gap | undefined) => (g === undefined ? 0 : typeof g === 'number' ? g : space[g]);

/** Horizontal stack. `wrap` lets children flow onto new lines on narrow screens. */
export function Row({
  children,
  gap = 'sm',
  align = 'center',
  justify,
  wrap,
  style,
}: {
  children: React.ReactNode;
  gap?: Gap;
  align?: ViewStyle['alignItems'];
  justify?: ViewStyle['justifyContent'];
  wrap?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[{ flexDirection: 'row', alignItems: align, justifyContent: justify, gap: gapOf(gap), flexWrap: wrap ? 'wrap' : 'nowrap' }, style]}>{children}</View>;
}

/** Vertical stack. */
export function Col({ children, gap = 'sm', style, flex }: { children: React.ReactNode; gap?: Gap; style?: StyleProp<ViewStyle>; flex?: number }) {
  return <View style={[{ gap: gapOf(gap), flex, minWidth: flex ? 0 : undefined }, style]}>{children}</View>;
}

export function Spacer() {
  return <View style={{ flex: 1 }} />;
}

export function Divider({ vertical, style }: { vertical?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[vertical ? { width: StyleSheet.hairlineWidth, alignSelf: 'stretch' } : { height: StyleSheet.hairlineWidth }, { backgroundColor: t.palette.border }, style]} />;
}

/**
 * A responsive grid: `cols` columns at lg+, fewer as the window narrows (never more than the
 * content can hold). Children are equal-width cells.
 */
export function Grid({ children, cols = 3, gap = 'lg', min = 1 }: { children: React.ReactNode; cols?: number; gap?: Gap; min?: number }) {
  const { bp } = useBreakpoint();
  const n = bp === 'xs' ? min : bp === 'sm' ? Math.min(cols, Math.max(min, 2)) : bp === 'md' ? Math.min(cols, Math.max(min, 2)) : cols;
  const items = React.Children.toArray(children);
  const g = gapOf(gap);
  const rows: React.ReactNode[][] = [];
  for (let i = 0; i < items.length; i += n) rows.push(items.slice(i, i + n));
  return (
    <View style={{ gap: g }}>
      {rows.map((r, ri) => (
        <View key={ri} style={{ flexDirection: 'row', gap: g }}>
          {r.map((c, ci) => (
            <View key={ci} style={{ flex: 1, minWidth: 0 }}>
              {c}
            </View>
          ))}
          {r.length < n ? Array.from({ length: n - r.length }, (_, k) => <View key={`pad${k}`} style={{ flex: 1 }} />) : null}
        </View>
      ))}
    </View>
  );
}

/** The basic container. Header is optional; `padded={false}` for tables that run edge to edge. */
export function Card({
  title,
  subtitle,
  action,
  children,
  padded = true,
  style,
  footer,
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  footer?: React.ReactNode;
}) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <View style={[t.common.panel, styles.card, style]}>
      {title || action ? (
        <View style={styles.cardHeader}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            {title ? (
              <Text style={styles.cardTitle} accessibilityRole="header" numberOfLines={1}>
                {title}
              </Text>
            ) : null}
            {subtitle ? <Text style={t.type.meta}>{subtitle}</Text> : null}
          </View>
          {action}
        </View>
      ) : null}
      <View style={padded ? styles.cardBody : undefined}>{children}</View>
      {footer ? <View style={styles.cardFooter}>{footer}</View> : null}
    </View>
  );
}

/**
 * Page title block: optional eyebrow (breadcrumb), title, description and actions. Actions
 * drop under the title on narrow screens.
 */
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: React.ReactNode }) {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const wide = atLeast('md');
  return (
    <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'flex-end' : 'stretch', gap: space.lg, marginBottom: space.xl }}>
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        {eyebrow ? <Text style={t.type.section}>{eyebrow}</Text> : null}
        <Text style={[t.type.h2, { fontSize: wide ? 28 : 24, lineHeight: wide ? 34 : 30 }]} accessibilityRole="header">
          {title}
        </Text>
        {description ? <Text style={[t.type.meta, { fontSize: 14, lineHeight: 20, maxWidth: 680 }]}>{description}</Text> : null}
      </View>
      {actions ? <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>{actions}</View> : null}
    </View>
  );
}

/**
 * Settings-style section: explanation on the left, controls on the right (stacked on phones).
 * Users scan the left column to find the setting, then act on the right (F-pattern).
 */
export function FormSection({ title, description, children, last }: { title: string; description?: string; children: React.ReactNode; last?: boolean }) {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const wide = atLeast('lg');
  return (
    <View
      style={{
        flexDirection: wide ? 'row' : 'column',
        gap: wide ? space.xxl : space.md,
        paddingVertical: space.xl,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: t.palette.border,
      }}
    >
      <View style={{ width: wide ? 280 : undefined, gap: 4 }}>
        <Text style={t.type.title} accessibilityRole="header">
          {title}
        </Text>
        {description ? <Text style={t.type.meta}>{description}</Text> : null}
      </View>
      <View style={{ flex: wide ? 1 : undefined, minWidth: 0, gap: space.lg }}>{children}</View>
    </View>
  );
}

/** A label/value pair in a definition list (invoice details, wallet facts). */
export function KeyValue({ label, value, mono, children }: { label: string; value?: string; mono?: boolean; children?: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg, paddingVertical: 9 }}>
      <Text style={t.type.meta}>{label}</Text>
      {children ?? (
        <Text style={[mono ? t.type.figureMeta : t.type.label, { color: t.palette.fg, fontSize: 13, textAlign: 'right', flexShrink: 1 }]} selectable numberOfLines={2}>
          {value}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { overflow: 'hidden' },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    paddingBottom: space.md,
  },
  cardTitle: { fontFamily: font.sans, fontSize: 15, lineHeight: 20, fontWeight: '600', color: t.palette.fg },
  cardBody: { paddingHorizontal: space.xl, paddingBottom: space.xl, paddingTop: space.xs },
  cardFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: t.palette.border,
    backgroundColor: t.palette.board,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
}));
