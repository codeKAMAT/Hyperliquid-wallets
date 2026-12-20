import { Icon, type IconName } from '@wallet-monitor/ui/components';
import { Button, type ButtonProps } from '@wallet-monitor/ui/ds/Button';
import { useBreakpoint } from '@wallet-monitor/ui/responsive';
import { useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { radius, space } from '@wallet-monitor/ui/theme';
import type { Href } from 'expo-router';
import React, { useEffect } from 'react';
import { Platform, ScrollView, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { BRAND_NAME } from '@wallet-monitor/ui/ds/Logo';
import { PressableLink } from '@wallet-monitor/ui/ds/PressableLink';
import { SpotlightSurface, staggerStyle, wakeTag } from '@wallet-monitor/ui/motion';

/** Sets the browser tab title for a marketing page. */
export function usePageTitle(title: string) {
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.title = title ? `${title} · ${BRAND_NAME}` : `${BRAND_NAME}: follow the smart money on Hyperliquid`;
  }, [title]);
}

/** Horizontal page gutter by breakpoint. */
export function useGutter() {
  const { atLeast } = useBreakpoint();
  return atLeast('lg') ? 48 : atLeast('sm') ? 32 : 20;
}

/** A centred column with the site's max width. */
export function Container({ children, width = 1200, style }: { children: React.ReactNode; width?: number; style?: StyleProp<ViewStyle> }) {
  const gutter = useGutter();
  return <View style={[{ width: '100%', maxWidth: width + gutter * 2, alignSelf: 'center', paddingHorizontal: gutter }, style]}>{children}</View>;
}

/** Scroll body for a marketing page. The layout supplies header and footer around it. */
export function SitePage({ children }: { children: React.ReactNode }) {
  return <View style={{ gap: 0 }}>{children}</View>;
}

/** A band of the page: eyebrow, headline, lede, then content. */
export function Section({
  eyebrow,
  title,
  lede,
  children,
  center,
  tinted,
  id,
  pad = 'lg',
}: {
  eyebrow?: string;
  title?: string;
  lede?: string;
  children?: React.ReactNode;
  center?: boolean;
  tinted?: boolean;
  id?: string;
  pad?: 'md' | 'lg';
}) {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const py = pad === 'lg' ? (atLeast('md') ? 104 : 64) : atLeast('md') ? 64 : 40;
  return (
    <View
      nativeID={id}
      style={[{ paddingVertical: py }, tinted && { backgroundColor: t.palette.surface, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border }]}
    >
      <Container style={{ gap: atLeast('md') ? 48 : 32 }}>
        {eyebrow || title || lede ? (
          <View style={{ gap: space.md, maxWidth: 720, alignSelf: center ? 'center' : 'flex-start' }}>
            {eyebrow ? <Text style={[t.type.section, { color: t.palette.accentText, textAlign: center ? 'center' : 'left' }]}>{eyebrow}</Text> : null}
            {title ? (
              <Text style={[t.type.h1, atLeast('md') && { fontSize: 44, lineHeight: 50, letterSpacing: -0.9 }, { textAlign: center ? 'center' : 'left' }]} accessibilityRole="header">
                {title}
              </Text>
            ) : null}
            {lede ? <Text style={[t.type.lead, { textAlign: center ? 'center' : 'left' }]}>{lede}</Text> : null}
          </View>
        ) : null}
        {children}
      </Container>
    </View>
  );
}

/** Page hero for inner pages (pricing, docs, blog…). */
export function PageHero({ eyebrow, title, lede, actions, children }: { eyebrow?: string; title: string; lede?: string; actions?: ButtonProps[]; children?: React.ReactNode }) {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  return (
    <View style={{ paddingTop: atLeast('md') ? 96 : 56, paddingBottom: atLeast('md') ? 56 : 32 }}>
      <Container style={{ gap: space.lg }}>
        {eyebrow ? <Text style={[t.type.section, { color: t.palette.accentText }]}>{eyebrow}</Text> : null}
        <Text style={[t.type.display, !atLeast('md') && { fontSize: 38, lineHeight: 42, letterSpacing: -0.8 }, { maxWidth: 880 }]} accessibilityRole="header">
          {title}
        </Text>
        {lede ? <Text style={[t.type.lead, { maxWidth: 680, fontSize: atLeast('md') ? 20 : 17, lineHeight: atLeast('md') ? 30 : 26 }]}>{lede}</Text> : null}
        {actions?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.sm }}>
            {actions.map((a) => (
              <Button key={a.label} size="lg" {...a} />
            ))}
          </View>
        ) : null}
        {children}
      </Container>
    </View>
  );
}

/** Responsive grid: `cols` at lg, fewer below. */
export function Columns({ children, cols = 3, gap = 20 }: { children: React.ReactNode; cols?: number; gap?: number }) {
  const { atLeast } = useBreakpoint();
  const n = atLeast('lg') ? cols : atLeast('sm') ? Math.min(cols, 2) : 1;
  const items = React.Children.toArray(children);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap, marginRight: 0 }}>
      {items.map((c, i) => (
        <View key={i} style={{ flexBasis: n === 1 ? '100%' : `${100 / n - 2.5}%`, flexGrow: 1, minWidth: 0 }}>
          {c}
        </View>
      ))}
    </View>
  );
}

