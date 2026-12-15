import { usePaths } from '@wallet-monitor/core/navigation/paths';
import * as Clipboard from 'expo-clipboard';
import type { ErrorBoundaryProps } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components';
import { Button } from '../ds/Button';
import { useTheme } from '../ThemeProvider';
import { radius, space } from '../theme';

/** What a person sees when a page throws: what happened, what still works, and what to do. */
export function ErrorPanel({ error, onRetry, homeHref }: { error: Error; onRetry: () => void; homeHref: string }) {
  const t = useTheme();
  const [copied, setCopied] = React.useState(false);
  const details = `${error.name}: ${error.message}\n${(error.stack ?? '').split('\n').slice(1, 6).join('\n')}`;
  return (
    <ScrollView style={t.common.screen} contentContainerStyle={styles.center}>
      <View style={[styles.card, { backgroundColor: t.palette.surface, borderColor: t.palette.border }]} accessibilityRole="alert">
        <View style={[styles.badge, { backgroundColor: t.palette.downTint }]}>
          <Icon name="warning" size={24} color={t.palette.downText} />
        </View>
        <Text style={t.type.h2}>This page hit a problem</Text>
        <Text style={[t.type.body, { color: t.palette.muted }]}>
          The rest of Wake is fine: live data keeps streaming and you can keep navigating. Try the page again, or head back to the dashboard.
        </Text>
        <View style={[styles.code, { backgroundColor: t.palette.board }]}>
          <Text style={t.type.code} numberOfLines={4} selectable>
            {error.message || error.name}
          </Text>
        </View>
        <View style={styles.actions}>
          <Button label="Try again" icon="refresh" onPress={onRetry} />
          <Button label="Dashboard" variant="secondary" href={homeHref as never} />
          <Button
            label={copied ? 'Copied' : 'Copy details'}
            variant="ghost"
            icon={copied ? 'check' : 'copy'}
            onPress={() => void Clipboard.setStringAsync(details).then(() => setCopied(true))}
          />
        </View>
      </View>
    </ScrollView>
  );
}

/**
 * Contains a page crash to the content area so the shell (sidebar, search, live status) keeps
 * working. Resets itself when `resetKey` (the pathname) changes, so navigating away recovers.
 */
export class PageErrorBoundary extends React.Component<{ resetKey: string; homeHref: string; children: React.ReactNode }, { error: Error | null; key: string }> {
  state = { error: null as Error | null, key: this.props.resetKey };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  static getDerivedStateFromProps(props: { resetKey: string }, state: { error: Error | null; key: string }) {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // One place to forward to an error tracker (Sentry, Datadog) in production.
    console.error('[wake] page error', error, info.componentStack);
  }

  render() {
    if (this.state.error) return <ErrorPanel error={this.state.error} homeHref={this.props.homeHref} onRetry={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}

/** Root fallback for Expo Router's `ErrorBoundary` export, for errors outside any page. */
export function RootErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const paths = usePaths();
  return <ErrorPanel error={error} onRetry={() => void retry()} homeHref={paths.home} />;
}

/**
 * 404 for any unmatched URL. Outside the app it offers the app and the marketing home; inside the
 * app shell (`inApp`) the sidebar stays, so it offers the dashboard and the most common next stop.
 */
export function NotFoundPage({ inApp = false }: { inApp?: boolean }) {
  const t = useTheme();
  const paths = usePaths();
  return (
    <ScrollView style={t.common.screen} contentContainerStyle={styles.center}>
      <View style={{ alignItems: 'center', gap: space.lg, maxWidth: 480 }}>
        <Text style={[t.type.figureLarge, { fontSize: 72, lineHeight: 76, color: t.palette.accentText }]}>404</Text>
        <Text style={[t.type.h1, { textAlign: 'center' }]} accessibilityRole="header">
          This page doesn’t exist
        </Text>
        <Text style={[t.type.body, { color: t.palette.muted, textAlign: 'center' }]}>
          The link may be old, or the address mistyped. Wallet links look like /app/wallets/0x… with a 40-character address.
        </Text>
        <View style={[styles.actions, { justifyContent: 'center' }]}>
          {inApp ? (
            <>
              <Button label="Go to dashboard" iconRight="arrowRight" href={paths.home as never} />
              <Button label="Browse markets" variant="secondary" href={paths.to('/markets') as never} />
            </>
          ) : (
            <>
              <Button label="Open the app" iconRight="arrowRight" href={paths.home as never} />
              <Button label="Home page" variant="secondary" href="/" />
            </>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  card: { width: '100%', maxWidth: 560, padding: space.xxl, gap: space.lg, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  badge: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  code: { padding: space.md, borderRadius: radius.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
