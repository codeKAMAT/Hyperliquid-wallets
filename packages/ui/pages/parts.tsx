import * as Clipboard from 'expo-clipboard';
import { findWallet } from '@wallet-monitor/core/domain/config';
import { fmtUsd, shortAddr } from '@wallet-monitor/core/saas/format';
import { findLeader, leaderName } from '@wallet-monitor/core/saas/leaderboard';
import { useWorkspace } from '@wallet-monitor/core/saas/workspace';
import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Icon } from '../components';
import { AddressAvatar } from '../ds/Badge';
import { useToast } from '../ds/Overlay';
import { useTheme } from '../ThemeProvider';
import { font, inkFor, radius } from '../theme';

/** The best human name we have for an address: custom workspace alias, live label, leaderboard name, or short address. */
export function walletName(address: string, aliases?: Readonly<Record<string, string>>): string {
  const alias = aliases?.[address.toLowerCase()];
  if (alias) return alias;
  const live = findWallet(address);
  if (live) return live.label;
  const leader = findLeader(address);
  return leader ? leaderName(leader) : shortAddr(address);
}

/** Reactive wallet display name respecting workspace custom aliases. */
export function useWalletName(address: string): string {
  const { state } = useWorkspace();
  return walletName(address, state.walletAliases);
}

/** Avatar + name + short address, the standard way to show a wallet in lists. */
export function WalletIdentity({ address, name, size = 32, sub }: { address: string; name?: string; size?: number; sub?: string }) {
  const t = useTheme();
  const resolved = useWalletName(address);
  const display = name ?? resolved;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 }}>
      <AddressAvatar address={address} size={size} />
      <View style={{ minWidth: 0, flexShrink: 1 }}>
        <Text style={[t.type.label, { color: t.palette.fg, fontWeight: '600' }]} numberOfLines={1}>
          {display}
        </Text>
        <Text style={t.type.figureMeta} numberOfLines={1}>
          {sub ?? shortAddr(address)}
        </Text>
      </View>
    </View>
  );
}

/** Copies the full value; confirms with a check and a toast. */
export function CopyButton({ value, label = 'Copy', what = 'Address' }: { value: string; label?: string; what?: string }) {
  const t = useTheme();
  const toast = useToast();
  const [done, setDone] = useState(false);
  return (
    <Pressable
      onPress={() => {
        void Clipboard.setStringAsync(value);
        setDone(true);
        toast.show({ title: `${what} copied` });
        setTimeout(() => setDone(false), 1500);
      }}
      accessibilityRole="button"
      accessibilityLabel={`Copy ${what.toLowerCase()}`}
      hitSlop={6}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: radius.sm,
        backgroundColor: hovered ? t.palette.board : 'transparent',
      })}
    >
      <Icon name={done ? 'check' : 'copy'} size={14} color={done ? t.palette.upText : t.palette.muted} />
      <Text style={{ fontFamily: font.sans, fontSize: 12, color: t.palette.muted, fontWeight: '500' }}>{done ? 'Copied' : label}</Text>
    </Pressable>
  );
}

/** Signed money in buy/sell colour. */
export function Money({ value, compact, size = 13, sign = true, strong }: { value: number; compact?: boolean; size?: number; sign?: boolean; strong?: boolean }) {
  const t = useTheme();
  const color = value > 0 ? t.palette.upText : value < 0 ? t.palette.downText : t.palette.muted;
  return (
    <Text style={{ fontFamily: font.mono, fontSize: size, color, fontWeight: strong ? '500' : '400', fontVariant: ['tabular-nums'] }} numberOfLines={1}>
      {fmtUsd(value, { sign, compact })}
    </Text>
  );
}

/**
 * Round market glyph (no third-party logos). At 32px and up it carries the ticker; smaller, it
 * carries the first letter, since a four-letter ticker at 7px is noise and the name sits beside it.
 */
export function CoinGlyph({ coin, size = 28 }: { coin: string; size?: number }) {
  const t = useTheme();
  let h = 0;
  for (let i = 0; i < coin.length; i++) h = (h * 31 + coin.charCodeAt(i)) >>> 0;
  const colors = [t.palette.brand, t.palette.up, t.palette.gold, t.palette.violet, t.palette.cyan, t.palette.down];
  const c = colors[h % colors.length];
  const ticker = coin.replace(/^k/, '');
  const small = size < 32;
  const text = small ? ticker.slice(0, 1) : ticker.slice(0, 4);
  const fontSize = Math.round(size * (small ? 0.46 : text.length > 3 ? 0.28 : 0.34));
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: `${c}24`, alignItems: 'center', justifyContent: 'center' }} aria-hidden>
      <Text style={{ fontFamily: small ? font.sans : font.mono, fontWeight: '600', fontSize, lineHeight: Math.round(fontSize * 1.2), color: inkFor(c, t.scheme) }}>{text}</Text>
    </View>
  );
}

/** Small "Long" / "Short" tag. */
export function SideBadge({ side }: { side: 'long' | 'short' }) {
  const t = useTheme();
  const long = side === 'long';
  return (
    <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.sm, backgroundColor: long ? t.palette.upTint : t.palette.downTint }}>
      <Text style={{ fontFamily: font.sans, fontSize: 11.5, fontWeight: '600', color: long ? t.palette.upText : t.palette.downText }}>{long ? 'Long' : 'Short'}</Text>
    </View>
  );
}

/** "Data: Hyperliquid · updated 12s ago" footnote for live figures. */
export function SourceNote({ text }: { text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon name="info" size={13} color={t.palette.faint} />
      <Text style={t.type.small}>{text}</Text>
    </View>
  );
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Trigger a CSV download on web; returns false on native so callers can show a message. */
export function downloadCsv(filename: string, headers: readonly string[], rows: readonly (readonly (string | number)[])[]): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  const text = `${headers.map(csvCell).join(',')}\n${rows.map((r) => r.map(csvCell).join(',')).join('\n')}`;
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
