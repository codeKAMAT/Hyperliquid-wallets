import { sanitizeNextParam } from '@wallet-monitor/core/domain/links';
import { usePaths } from '@wallet-monitor/core/navigation/paths';
import { ActiveSessionContext, useAuth } from '@wallet-monitor/core/state/SessionProvider';
import { Redirect, Stack, usePathname } from 'expo-router';
import React from 'react';
import { AlertToastHost } from '../AlertToastHost';
import { CenterMessage } from '../components';
import { useTheme } from '../ThemeProvider';
import { font } from '../theme';

// Deep links straight to a wallet still get the watchlist underneath, so Back has somewhere to go.
export const unstable_settings = { anchor: 'index' };

/**
 * Guard for every screen except sign-in. When signed out, the requested wallet path (if valid)
 * is carried to sign-in as `next`; after a user-initiated sign-out it is not. Signed in, it
 * provides the active session to everything below and shows the alert banner.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { auth } = useAuth();
  const pathname = usePathname();
  const paths = usePaths();

  if (auth.status === 'loading') return <CenterMessage loading title="Loading…" />;

  if (auth.status === 'signedOut') {
    const suppressed = !auth.carryLink;
    const inApp = paths.strip(pathname);
    const next = suppressed || inApp === null || inApp === '/' ? null : sanitizeNextParam(inApp);
    // Any other in-app link (bad wallet address, unsupported path) is dropped, and sign-in says
    // so. Guarded pages outside the app (web's /onboarding) just go to sign-in.
    const ignored = !suppressed && inApp !== null && !next && inApp !== '/';
    const params: Record<string, string> = next ? { next } : ignored ? { ignored: '1' } : {};
    return <Redirect href={{ pathname: paths.signIn, params }} />;
  }

  const session = auth.session;
  return (
    <ActiveSessionContext.Provider value={session}>
      {/* key: a new session (sign-out, profile switch, reset) starts with fresh navigation state. */}
      <React.Fragment key={session.id}>{children}</React.Fragment>
      <AlertToastHost />
    </ActiveSessionContext.Provider>
  );
}

/** The phone navigator: one screen at a time with a themed native header. */
export function AppStack() {
  const t = useTheme();
  return (
    <Stack
      screenOptions={{
        headerTransparent: false,
        headerShadowVisible: false,
        headerStyle: { backgroundColor: t.palette.bg },
        headerTintColor: t.palette.fg,
        headerTitleStyle: { color: t.palette.fg, fontFamily: font.sans, fontWeight: '400', fontSize: 22 },
        contentStyle: { backgroundColor: t.palette.bg },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Watchlist' }} />
      <Stack.Screen name="wallets/[address]/index" options={{ title: 'Wallet' }} />
      <Stack.Screen name="wallets/[address]/alert" options={{ title: 'Alert rule' }} />
      <Stack.Screen name="unsupported-link" options={{ title: 'Unsupported link' }} />
      <Stack.Screen name="alerts" options={{ title: 'Alerts' }} />
      <Stack.Screen name="account" options={{ title: 'Account' }} />
    </Stack>
  );
}

export default function AppLayout() {
  return (
    <AuthGate>
      <AppStack />
    </AuthGate>
  );
}
