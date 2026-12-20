import React from 'react';
import { Platform, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { SpotlightSurface, staggerStyle, wakeTag } from '../motion';
import { makeStyles, useTheme } from '../ThemeProvider';
import { type Breakpoint, useBreakpoint } from '../responsive';
import { font, radius, space } from '../theme';

type Gap = keyof typeof space | number;

/**
 * True inside a cell of a row of cards (Grid, Split). A Card there grows to the row's height, so
 * neighbours share top and bottom edges whatever their content (Law of Common Region).
 */
export const CardFill = React.createContext(false);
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
export function Grid({ children, cols = 3, gap = 'lg', min = 1, stagger }: { children: React.ReactNode; cols?: number; gap?: Gap; min?: number; stagger?: boolean }) {
  const { bp } = useBreakpoint();
  const n = bp === 'xs' ? min : bp === 'sm' ? Math.min(cols, Math.max(min, 2)) : bp === 'md' ? Math.min(cols, Math.max(min, 2)) : cols;
  const items = React.Children.toArray(children);
  const g = bp === 'xs' && n >= 2 && gap === 'lg' ? space.md : gapOf(gap);
  const rows: React.ReactNode[][] = [];
  for (let i = 0; i < items.length; i += n) rows.push(items.slice(i, i + n));
  return (
    <View style={{ gap: g }}>
      {rows.map((r, ri) => (
        <View key={ri} style={{ flexDirection: 'row', gap: g }}>
          {r.map((c, ci) => (
            <View key={ci} style={[{ flex: 1, minWidth: 0 }, stagger ? staggerStyle(ri * n + ci) : null]}>
              <CardFill.Provider value>{c}</CardFill.Provider>
            </View>
          ))}
          {r.length < n ? Array.from({ length: n - r.length }, (_, k) => <View key={`pad${k}`} style={{ flex: 1 }} />) : null}
        </View>
      ))}
    </View>
  );
}

/**
 * Two columns from `at` up (lg by default), stacked below it. Each column tells its Card to
 * fill the row's height, so neighbours line up whatever their content.
 */
export function Split({ children, ratio = [2, 1], at = 'lg' }: { children: [React.ReactNode, React.ReactNode]; ratio?: [number, number]; at?: Breakpoint }) {
  const { atLeast } = useBreakpoint();
  if (!atLeast(at)) return <View style={{ gap: 20 }}>{children}</View>;
  return (
    <View style={{ flexDirection: 'row', gap: 20, alignItems: 'stretch' }}>
      <View style={{ flex: ratio[0], minWidth: 0 }}>
        <CardFill.Provider value>{children[0]}</CardFill.Provider>
      </View>
      <View style={{ flex: ratio[1], minWidth: 0 }}>
        <CardFill.Provider value>{children[1]}</CardFill.Provider>
      </View>
    </View>
  );
}

/**
 * The basic container. Header is optional; `padded={false}` for tables that run edge to edge.
 * On the web it carries a subtle specular top bevel and cursor-tracking border spotlight.
 */
export function Card({
  title,
  subtitle,
  action,
  children,
  padded = true,
  style,
  footer,
  spotlight = true,
  lift = false,
  tone = 'default',
  stagger,
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  footer?: React.ReactNode;
  spotlight?: boolean;
  lift?: boolean;
  tone?: 'default' | 'brand' | 'up' | 'down' | 'gold';
  stagger?: number;
}) {
  const t = useTheme();
  const styles = useStyles();
  const { atLeast } = useBreakpoint();
  const pad = atLeast('sm') ? space.xl : space.lg;
  const fill = React.useContext(CardFill);
  const header = !!(title || action);
  const accent =
    tone === 'brand'
      ? t.palette.brand
      : tone === 'up'
        ? t.palette.up
        : tone === 'down'
          ? t.palette.down
          : tone === 'gold'
            ? t.palette.gold
            : null;
  const cardBody = (
    <SpotlightSurface
      spotlight={spotlight}
      lift={lift}
      tag={lift ? 'card-lift' : 'card'}
      style={[t.common.panel, styles.card, fill && styles.fill, stagger !== undefined && staggerStyle(stagger), style]}
    >
      <View {...wakeTag('card')} style={[StyleSheet.absoluteFill, { borderRadius: radius.lg }]} pointerEvents="none" aria-hidden />
      {accent ? (
        <View
          pointerEvents="none"
          aria-hidden
          style={[
            styles.topAccent,
            { backgroundColor: accent },
            Platform.OS === 'web' ? ({ backgroundImage: `linear-gradient(90deg, transparent, ${accent}, transparent)` } as unknown as ViewStyle) : null,
          ]}
        />
      ) : null}
      {header ? (
        <View style={[styles.cardHeader, { paddingHorizontal: pad }]}>
          <View style={{ flexGrow: 1, flexShrink: 1, minWidth: action ? 150 : 0, gap: 2 }}>
            {title ? (
              <Text style={styles.cardTitle} accessibilityRole="header" numberOfLines={2}>
                {title}
              </Text>
            ) : null}
            {subtitle ? <Text style={t.type.meta}>{subtitle}</Text> : null}
          </View>
          {action ? <View style={{ flexShrink: 0, maxWidth: '100%' }}>{action}</View> : null}
        </View>
      ) : null}
      <View style={[styles.body, padded && [styles.cardBody, { paddingHorizontal: pad, paddingBottom: pad }], padded && !header && { paddingTop: pad === space.lg ? 16 : 20 }]}>
        <CardFill.Provider value={false}>{children}</CardFill.Provider>
      </View>
      {footer ? <View style={[styles.cardFooter, { paddingHorizontal: pad }]}>{footer}</View> : null}
    </SpotlightSurface>
  );
  return cardBody;
}

/**
 * Page title block: optional eyebrow (breadcrumb), title, description and actions. Actions
 * drop under the title on narrow screens.
 */
/** The children of a fragment (`<>…</>`), or the node itself: header actions arrive as either. */
function flatten(node: React.ReactNode): React.ReactNode {
  return React.isValidElement<{ children?: React.ReactNode }>(node) && node.type === React.Fragment ? node.props.children : node;
}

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
      {actions ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
          {/* Buttons and badges pin themselves to flex-start so they never stretch in a column;
              in this row that means "top". A plain cell per action lets the row centre them, so a
              badge sits on the buttons' midline. */}
          {React.Children.map(flatten(actions), (a) => (a == null || a === false ? null : <View>{a}</View>))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Settings-style section: explanation on the left, controls on the right (stacked on phones).
 * Users scan the left column to find the setting, then act on the right (F-pattern).
 */
export function FormSection({ title, description, children, first, last }: { title: string; description?: string; children: React.ReactNode; first?: boolean; last?: boolean }) {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const wide = atLeast('lg');
  return (
    <View
      style={{
        flexDirection: wide ? 'row' : 'column',
        gap: wide ? space.xxl : space.md,
        // Sections live in a padded Card: the card supplies the outer edges.
        paddingTop: first ? 0 : space.xl,
        paddingBottom: last ? 0 : space.xl,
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
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.lg, rowGap: 4, paddingVertical: 9 }}>
      <Text style={[t.type.meta, { flexShrink: 0 }]}>{label}</Text>
      {children ?? (
        <Text
          style={[
            mono ? t.type.figureMeta : t.type.label,
            { color: t.palette.fg, fontSize: 13, textAlign: 'right', flexShrink: 1, minWidth: 0, maxWidth: '100%' },
            Platform.OS === 'web' ? ({ overflowWrap: 'anywhere' } as unknown as ViewStyle) : null,
          ]}
          selectable
          numberOfLines={2}
        >
          {value}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { overflow: 'hidden' },
  topAccent: { position: 'absolute', top: 0, left: 0, right: 0, height: 2, opacity: 0.9 },
  fill: { flexGrow: 1 },
  cardHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.md,
    rowGap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: 20,
    paddingBottom: space.md,
  },
  cardTitle: { fontFamily: font.sans, fontSize: 15, lineHeight: 20, fontWeight: '600', color: t.palette.fg },
  body: { flexGrow: 1 },
  cardBody: { paddingHorizontal: space.xl, paddingBottom: space.xl, paddingTop: space.xs },
  cardBodyAlone: { paddingTop: 20 },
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
