import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAccountViewModel } from '@wallet-monitor/core/viewmodels/useAccountViewModel';
import { Button, Chevron, Monogram, Segmented } from '../components';
import { confirmDestructive } from '../confirm';
import { useLayoutMode } from '../responsive';
import { type AppearancePreference, makeStyles, useAppearance, useTheme } from '../ThemeProvider';
import { font, space } from '../theme';

const APPEARANCE_OPTIONS: readonly { value: AppearancePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function Account() {
  const t = useTheme();
  const styles = useStyles();
  const vm = useAccountViewModel();
  const appearance = useAppearance();
  const desktop = useLayoutMode() === 'desktop';
  const [showTimings, setShowTimings] = useState(false);
  // Error prevention: ending the session signs you out, so ask first.
  const resetSession = async () => {
    const ok = await confirmDestructive({ title: 'Reset session?', message: 'This ends the session now, as if it had expired. You will need to sign in again.', confirmLabel: 'Reset' });
    if (ok) vm.resetSession();
  };
  return (
    <ScrollView style={t.common.screen} contentContainerStyle={[styles.container, desktop && styles.containerDesktop]}>
      <View style={[styles.profileCard, desktop && styles.profileCardDesktop]}>
        <View style={styles.profile}>
          <Monogram label={vm.profileName} size={56} />
          <View style={{ flex: 1 }}>
            <Text style={t.type.heading}>{vm.profileName}</Text>
            <Text style={t.type.meta}>Local demo profile</Text>
          </View>
        </View>
        <Text style={styles.para}>Alert rules, the inbox, checkpoints and saved trades are stored for this profile on this device.</Text>
        <View style={[styles.actions, desktop && styles.actionsDesktop]}>
          <Button title="Switch profile / sign out" kind="secondary" onPress={vm.signOut} style={desktop ? styles.actionBtnDesktop : undefined} />
          <Button
            title="Reset session (simulate expiry)"
            kind="danger"
            onPress={resetSession}
            accessibilityHint="Ends the session immediately, as if it had expired"
            style={desktop ? styles.actionBtnDesktop : undefined}
          />
        </View>
      </View>

      <Section title="Appearance">
        <Segmented options={APPEARANCE_OPTIONS} value={appearance.preference} onChange={appearance.setPreference} accessibilityLabel="Appearance" />
        <Text style={t.type.small}>
          {appearance.preference === 'system'
            ? `Following your device setting (${t.scheme === 'dark' ? 'dark' : 'light'} right now).`
            : 'Saved on this device for every profile.'}
        </Text>
      </Section>

      <Section title="Diagnostics">
        {vm.diagnostics.map((line) => (
          <Text key={line} style={styles.line}>
            {line}
          </Text>
        ))}
        {vm.configWarnings.map((w) => (
          <Text key={w} style={[styles.line, { color: t.warnText }]}>
            Config: {w}
          </Text>
        ))}
      </Section>

      {/* Progressive disclosure: performance measurements matter to reviewers, not day-to-day use. */}
      <Pressable
        onPress={() => setShowTimings((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: showTimings }}
        accessibilityLabel={showTimings ? 'Hide performance timings' : 'Show performance timings'}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          styles.disclosure,
          (pressed || hovered) && styles.disclosurePressed,
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.disclosureTitle}>Performance timings</Text>
          <Text style={t.type.small}>Wallet open and filter measurements for this session</Text>
        </View>
        <Text style={styles.disclosureAction}>{showTimings ? 'Hide' : 'Show'}</Text>
        <View style={{ transform: [{ rotate: showTimings ? '-90deg' : '90deg' }] }}>
          <Chevron />
        </View>
      </Pressable>
      {showTimings ? (
        <>
          <Section title="Wallet open timings">
            <Text style={t.type.small}>
              open→first row: tap (or screen mount) until the first trade row is laid out. API wait: request sent → body received and JSON
              parsed. Validate: fills checked and normalised. Render: merge + React commit → next frame painted.
            </Text>
            {vm.openTimings.length === 0 ? <Text style={styles.line}>Open a wallet to record a measurement.</Text> : null}
            {vm.openTimings.map((r) => (
              <View key={r.id} style={styles.perfRow}>
                <Text style={styles.perfTitle}>{r.title}</Text>
                <Text style={styles.line}>{r.firstRow}</Text>
                <Text style={styles.line}>{r.history}</Text>
              </View>
            ))}
          </Section>

          <Section title="Filter timings">
            <Text style={t.type.small}>First keystroke or side change not yet applied → filtered list committed, and → next frame painted.</Text>
            {vm.filterTimings.length === 0 ? <Text style={styles.line}>Change a filter on a wallet to record a measurement.</Text> : null}
            {vm.filterTimings.map((r) => (
              <Text key={r.id} style={styles.line}>
                {r.text}
              </Text>
            ))}
          </Section>
        </>
      ) : null}
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text style={[t.type.section, styles.sectionTitle]} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    container: { padding: space.lg, paddingBottom: 40, gap: space.md, maxWidth: 780, width: '100%', alignSelf: 'center' },
    containerDesktop: { padding: space.xl, gap: space.lg },
    profileCard: { gap: space.md },
    profileCardDesktop: { ...t.common.panel, padding: space.xl },
    profile: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
    para: { fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: p.muted },
    actions: { gap: space.sm, marginTop: space.xs },
    actionsDesktop: { flexDirection: 'row', gap: space.md },
    actionBtnDesktop: { flex: 1 },
    section: { marginTop: space.sm, gap: space.sm },
    sectionTitle: { paddingHorizontal: 2 },
    sectionBody: { ...t.common.panel, padding: space.lg, gap: space.sm },
    line: { fontFamily: font.mono, fontSize: 12, lineHeight: 18, color: p.fg2, fontVariant: ['tabular-nums'] },
    perfRow: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line, paddingTop: space.sm, gap: 2 },
    perfTitle: { fontFamily: font.sans, fontSize: 13, fontWeight: '600', color: p.fg },
    disclosure: { ...t.common.panel, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, marginTop: space.sm },
    disclosurePressed: { backgroundColor: p.board },
    disclosureTitle: { fontFamily: font.sans, fontSize: 14, lineHeight: 20, fontWeight: '600', color: p.fg },
    disclosureAction: { fontFamily: font.sans, fontSize: 13, fontWeight: '500', color: p.fg2 },
  };
});
