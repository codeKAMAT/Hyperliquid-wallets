import * as SystemUI from 'expo-system-ui';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, type ImageStyle, Platform, StyleSheet, type TextStyle, useColorScheme, type ViewStyle } from 'react-native';
import { asyncStorageKV, storageKeys } from '@wallet-monitor/core/data/local/storage';
import { type Scheme, type Theme, themes } from './theme';

/** What the user picked in Account → Appearance. "system" follows the device setting. */
export type AppearancePreference = 'system' | 'light' | 'dark';

const PREFERENCES: readonly AppearancePreference[] = ['system', 'light', 'dark'];

interface ThemeContextValue {
  readonly theme: Theme;
  readonly preference: AppearancePreference;
  readonly setPreference: (p: AppearancePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({ theme: themes.dark, preference: 'system', setPreference: () => {} });

/**
 * Picks the light or dark theme from the saved preference and the device setting, and keeps
 * the native chrome (root background, keyboard, system dialogs) in step with it.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [preference, setPreferenceState] = useState<AppearancePreference | null>(null);

  useEffect(() => {
    let alive = true;
    asyncStorageKV
      .getMany([storageKeys.appearance])
      .then((r) => {
        const saved = r[storageKeys.appearance];
        if (alive) setPreferenceState(PREFERENCES.includes(saved as AppearancePreference) ? (saved as AppearancePreference) : 'system');
      })
      .catch(() => alive && setPreferenceState('system'));
    return () => {
      alive = false;
    };
  }, []);

  const effective = preference ?? 'system';
  // On native, an explicit choice overrides the app's colour scheme, so `useColorScheme()` then
  // reports the choice; "system" hands control back to the device.
  useEffect(() => {
    if (Platform.OS === 'web' || preference === null) return;
    Appearance.setColorScheme(effective === 'system' ? 'unspecified' : effective);
  }, [effective, preference]);

  const scheme: Scheme = effective === 'system' ? (system === 'dark' ? 'dark' : 'light') : effective;
  const theme = themes[scheme];

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(theme.palette.bg).catch(() => {});
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.dataset.wakeScheme = scheme;
    }
  }, [theme, scheme]);

  const setPreference = useCallback((p: AppearancePreference) => {
    setPreferenceState(p);
    void asyncStorageKV.set(storageKeys.appearance, p).catch(() => {});
  }, []);

  const value = useMemo(() => ({ theme, preference: effective, setPreference }), [theme, effective, setPreference]);
  // Wait for the saved choice (one storage read) so the app never flashes the wrong scheme.
  if (preference === null) return null;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = (): Theme => useContext(ThemeContext).theme;
export const useAppearance = () => {
  const { preference, setPreference } = useContext(ThemeContext);
  return { preference, setPreference };
};

/**
 * Styles that depend on the theme: `const useStyles = makeStyles((t) => ({ ... }))` at module
 * level, then `const styles = useStyles()` in the component. Each theme's sheet is built once.
 */
export function makeStyles<S extends Record<string, ViewStyle | TextStyle | ImageStyle>>(factory: (t: Theme) => S) {
  const cache = new Map<Theme, Readonly<S>>();
  return function useStyles(): Readonly<S> {
    const t = useTheme();
    let sheet = cache.get(t);
    if (!sheet) {
      sheet = StyleSheet.create(factory(t));
      cache.set(t, sheet);
    }
    return sheet;
  };
}
