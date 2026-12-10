import type { SignInViewModel } from '@wallet-monitor/core/viewmodels/useSignInViewModel';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Banner, Button, Chevron, Monogram } from './components';
import { makeStyles, useTheme } from './ThemeProvider';
import { radius, space, font } from './theme';

/** Shared by the phone sign-in screen and the desktop front page. */
export const SIGN_IN_NOTE =
  'Each profile keeps its own alert rules, inbox and saved trades on this device. Local demo only: no passwords, keys or wallet connection.';

/** Session notice, ignored-link warning and the pending wallet link (with Cancel). */
export function SignInNotices({ vm }: { vm: SignInViewModel }) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <>
      {vm.notice ? <Banner tone="idle" text={vm.notice} /> : null}
      {vm.ignoredLink ? <Banner tone="warn" text="The link you opened isn't a wallet link from your watchlist, so it was ignored." /> : null}
      {vm.pendingLink ? (
        <View style={styles.pending}>
          <Text style={styles.pendingTitle}>Continue to linked wallet after sign-in</Text>
          <Text style={t.type.meta}>{vm.pendingLink.text}</Text>
          <Button title="Cancel link" kind="secondary" style={styles.cancel} onPress={vm.cancelLink} accessibilityHint="Discards the pending wallet link" />
        </View>
      ) : null}
    </>
  );
}

/** The demo profiles as one grouped list; choosing one is the whole sign-in. */
export function ProfileList({ vm }: { vm: SignInViewModel }) {
  const t = useTheme();
  const styles = useStyles();
  if (vm.loading) return <ActivityIndicator color={t.palette.muted} style={styles.loading} accessibilityLabel="Loading…" />;
  return (
    <View style={styles.group}>
      {vm.profiles.map((p, i) => (
        <Pressable
          key={p.id}
          onPress={() => vm.choose(p.id)}
          disabled={vm.busy}
          accessibilityRole="button"
          accessibilityLabel={p.title}
          accessibilityState={{ disabled: vm.busy }}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            styles.profile,
            i > 0 && styles.profileDivider,
            (pressed || hovered) && styles.profilePressed,
            vm.busy && { opacity: 0.5 },
          ]}
        >
          <Monogram label={p.name} size={36} />
          <Text style={[t.type.title, styles.profileText]}>{p.title}</Text>
          <Chevron />
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    pending: { backgroundColor: p.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, padding: space.lg, gap: 2 },
    pendingTitle: { fontFamily: font.sans, fontSize: 15, lineHeight: 20, fontWeight: '600', color: p.fg },
    cancel: { marginTop: space.md, alignSelf: 'flex-start', minHeight: 40 },
    loading: { paddingVertical: space.xl },
    group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, backgroundColor: p.surface, overflow: 'hidden' },
    profile: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 64 },
    profileDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
    profilePressed: { backgroundColor: p.board },
    profileText: { flex: 1 },
  };
});
