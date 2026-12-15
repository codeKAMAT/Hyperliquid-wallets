import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { WorkspaceProvider } from '@wallet-monitor/core/saas/workspace';
import { SessionProvider } from '@wallet-monitor/core/state/SessionProvider';
import { ToastProvider } from '../ds/Overlay';
import { useAppFonts } from '../fonts';
import { ThemeProvider, useTheme } from '../ThemeProvider';

export const unstable_settings = { anchor: '(app)' };

/**
 * Everything both apps need above their navigator: theme (waits for the saved scheme), fonts,
 * safe areas, the live session, the workspace model and toasts.
 */
export function AppProviders({ children }: { children: React.ReactNode }) {
  // Fonts are bundled, so this takes a frame or two; the themed background shows meanwhile.
  const fontsReady = useAppFonts();
  return <ThemeProvider>{fontsReady ? <Themed>{children}</Themed> : <Blank />}</ThemeProvider>;
}

function Blank() {
  const t = useTheme();
  return <View style={t.common.screen} />;
}

function Themed({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <WorkspaceProvider>
          <ToastProvider>
            <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
            {children}
          </ToastProvider>
        </WorkspaceProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

/** The phone apps' root: providers plus a header-less stack. */
export default function RootLayout() {
  return (
    <AppProviders>
      <RootStack />
    </AppProviders>
  );
}

/** The phone apps' header-less stack (see PhoneRootLayout). */
export function RootStack() {
  const t = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.palette.bg } }}>
      <Stack.Screen name="(app)" />
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}
