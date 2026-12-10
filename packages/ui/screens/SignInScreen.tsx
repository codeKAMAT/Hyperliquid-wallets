import { Redirect } from 'expo-router';
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlowStrip } from '../components';
import { makeStyles, useTheme } from '../ThemeProvider';
import { font, space } from '../theme';
import { BRAND_MARK } from '../brand';
import { ProfileList, SIGN_IN_NOTE, SignInNotices } from '../SignInParts';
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
        <SignInNotices vm={vm} />
        <Text style={[t.type.section, styles.section]}>Choose a profile</Text>
        <ProfileList vm={vm} />
        <Text style={[t.type.small, styles.note]}>{SIGN_IN_NOTE}</Text>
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
    section: { marginTop: space.xl },
    note: { marginTop: space.sm },
  };
});
