import { Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { findWallet } from '@wallet-monitor/core/domain/config';
import { Button, Monogram } from '../components';
import { makeStyles, useTheme } from '../ThemeProvider';
import { font, radius, space } from '../theme';
import { UnknownWallet } from '../UnknownWallet';
import { useAlertRuleViewModel } from '@wallet-monitor/core/viewmodels/useAlertRuleViewModel';

export default function AlertRuleScreen() {
  const { address } = useLocalSearchParams<{ address: string }>();
  const raw = typeof address === 'string' ? address : '';
  const wallet = findWallet(raw);
  if (!wallet) return <UnknownWallet raw={raw} />;
  return <AlertRuleForm key={wallet.address} address={wallet.address} label={wallet.label} />;
}

function AlertRuleForm({ address, label }: { address: string; label: string }) {
  const t = useTheme();
  const styles = useStyles();
  const vm = useAlertRuleViewModel(address, label);
  // Light thumb on both schemes. react-native-web colours the "on" thumb teal unless
  // activeThumbColor (a web-only prop) is set.
  const thumb = t.scheme === 'dark' ? t.palette.fg : t.palette.surface;
  return (
    <KeyboardAvoidingView style={t.common.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
      <Stack.Screen options={{ title: `Alert for ${vm.label}` }} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.who}>
          <Monogram label={vm.label} size={36} />
          <View style={{ flex: 1 }}>
            <Text style={t.type.title}>{vm.label}</Text>
            <Text style={[t.type.small, t.common.mono]}>{vm.shortAddress}</Text>
          </View>
        </View>

        <Text style={styles.lead}>Notify me when {vm.label} makes a single trade worth at least</Text>
        <View style={[styles.amountBox, vm.error ? styles.amountBoxError : null]}>
          <Text style={styles.currency}>$</Text>
          <TextInput
            value={vm.input}
            onChangeText={vm.setInput}
            onBlur={vm.onBlur}
            onSubmitEditing={vm.save}
            placeholder="10,000"
            placeholderTextColor={t.palette.faint}
            selectionColor={t.palette.mocha}
            keyboardType="decimal-pad"
            returnKeyType="done"
            maxLength={24}
            style={styles.input}
            accessibilityLabel="Alert threshold in US dollars"
          />
        </View>
        {vm.error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {vm.error}
          </Text>
        ) : vm.preview ? (
          // Positive inline feedback: confirm what a valid amount means before saving.
          <Text style={styles.preview} accessibilityLiveRegion="polite">
            {vm.preview}
          </Text>
        ) : null}
        <View style={styles.presets}>
          {vm.presets.map((p) => (
            <Pressable
              key={p.value}
              onPress={() => vm.selectPreset(p.value)}
              style={({ pressed }) => [styles.preset, p.selected && styles.presetSelected, pressed && !p.selected && { backgroundColor: t.palette.board }]}
              accessibilityRole="button"
              accessibilityState={{ selected: p.selected }}
              accessibilityLabel={`Use $${p.value}`}
            >
              <Text style={[styles.presetText, p.selected && styles.presetTextSelected]}>${p.value}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchLabel}>Alert on</Text>
            <Text style={t.type.small}>Turn off to pause it without losing the amount.</Text>
          </View>
          <Switch
            value={vm.enabled}
            onValueChange={vm.setEnabled}
            accessibilityLabel="Alert on"
            trackColor={{ false: t.palette.raised, true: t.palette.mocha }}
            thumbColor={Platform.OS === 'android' ? thumb : undefined}
            ios_backgroundColor={t.palette.raised}
            {...(Platform.OS === 'web' ? { activeThumbColor: thumb, thumbColor: thumb } : null)}
          />
        </View>
        <Button title="Save alert" onPress={vm.save} />

        <View style={styles.help}>
          <Text style={[t.type.section, styles.helpTitle]}>How alerts work</Text>
          <Text style={styles.helpLine}>Trade value is price × size, in US dollars.</Text>
          <Text style={styles.helpLine}>Only new trades made while the app is open can alert. Older trades loaded from history never do.</Text>
          <Text style={styles.helpLine}>Each trade alerts at most once, even after reconnecting or restarting the app.</Text>
          <Text style={styles.helpLine}>Saved for {vm.profileName} only.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
  container: { padding: space.lg, paddingTop: space.lg, gap: space.md, maxWidth: 560, width: '100%', alignSelf: 'center' },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border },
  lead: { fontFamily: font.serif, fontSize: 21, lineHeight: 28, color: p.fg, fontWeight: '400', marginTop: space.sm },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: p.surface,
    borderRadius: radius.lg,
    paddingHorizontal: space.lg,
    borderWidth: 1,
    borderColor: p.border,
  },
  amountBoxError: { borderColor: p.down, backgroundColor: p.downTint },
  currency: { fontFamily: font.mono, fontSize: 32, fontWeight: '400', color: p.muted },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: Platform.OS === 'ios' ? 14 : 8,
    fontFamily: font.mono,
    fontSize: 32,
    fontWeight: '500',
    color: p.fg,
  },
  error: { fontFamily: font.sans, color: p.downText, fontSize: 13, lineHeight: 18 },
  preview: { fontFamily: font.sans, color: p.muted, fontSize: 13, lineHeight: 18 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  preset: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.sm + 2, borderWidth: 1, borderColor: p.border },
  presetSelected: { backgroundColor: p.raised, borderColor: p.muted },
  presetText: { fontFamily: font.mono, fontSize: 13, fontWeight: '400', color: p.fg2 },
  presetTextSelected: { color: p.fg, fontWeight: '500' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    marginTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  switchLabel: { fontFamily: font.sans, fontSize: 15, lineHeight: 20, color: p.fg, fontWeight: '600' },
  help: { gap: 6, marginTop: space.lg },
  helpTitle: { marginBottom: 2 },
  helpLine: { fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: p.muted },
  };
});
