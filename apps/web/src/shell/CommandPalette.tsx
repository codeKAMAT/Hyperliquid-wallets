import { WALLETS } from '@wallet-monitor/core/domain/config';
import { usePaths } from '@wallet-monitor/core/navigation/paths';
import type { Market } from '@wallet-monitor/core/saas/info';
import { LEADERBOARD, leaderName } from '@wallet-monitor/core/saas/leaderboard';
import { peekQuery } from '@wallet-monitor/core/saas/query';
import { fmtCompact, shortAddr } from '@wallet-monitor/core/saas/format';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import { useAuth } from '@wallet-monitor/core/state/SessionProvider';
import { Icon, type IconName } from '@wallet-monitor/ui/components';
import { Kbd } from '@wallet-monitor/ui/ds/Badge';
import { enter } from '@wallet-monitor/ui/motion';
import { makeStyles, useAppearance, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { font, radius, space } from '@wallet-monitor/ui/theme';
import { type Href, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';
import { NAV, SETTINGS_NAV } from './nav';

type PressState = { pressed: boolean; hovered?: boolean };

interface Command {
  readonly id: string;
  readonly group: 'Pages' | 'Live wallets' | 'Traders' | 'Markets' | 'Actions' | 'Go to address';
  readonly label: string;
  readonly hint?: string;
  readonly icon: IconName;
  readonly keywords: string;
  readonly run: () => void;
}

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

/**
 * ⌘K: one box to reach any page, wallet, market or action by name (recognition over recall,
 * and fewer clicks for power users). Arrow keys move, Enter runs, Escape closes.
 */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const paths = usePaths();
  const appearance = useAppearance();
  const { signOut } = useAuth();
  const { state } = useWorkspace();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);

  const commands = useMemo<Command[]>(() => {
    const go = (p: string) => () => router.push(paths.to(p) as Href);
    const out: Command[] = [];
    for (const s of [...NAV, ...SETTINGS_NAV])
      for (const i of s.items)
        out.push({ id: `p${i.path}`, group: 'Pages', label: s.title && s.title !== 'Monitor' ? `${s.title} › ${i.label}` : i.label, icon: i.icon, keywords: `${i.label} ${i.keywords ?? ''}`, run: go(i.path) });
    for (const w of WALLETS) {
      const alias = state.walletAliases[w.address.toLowerCase()];
      const label = alias || w.label;
      out.push({ id: `w${w.address}`, group: 'Live wallets', label, hint: shortAddr(w.address), icon: 'wallet', keywords: `${label} ${w.label} ${w.address}`, run: go(`/wallets/${w.address}`) });
    }
    const markets = peekQuery<Market[]>('markets') ?? [];
    for (const m of [...markets].sort((a, b) => b.volume24h - a.volume24h).slice(0, 80))
      out.push({ id: `m${m.coin}`, group: 'Markets', label: `${m.coin}-PERP`, hint: `$${fmtCompact(m.volume24h)} vol`, icon: 'markets', keywords: m.coin, run: go(`/markets/${encodeURIComponent(m.coin)}`) });
    for (const r of LEADERBOARD.rows.slice(0, 60)) {
      const alias = state.walletAliases[r.address.toLowerCase()];
      const label = alias || leaderName(r);
      out.push({ id: `t${r.address}`, group: 'Traders', label, hint: `#${r.rank} · ${shortAddr(r.address)}`, icon: 'explore', keywords: `${label} ${r.name ?? ''} ${r.address}`, run: go(`/wallets/${r.address}`) });
    }
    out.push(
      { id: 'a-rule', group: 'Actions', label: 'Create alert rule', icon: 'add', keywords: 'new alert rule threshold', run: go('/alerts/new') },
      { id: 'a-cmp', group: 'Actions', label: 'Compare live desk wallets', icon: 'compare', keywords: 'compare desk side by side', run: go(`/compare?w=${WALLETS.slice(0, 4).map((w) => w.address).join(',')}`) },
      { id: 'a-wl', group: 'Actions', label: 'New watchlist', icon: 'bookmark', keywords: 'create list', run: go('/watchlists?new=1') },
      { id: 'a-inv', group: 'Actions', label: 'Invite a teammate', icon: 'team', keywords: 'member invite', run: go('/settings/team?invite=1') },
      { id: 'a-key', group: 'Actions', label: 'Create API key', icon: 'key', keywords: 'token developer', run: go('/settings/api-keys?new=1') },
      { id: 'a-diag', group: 'Actions', label: 'Open diagnostics & timings', icon: 'pulse', keywords: 'diagnostics telemetry latency', run: go('/settings/diagnostics') },
      { id: 'a-theme', group: 'Actions', label: `Switch to ${t.scheme === 'dark' ? 'light' : 'dark'} theme`, icon: t.scheme === 'dark' ? 'sun' : 'moon', keywords: 'theme appearance dark light', run: () => appearance.setPreference(t.scheme === 'dark' ? 'light' : 'dark') },
      { id: 'a-site', group: 'Actions', label: 'Open marketing site', icon: 'globe', keywords: 'home landing website', run: () => router.push('/' as Href) },
      { id: 'a-out', group: 'Actions', label: 'Sign out', icon: 'logout', keywords: 'logout exit', run: () => signOut('signout') },
    );
    return out;
  }, [router, paths, appearance, t.scheme, signOut, state.walletAliases]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (ADDRESS_RE.test(query.trim())) {
      const a = query.trim().toLowerCase();
      return [{ id: 'addr', group: 'Go to address', label: `Open wallet ${shortAddr(a, 8, 6)}`, icon: 'wallet', keywords: a, run: () => router.push(paths.wallet(a) as Href) } as Command];
    }
    if (!q) return commands.filter((c) => c.group === 'Pages' || c.group === 'Live wallets' || c.group === 'Actions').slice(0, 14);
    const terms = q.split(/\s+/);
    return commands
      .map((c) => {
        const hay = `${c.label} ${c.keywords}`.toLowerCase();
        if (!terms.every((x) => hay.includes(x))) return null;
        const score = (c.label.toLowerCase().startsWith(q) ? 0 : 1) + (c.group === 'Pages' ? 0 : c.group === 'Actions' ? 0.2 : 0.5);
        return { c, score };
      })
      .filter((x): x is { c: Command; score: number } => !!x)
      .sort((a, b) => a.score - b.score)
      .slice(0, 30)
      .map((x) => x.c);
  }, [query, commands, router, paths]);

  const close = () => {
    setQuery('');
    setCursor(0);
    onClose();
  };
  const run = (c: Command | undefined) => {
    if (!c) return;
    close();
    c.run();
  };

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close search" />
        <View style={[styles.panel, enter.pop]} role="dialog" aria-label="Command palette">
          <View style={styles.inputRow}>
            <Icon name="search" size={19} color={t.palette.muted} />
            <TextInput
              value={query}
              onChangeText={(v) => {
                setQuery(v);
                setCursor(0);
              }}
              autoFocus
              placeholder="Search pages, wallets, markets — or paste an address"
              placeholderTextColor={t.palette.faint}
              style={styles.input}
              accessibilityLabel="Search"
              onSubmitEditing={() => run(results[cursor])}
              onKeyPress={(e) => {
                const k = e.nativeEvent.key;
                if (k === 'ArrowDown') setCursor((c) => Math.min(results.length - 1, c + 1));
                else if (k === 'ArrowUp') setCursor((c) => Math.max(0, c - 1));
                else if (k === 'Escape') close();
              }}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Kbd>esc</Kbd>
          </View>
          <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled" accessibilityRole="list">
            {results.length === 0 ? <Text style={[t.type.meta, { padding: space.xl, textAlign: 'center' }]}>No matches. Try a ticker (BTC), a page (billing) or paste a 0x address.</Text> : null}
            {results.map((c, i) => {
              const header = i === 0 || results[i - 1].group !== c.group ? c.group : null;
              const active = i === cursor;
              return (
                <View key={c.id} role="listitem">
                  {header ? <Text style={styles.group}>{header}</Text> : null}
                  <Pressable
                    onPress={() => run(c)}
                    onHoverIn={() => setCursor(i)}
                    accessibilityRole="button"
                    style={({ hovered }: PressState) => [styles.item, (active || hovered) && { backgroundColor: t.palette.board }]}
                  >
                    <Icon name={c.icon} size={17} color={active ? t.palette.accentText : t.palette.muted} />
                    <Text style={styles.itemText} numberOfLines={1}>
                      {c.label}
                    </Text>
                    {c.hint ? <Text style={t.type.figureMeta}>{c.hint}</Text> : null}
                    {active ? <Icon name="arrowRight" size={14} color={t.palette.muted} /> : null}
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
          <View style={styles.footer}>
            <Text style={t.type.small}>
              <Kbd>↑</Kbd> <Kbd>↓</Kbd> to move · <Kbd>↵</Kbd> to open
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    backdrop: {
      flex: 1,
      backgroundColor: '#05070bb3',
      alignItems: 'center',
      paddingTop: '12%',
      paddingHorizontal: space.lg,
      ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(8px)' } as unknown as ViewStyle) : null),
    },
    panel: {
      width: 640,
      maxWidth: '100%',
      backgroundColor: p.surface,
      borderRadius: radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      overflow: 'hidden',
      shadowColor: '#000',
      shadowOpacity: 0.45,
      shadowRadius: 40,
      shadowOffset: { width: 0, height: 20 },
    },
    inputRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, height: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border },
    input: { flex: 1, fontFamily: font.sans, fontSize: 16, color: p.fg, outlineStyle: 'none' } as never,
    group: { ...t.type.section, fontSize: 10.5, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: 4 },
    item: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, height: 42, marginHorizontal: 6, borderRadius: radius.sm },
    itemText: { flex: 1, fontFamily: font.sans, fontSize: 14, color: p.fg },
    footer: { paddingHorizontal: space.lg, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border, backgroundColor: p.board },
  };
});
