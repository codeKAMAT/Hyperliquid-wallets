import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../../components';
import { Logo } from '../../ds/Logo';
import { PressableLink } from '../../ds/PressableLink';
import { useBreakpoint } from '../../responsive';
import { makeStyles, useTheme } from '../../ThemeProvider';
import { space } from '../../theme';
import { LivePreview } from '../LivePreview';

const PROOF = [
  { icon: 'bolt', text: 'Every fill streamed over one WebSocket, newest first' },
  { icon: 'bell', text: 'Alerts on exact notional thresholds, deduplicated across reconnects' },
  { icon: 'shield', text: 'Read-only. No keys, no wallet connection, no custody' },
] as const;

/**
 * Split auth layout. The form column is narrow (one decision per screen); from lg up, the right
 * panel shows live trades so the product sells itself while people sign in.
 */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  const styles = useStyles();
  const { atLeast } = useBreakpoint();
  const wide = atLeast('lg');
  return (
    <View style={styles.page}>
      <ScrollView style={styles.formScroll} contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <PressableLink href="/" accessibilityLabel="Wake home" style={() => ({ alignSelf: 'flex-start' })}>
            <Logo size={28} />
          </PressableLink>
        </View>
        <View style={styles.form}>{children}</View>
        <Text style={[t.type.small, styles.legal]}>
          Demo product. Accounts, payments and invites are simulated on this device; market and wallet data is live from Hyperliquid.
        </Text>
      </ScrollView>
      {wide ? (
        <View style={styles.side}>
          <View style={styles.sideInner}>
            <Text style={[t.type.section, { color: t.palette.accentText }]}>LIVE FROM HYPERLIQUID</Text>
            <Text style={styles.sideTitle}>The desk you follow, trading right now.</Text>
            <LivePreview compact showFlow={false} title="Live desk" />
            <View style={{ gap: space.md }}>
              {PROOF.map((p) => (
                <View key={p.text} style={styles.proof}>
                  <Icon name={p.icon} size={18} color={t.palette.accentText} />
                  <Text style={[t.type.body, { color: t.palette.muted, flex: 1 }]}>{p.text}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Title block for an auth screen. */
export function AuthHeader({ title, description, icon }: { title: string; description?: React.ReactNode; icon?: React.ComponentProps<typeof Icon>['name'] }) {
  const t = useTheme();
  return (
    <View style={{ gap: space.sm, marginBottom: space.sm }}>
      {icon ? (
        <View style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.palette.accentTint, marginBottom: space.sm }}>
          <Icon name={icon} size={24} color={t.palette.accentText} />
        </View>
      ) : null}
      <Text style={t.type.h1} accessibilityRole="header">
        {title}
      </Text>
      {description ? <Text style={[t.type.body, { color: t.palette.muted }]}>{description}</Text> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    page: { flex: 1, flexDirection: 'row', backgroundColor: p.bg },
    formScroll: { flex: 1 },
    formContent: { flexGrow: 1, paddingHorizontal: space.xl, paddingVertical: space.xl, gap: space.xxl },
    top: { width: '100%', maxWidth: 400, alignSelf: 'center' },
    form: { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 400, alignSelf: 'center', gap: space.lg },
    legal: { width: '100%', maxWidth: 400, alignSelf: 'center', textAlign: 'center' },
    side: { flex: 1, maxWidth: 640, backgroundColor: p.surface, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: p.border, justifyContent: 'center' },
    sideInner: { padding: 56, gap: space.xl },
    sideTitle: { ...t.type.display, fontSize: 34, lineHeight: 40 },
    proof: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  };
});
