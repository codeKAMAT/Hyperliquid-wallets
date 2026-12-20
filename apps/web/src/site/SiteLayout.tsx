import { useAuth } from '@wallet-monitor/core/state/SessionProvider';
import { Icon } from '@wallet-monitor/ui/components';
import { Button } from '@wallet-monitor/ui/ds/Button';
import { BRAND_TAGLINE, Logo } from '@wallet-monitor/ui/ds/Logo';
import { useBreakpoint } from '@wallet-monitor/ui/responsive';
import { makeStyles, useAppearance, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { radius, space } from '@wallet-monitor/ui/theme';
import { PressableLink } from '@wallet-monitor/ui/ds/PressableLink';
import { type Href, Link, usePathname } from 'expo-router';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Container } from './ui';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

const LINKS = [
  { label: 'Product', href: '/features' },
  { label: 'Trade', href: '/trade' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'Docs', href: '/docs' },
  { label: 'Changelog', href: '/changelog' },
  { label: 'Blog', href: '/blog' },
] as const;

const FOOTER = [
  { title: 'Product', links: [['Features', '/features'], ['Trade and copy', '/trade'], ['Pricing', '/pricing'], ['Changelog', '/changelog'], ['Status', '/status'], ['Security', '/security']] },
  { title: 'Resources', links: [['Docs', '/docs'], ['API', '/docs/api'], ['Blog', '/blog'], ['Design system', '/design-system'], ['Case study', '/case-study']] },
  { title: 'Company', links: [['About', '/about'], ['Careers', '/careers'], ['Contact', '/contact']] },
  { title: 'Legal', links: [['Terms', '/legal/terms'], ['Privacy', '/legal/privacy'], ['Cookies', '/legal/cookies'], ['Acceptable use', '/legal/acceptable-use']] },
] as const;

/** Marketing chrome: sticky header, scrolling body, footer. */
export function SiteLayout({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.page}>
      <Header />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ flexGrow: 1 }}>{children}</View>
        <Footer />
      </ScrollView>
    </View>
  );
}

