import { Redirect } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Banner, Button, Chevron, FlowStrip, Monogram } from '../components';
import { makeStyles, useTheme } from '../ThemeProvider';
import { font, radius, space } from '../theme';
import { BRAND_MARK } from '../brand';
import { useSignInViewModel } from '@wallet-monitor/core/viewmodels/useSignInViewModel';


/** Profile selection. A pending wallet link (`?next=/wallets/<address>`) is carried through sign-in. */
export default function SignIn() {
  const t = useTheme();
  const styles = useStyles();
  const vm = useSignInViewModel();
  // withAnchor: the watchlist goes underneath the linked wallet, so Back has somewhere to go.
  if (vm.redirectTo) return <Redirect href={vm.redirectTo} withAnchor />;

  return (
    <SafeAreaView style={t.common.screen}>
      <ScrollView contentContainerStyle={styles.container}>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.mark}>
          <FlowStrip flow={BRAND_MARK} height={36} bar={6} gap={3} />
        </View>
        <Text style={styles.title} accessibilityRole="header">
          Hyperliquid wallets, <Text style={t.type.headingItalic}>live.</Text>
        </Text>
        <Text style={styles.subtitle}>Live trades from the wallets you follow, with an alert when one of them makes a big move.</Text>

        {vm.notice ? <Banner tone="idle" text={vm.notice} /> : null}
        {vm.ignoredLink ? <Banner tone="warn" text="The link you opened isn't a wallet link from your watchlist, so it was ignored." /> : null}
        {vm.pendingLink ? (
          <View style={styles.pending}>
            <Text style={styles.pendingTitle}>Continue to linked wallet after sign-in</Text>
            <Text style={t.type.meta}>{vm.pendingLink.text}</Text>
            <Button
              title="Cancel link"
              kind="secondary"
              style={styles.cancel}
              onPress={vm.cancelLink}
              accessibilityHint="Discards the pending wallet link"
            />
          </View>
        ) : null}

        <Text style={[t.type.section, styles.section]}>Choose a profile</Text>
        {vm.loading ? (
          <ActivityIndicator color={t.palette.muted} style={styles.loading} accessibilityLabel="Loading…" />
        ) : (
          <View style={styles.group}>
            {vm.profiles.map((p, i) => (
              <Pressable
                key={p.id}
                onPress={() => vm.choose(p.id)}
                disabled={vm.busy}
                accessibilityRole="button"
                accessibilityLabel={p.title}
                accessibilityState={{ disabled: vm.busy }}
                style={({ pressed }) => [styles.profile, i > 0 && styles.profileDivider, pressed && styles.profilePressed, vm.busy && { opacity: 0.5 }]}
              >
                <Monogram label={p.name} size={36} />
                <Text style={[t.type.title, styles.profileText]}>{p.title}</Text>
                <Chevron />
              </Pressable>
            ))}
          </View>
        )}
        <Text style={[t.type.small, styles.note]}>
          Each profile keeps its own alert rules, inbox and saved trades on this device. Local demo only: no passwords, keys or wallet
          connection.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
  container: { paddingHorizontal: space.xl, paddingTop: 48, paddingBottom: space.xl, gap: space.md, maxWidth: 480, width: '100%', alignSelf: 'center' },
  mark: { marginBottom: space.lg },
  title: { fontFamily: font.serif, fontSize: 36, lineHeight: 42, fontWeight: '400', color: p.fg, letterSpacing: -0.3 },
  subtitle: { fontFamily: font.sans, fontSize: 16, lineHeight: 23, color: p.fg2 },
  pending: { backgroundColor: p.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, padding: space.lg, gap: 2 },
  pendingTitle: { fontFamily: font.sans, fontSize: 15, lineHeight: 20, fontWeight: '600', color: p.fg },
  cancel: { marginTop: space.md, alignSelf: 'flex-start', minHeight: 40 },
  section: { marginTop: space.xl },
  loading: { paddingVertical: space.xl },
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, backgroundColor: p.surface, overflow: 'hidden' },
  profile: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 64 },
  profileDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
  profilePressed: { backgroundColor: p.board },
  profileText: { flex: 1 },
  note: { marginTop: space.sm },
  };
});