/** Icon + title + body tile with pointer-tracked spotlight and top bevel. */
export function FeatureTile({ icon, title, body, href, tag, index = 0 }: { icon: IconName; title: string; body: string; href?: string; tag?: string; index?: number }) {
  const t = useTheme();
  const inner = (
    <SpotlightSurface
      lift={!!href}
      style={[
        {
          flexGrow: 1,
          padding: space.xl,
          gap: space.md,
          borderRadius: radius.lg,
          backgroundColor: t.palette.surface,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: t.palette.border,
          overflow: 'hidden',
        },
        staggerStyle(index),
      ]}
    >
      <View {...wakeTag(href ? 'card-lift' : 'card')} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.palette.accentTint, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.line }}>
          <Icon name={icon} size={20} color={t.palette.accentText} />
        </View>
        {tag ? <Text style={[t.type.section, { fontSize: 10 }]}>{tag}</Text> : null}
      </View>
      <Text style={t.type.h3}>{title}</Text>
      <Text style={[t.type.body, { color: t.palette.muted }]}>{body}</Text>
    </SpotlightSurface>
  );
  if (!href) return inner;
  return (
    <PressableLink href={href as Href} style={() => ({ flexGrow: 1 })}>
      {inner}
    </PressableLink>
  );
}

/** Check-marked list item. */
export function Tick({ children, muted }: { children: React.ReactNode; muted?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <View style={{ marginTop: 2 }}>
        <Icon name="check" size={16} color={muted ? t.palette.faint : t.palette.upText} />
      </View>
      <Text style={[t.type.body, { flex: 1, color: muted ? t.palette.muted : t.palette.fg2 }]}>{children}</Text>
    </View>
  );
}

// ------------------------------------------------------------------ long-form content

export type Block =
  | { readonly h2: string }
  | { readonly h3: string }
  | { readonly p: string }
  | { readonly ul: readonly string[] }
  | { readonly ol: readonly string[] }
  | { readonly code: string; readonly lang?: string }
  | { readonly note: string; readonly tone?: 'idle' | 'warn' }
  | { readonly quote: string; readonly by?: string };

/** Renders article blocks with a readable measure (docs, blog, legal, case study). */
export function Prose({ blocks }: { blocks: readonly Block[] }) {
  const t = useTheme();
  const body = [t.type.body, { fontSize: 16, lineHeight: 27, color: t.palette.fg2 }];
  return (
    <View style={{ gap: space.lg, maxWidth: 720 }}>
      {blocks.map((b, i) => {
        if ('h2' in b)
          return (
            <Text key={i} style={[t.type.h2, { marginTop: space.lg }]} accessibilityRole="header">
              {b.h2}
            </Text>
          );
        if ('h3' in b)
          return (
            <Text key={i} style={[t.type.h3, { marginTop: space.sm }]} accessibilityRole="header">
              {b.h3}
            </Text>
          );
        if ('p' in b)
          return (
            <Text key={i} style={body}>
              {b.p}
            </Text>
          );
        if ('ul' in b || 'ol' in b) {
          const items = 'ul' in b ? b.ul : b.ol;
          return (
            <View key={i} style={{ gap: space.sm }}>
              {items.map((it, j) => (
                <View key={j} style={{ flexDirection: 'row', gap: 12 }}>
                  <Text style={[body, { color: t.palette.muted, width: 18 }]}>{'ul' in b ? '•' : `${j + 1}.`}</Text>
                  <Text style={[body, { flex: 1 }]}>{it}</Text>
                </View>
              ))}
            </View>
          );
        }
        if ('code' in b)
          return (
            <ScrollView key={i} horizontal style={{ borderRadius: radius.md, backgroundColor: t.palette.board, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border }} contentContainerStyle={{ padding: space.lg }}>
              <Text style={t.type.code} selectable>
                {b.code}
              </Text>
            </ScrollView>
          );
        if ('note' in b)
          return (
            <View key={i} style={{ flexDirection: 'row', gap: 12, padding: space.lg, borderRadius: radius.md, backgroundColor: b.tone === 'warn' ? t.palette.goldTint : t.palette.accentTint }}>
              <Icon name={b.tone === 'warn' ? 'warning' : 'info'} size={18} color={b.tone === 'warn' ? t.palette.gold : t.palette.accentText} />
              <Text style={[t.type.body, { flex: 1, color: t.palette.fg2 }]}>{b.note}</Text>
            </View>
          );
        return (
          <View key={i} style={{ borderLeftWidth: 3, borderLeftColor: t.palette.brand, paddingLeft: space.lg, gap: 6 }}>
            <Text style={[t.type.lead, { color: t.palette.fg }]}>{b.quote}</Text>
            {b.by ? <Text style={t.type.meta}>— {b.by}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}
