import { usePaths } from '@wallet-monitor/core/navigation/paths';
import { Icon } from '@wallet-monitor/ui/components';
import { Select } from '@wallet-monitor/ui/ds/Field';
import { ContentWidthSubtract, useBreakpoint } from '@wallet-monitor/ui/responsive';
import { makeStyles, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { radius, space } from '@wallet-monitor/ui/theme';
import { PressableLink } from '@wallet-monitor/ui/ds/PressableLink';
import { type Href, usePathname, useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SETTINGS_NAV, isActive } from './nav';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

/**
 * Settings frame: a grouped secondary nav on the left from md up, a single jump menu above the
 * page on phones (one control instead of a 13-item list pushing the content down).
 */
export function SettingsLayout({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  const styles = useStyles();
  const paths = usePaths();
  const router = useRouter();
  const appPath = paths.strip(usePathname());
  const { atLeast } = useBreakpoint();
  const items = SETTINGS_NAV.flatMap((s) => s.items);
  const effectivePath =
    appPath === '/settings/plans' || appPath?.startsWith('/settings/invoices') ? '/settings/billing' : appPath;
  const current = items.find((i) => isActive(i, effectivePath)) ?? items[0];

  if (!atLeast('md')) {
    return (
      <View style={[{ flex: 1 }, t.common.screen]}>
        <View style={styles.jump}>
          <Select
            label="Settings section"
            value={current.path}
            onChange={(v) => router.push(paths.to(v) as Href)}
            options={items.map((i) => ({ value: i.path, label: i.label }))}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
      </View>
    );
  }

  return (
    <View style={styles.frame}>
      <ScrollView style={styles.nav} contentContainerStyle={styles.navContent}>
        <Text style={[t.type.h3, { paddingHorizontal: space.md, marginBottom: space.sm }]} accessibilityRole="header">
          Settings
        </Text>
        {SETTINGS_NAV.map((section, si) => (
          <View key={section.title || si} style={{ gap: 2 }}>
            {section.title ? <Text style={styles.sectionTitle}>{section.title.toUpperCase()}</Text> : <View style={styles.rule} />}
            <View role="list" style={{ gap: 2 }}>
              {section.items.map((item) => {
                const active = isActive(item, effectivePath);
                return (
                  <View key={item.path} role="listitem">
                    <PressableLink
                      href={paths.to(item.path) as Href}
                      accessibilityRole="link"
                      accessibilityState={{ selected: active }}
                      style={({ hovered }: PressState) => [styles.item, active ? styles.itemActive : hovered && styles.itemHover]}
                    >
                      <Icon name={item.icon} size={17} color={active ? t.palette.accentText : item.path === '/settings/danger' ? t.palette.downText : t.palette.muted} />
                      <Text style={[styles.itemText, active && { color: t.palette.fg, fontWeight: '600' }]}>{item.label}</Text>
                    </PressableLink>
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={{ flex: 1, minWidth: 0 }}>
        <ContentWidthSubtract subtract={232}>{children}</ContentWidthSubtract>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    // Opaque, so the shell's route placeholder never shows through the settings frame.
    frame: { flex: 1, flexDirection: 'row', backgroundColor: p.bg },
    nav: { flexGrow: 0, width: 232, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: p.border },
    navContent: { paddingVertical: space.xl, paddingHorizontal: space.md, gap: space.lg },
    sectionTitle: { ...t.type.section, paddingHorizontal: space.md, marginBottom: 4 },
    rule: { height: StyleSheet.hairlineWidth, backgroundColor: p.border, marginHorizontal: space.md, marginBottom: space.sm },
    item: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 36, paddingHorizontal: space.md, borderRadius: radius.md },
    itemHover: { backgroundColor: p.board },
    itemActive: { backgroundColor: p.accentTint },
    itemText: { ...t.type.body, color: p.muted },
    jump: { paddingHorizontal: space.lg, paddingTop: space.lg },
  };
});