function Header() {
  const t = useTheme();
  const styles = useStyles();
  const pathname = usePathname();
  const appearance = useAppearance();
  const { auth } = useAuth();
  const { atLeast } = useBreakpoint();
  const [menuAt, setMenuAt] = useState<string | null>(null);
  const menu = menuAt === pathname;
  const signedIn = auth.status === 'signedIn';
  const nextScheme = t.scheme === 'dark' ? 'light' : 'dark';

  return (
    <View style={styles.header}>
      <Container style={[styles.headerRow, !atLeast('lg') && { gap: space.md }]}>
        <PressableLink href="/" accessibilityLabel="Wake home" style={() => ({ flexShrink: 0 })}>
          <Logo size={26} />
        </PressableLink>
        {atLeast('md') ? (
          <View style={styles.links} accessibilityRole="navigation" accessibilityLabel="Primary">
            {LINKS.map((l) => {
              const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
              return (
                <PressableLink key={l.href} href={l.href} accessibilityRole="link" style={({ hovered }: PressState) => [styles.link, !atLeast('lg') && { paddingHorizontal: 8 }, (hovered || active) && { backgroundColor: t.palette.board }]}>
                    <Text style={[styles.linkText, active && { color: t.palette.fg }]} numberOfLines={1}>{l.label}</Text>
                  </PressableLink>
              );
            })}
          </View>
        ) : null}
        <View style={styles.actions}>
          <Button label={`Switch to ${nextScheme} theme`} iconOnly icon={nextScheme === 'dark' ? 'moon' : 'sun'} variant="ghost" size="sm" onPress={() => appearance.setPreference(nextScheme)} />
          {atLeast('sm') ? (
            signedIn ? (
              <Button label="Open app" iconRight="arrowRight" size="sm" href="/app" />
            ) : (
              <>
                <Button label="Sign in" variant="ghost" size="sm" href="/sign-in" />
                <Button label="Start free" size="sm" href="/sign-up" />
              </>
            )
          ) : null}
          {!atLeast('md') ? <Button label="Menu" iconOnly icon="menu" variant="ghost" size="sm" onPress={() => setMenuAt(pathname)} /> : null}
        </View>
      </Container>
      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenuAt(null)}>
        <View style={styles.sheetBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuAt(null)} accessibilityLabel="Close menu" />
          <View style={styles.sheet}>
            {LINKS.map((l) => (
              <PressableLink key={l.href} href={l.href} style={() => styles.sheetLink} accessibilityRole="link" onPress={() => setMenuAt(null)}>
                  <Text style={t.type.h3}>{l.label}</Text>
                  <Icon name="chevronRight" size={18} color={t.palette.muted} />
                </PressableLink>
            ))}
            <View style={{ gap: space.sm, marginTop: space.lg }}>
              {signedIn ? (
                <Button label="Open app" size="lg" full href="/app" />
              ) : (
                <>
                  <Button label="Start free" size="lg" full href="/sign-up" />
                  <Button label="Sign in" variant="secondary" size="lg" full href="/sign-in" />
                </>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Footer() {
  const t = useTheme();
  const styles = useStyles();
  const { atLeast } = useBreakpoint();
  return (
    <View style={styles.footer}>
      <Container style={{ gap: 48 }}>
        <View style={{ flexDirection: atLeast('md') ? 'row' : 'column', gap: 40 }}>
          <View style={{ flex: 1.4, gap: space.md, maxWidth: 320 }}>
            <Logo size={24} />
            <Text style={[t.type.body, { color: t.palette.muted }]}>{BRAND_TAGLINE}</Text>
            <Text style={t.type.small}>Live data from Hyperliquid’s public API. Not investment advice.</Text>
          </View>
          <View style={{ flex: 3, flexDirection: 'row', flexWrap: 'wrap', gap: 32 }}>
            {FOOTER.map((col) => (
              <View key={col.title} style={{ minWidth: 130, flex: 1, gap: 10 }}>
                <Text style={t.type.section}>{col.title}</Text>
                {col.links.map(([label, href]) => (
                  <Link key={href} href={href as Href} style={styles.footLink}>
                    {label}
                  </Link>
                ))}
              </View>
            ))}
          </View>
        </View>
        <View style={styles.footBottom}>
          <Text style={t.type.small}>© 2026 Wake. A product concept, designed and built end to end.</Text>
          <Link href={'https://sachinkamat.com' as Href} target="_blank" style={[styles.footLink, { fontSize: 12.5 }]}>
            Design & engineering: Sachin Kamat ↗
          </Link>
        </View>
      </Container>
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    page: { flex: 1, backgroundColor: p.bg },
    header: {
      height: 64,
      justifyContent: 'center',
      backgroundColor: `${p.bg}eb`,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.border,
      zIndex: 10,
      ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(12px)' } as unknown as ViewStyle) : null),
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
    links: { flexDirection: 'row', gap: 2, flex: 1, minWidth: 0 },
    link: { height: 34, paddingHorizontal: 12, borderRadius: radius.md, justifyContent: 'center' },
    linkText: { ...t.type.body, fontWeight: '500', color: p.muted },
    actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginLeft: 'auto', flexShrink: 0 },
    sheetBackdrop: { flex: 1, backgroundColor: '#05070bb3', justifyContent: 'flex-start' },
    sheet: { marginTop: 64, marginHorizontal: space.md, padding: space.lg, borderRadius: radius.xl, backgroundColor: p.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border },
    sheetLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border },
    footer: { paddingTop: 64, paddingBottom: 40, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border, backgroundColor: p.surface },
    footLink: { ...t.type.body, fontSize: 14, color: p.fg2 },
    footBottom: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.md, paddingTop: space.xl, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
  };
});
