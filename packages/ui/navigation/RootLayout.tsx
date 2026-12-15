import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '@wallet-monitor/core/state/SessionProvider';
import { useAppFonts } from '../fonts';
import { NewUiAnnouncement } from '../NewUiAnnouncement';
import { ThemeProvider, useTheme } from '../ThemeProvider';

export const unstable_settings = { anchor: '(app)' };

export default function RootLayout() {
  // Fonts are bundled, so this takes a frame or two; the themed background shows meanwhile.
  const fontsReady = useAppFonts();
  return <ThemeProvider>{fontsReady ? <ThemedApp /> : <Blank />}</ThemeProvider>;
}

function Blank() {
  const t = useTheme();
  return <View style={t.common.screen} />;
}

function ThemedApp() {
  const t = useTheme();
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.palette.bg } }}>
          <Stack.Screen name="(app)" />
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="+not-found" />
        </Stack>
        {/* Above every screen, signed in or not: v1 visitors learn the new UI exists. */}
        <NewUiAnnouncement />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
