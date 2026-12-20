import { SymbolView } from 'expo-symbols';
import React, { memo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import type { Gap } from '@wallet-monitor/core/data/repositories/walletRepository';
import { formatPrice } from '@wallet-monitor/core/domain/decimal';
import type { Fill, Side, SideFilter } from '@wallet-monitor/core/domain/fills';
import { formatDateTime, sideLabel } from '@wallet-monitor/core/shared/format';
import type { BannerView, Tone } from '@wallet-monitor/core/viewmodels/connectionStatus';
import { FlowView, monogram, sizeAtPrice } from '@wallet-monitor/core/viewmodels/presenters';
import { EntranceFlash, LiveBeacon } from './motion';
import { makeStyles, useTheme } from './ThemeProvider';
import { font, radius, sideTint, space } from './theme';

// ------------------------------------------------------------------ icons

/** Platform-native icons: SF Symbols on iOS, Material Symbols on Android and web (bundled font). */
const ICONS = {
  bell: { ios: 'bell', android: 'notifications', web: 'notifications' },
  account: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
  copy: { ios: 'doc.on.doc', android: 'content_copy', web: 'content_copy' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  overview: { ios: 'square.grid.2x2', android: 'dashboard', web: 'dashboard' },
  sun: { ios: 'sun.max', android: 'light_mode', web: 'light_mode' },
  moon: { ios: 'moon', android: 'dark_mode', web: 'dark_mode' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  home: { ios: 'house', android: 'home', web: 'home' },
  wallet: { ios: 'wallet.pass', android: 'account_balance_wallet', web: 'account_balance_wallet' },
  bolt: { ios: 'bolt', android: 'bolt', web: 'bolt' },
  explore: { ios: 'safari', android: 'explore', web: 'explore' },
  markets: { ios: 'chart.bar.xaxis', android: 'candlestick_chart', web: 'candlestick_chart' },
  compare: { ios: 'arrow.left.arrow.right', android: 'compare_arrows', web: 'compare_arrows' },
  inbox: { ios: 'tray', android: 'inbox', web: 'inbox' },
  rules: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' },
  reports: { ios: 'doc.text', android: 'description', web: 'description' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  person: { ios: 'person', android: 'person', web: 'person' },
  lock: { ios: 'lock', android: 'lock', web: 'lock' },
  palette: { ios: 'paintpalette', android: 'palette', web: 'palette' },
  key: { ios: 'key', android: 'key', web: 'key' },
  plug: { ios: 'puzzlepiece.extension', android: 'extension', web: 'extension' },
  card: { ios: 'creditcard', android: 'credit_card', web: 'credit_card' },
  team: { ios: 'person.2', android: 'group', web: 'group' },
  history: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
  warning: { ios: 'exclamationmark.triangle', android: 'warning', web: 'warning' },
  add: { ios: 'plus', android: 'add', web: 'add' },
  more: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  arrowUp: { ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' },
  arrowDown: { ios: 'arrow.down', android: 'arrow_downward', web: 'arrow_downward' },
  arrowRight: { ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' },
  external: { ios: 'arrow.up.right.square', android: 'open_in_new', web: 'open_in_new' },
  star: { ios: 'star', android: 'star', web: 'star' },
  starFill: { ios: 'star.fill', android: 'star', web: 'star' },
  filter: { ios: 'line.3.horizontal.decrease', android: 'filter_list', web: 'filter_list' },
  download: { ios: 'arrow.down.to.line', android: 'download', web: 'download' },
  upload: { ios: 'arrow.up.to.line', android: 'upload', web: 'upload' },
  mail: { ios: 'envelope', android: 'mail', web: 'mail' },
  link: { ios: 'link', android: 'link', web: 'link' },
  checkCircle: { ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  help: { ios: 'questionmark.circle', android: 'help', web: 'help' },
  menu: { ios: 'line.3.horizontal', android: 'menu', web: 'menu' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  play: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause', web: 'pause' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' },
  shield: { ios: 'shield', android: 'shield', web: 'shield' },
  globe: { ios: 'globe', android: 'language', web: 'language' },
  chat: { ios: 'message', android: 'chat', web: 'chat' },
  code: { ios: 'chevron.left.forwardslash.chevron.right', android: 'code', web: 'code' },
  bookmark: { ios: 'bookmark', android: 'bookmark', web: 'bookmark' },
  trendUp: { ios: 'chart.line.uptrend.xyaxis', android: 'trending_up', web: 'trending_up' },
  trendDown: { ios: 'chart.line.downtrend.xyaxis', android: 'trending_down', web: 'trending_down' },
  clock: { ios: 'clock', android: 'schedule', web: 'schedule' },
  calendar: { ios: 'calendar', android: 'calendar_today', web: 'calendar_today' },
  eye: { ios: 'eye', android: 'visibility', web: 'visibility' },
  eyeOff: { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' },
  sparkle: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  doc: { ios: 'book', android: 'menu_book', web: 'menu_book' },
  phone: { ios: 'iphone', android: 'smartphone', web: 'smartphone' },
  desktop: { ios: 'desktopcomputer', android: 'computer', web: 'computer' },
  send: { ios: 'paperplane', android: 'send', web: 'send' },
  building: { ios: 'building.2', android: 'apartment', web: 'apartment' },
  rocket: { ios: 'paperplane.circle', android: 'rocket_launch', web: 'rocket_launch' },
  note: { ios: 'note.text', android: 'sticky_note_2', web: 'sticky_note_2' },
  layers: { ios: 'square.3.layers.3d', android: 'layers', web: 'layers' },
  pulse: { ios: 'waveform.path.ecg', android: 'monitoring', web: 'monitoring' },
  command: { ios: 'command', android: 'keyboard_command_key', web: 'keyboard_command_key' },
  grid: { ios: 'square.grid.3x3', android: 'apps', web: 'apps' },
  list: { ios: 'list.bullet', android: 'list', web: 'list' },
  flag: { ios: 'flag', android: 'flag', web: 'flag' },
  target: { ios: 'scope', android: 'my_location', web: 'my_location' },
  gift: { ios: 'gift', android: 'redeem', web: 'redeem' },
  heart: { ios: 'heart', android: 'favorite', web: 'favorite' },
  server: { ios: 'server.rack', android: 'dns', web: 'dns' },
  fingerprint: { ios: 'touchid', android: 'fingerprint', web: 'fingerprint' },
  sliders: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' },
  trade: { ios: 'arrow.left.arrow.right.circle', android: 'swap_horiz', web: 'swap_horiz' },
  portfolio: { ios: 'chart.pie', android: 'pie_chart', web: 'pie_chart' },
  copyTrade: { ios: 'person.2.badge.gearshape', android: 'group_add', web: 'group_add' },
  school: { ios: 'graduationcap', android: 'school', web: 'school' },
  trophy: { ios: 'trophy', android: 'emoji_events', web: 'emoji_events' },
  bank: { ios: 'building.columns', android: 'account_balance', web: 'account_balance' },
  receipt: { ios: 'doc.plaintext', android: 'receipt_long', web: 'receipt_long' },
  percent: { ios: 'percent', android: 'percent', web: 'percent' },
  lightbulb: { ios: 'lightbulb', android: 'lightbulb', web: 'lightbulb' },
  coins: { ios: 'dollarsign.circle', android: 'paid', web: 'paid' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const t = useTheme();
  return (
    <SymbolView
      name={ICONS[name]}
      size={size}
      tintColor={color ?? t.palette.fg}
      aria-hidden
    />
  );
}

/** Header icon button with an optional unread count; the label is what screen readers announce. */
export function IconButton({ icon, label, onPress, count }: { icon: IconName; label: string; onPress: () => void; count?: number }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.iconButton, (pressed || hovered) && styles.iconButtonPressed]}
    >
      <Icon name={icon} size={22} />
      {count ? (
        <View style={styles.iconBadge}>
          <CountBadge count={count} />
        </View>
      ) : null}
    </Pressable>
  );
}

// ------------------------------------------------------------------ status

/** Small coloured dot; the label is announced ("Status: Live"), so colour is never the only cue. */
export function StatusDot({ tone, label, size = 8, ring, pulse }: { tone: Tone; label: string; size?: number; ring?: boolean; pulse?: boolean }) {
  const t = useTheme();
  const outer = ring ? size + 4 : size;
  const active = pulse ?? tone === 'ok';
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Status: ${label}`}
      style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}
    >
      {active ? <LiveBeacon color={t.tone[tone].dot} size={outer} /> : null}
      <View
        style={[
          { width: outer, height: outer, borderRadius: outer / 2, backgroundColor: t.tone[tone].dot },
          ring && { borderWidth: 2, borderColor: t.palette.bg },
        ]}
      />
    </View>
  );
}

/** Dot + label as a compact tinted pill ("● Live", "● Reconnecting"). */
export function StatusText({ tone, label }: { tone: Tone; label: string }) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.statusText, { backgroundColor: t.tone[tone].bg }]}>
      <StatusDot tone={tone} label={label} size={6} />
      <Text style={[styles.statusLabel, { color: t.tone[tone].fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

// ------------------------------------------------------------------ identity

/** Wallet monogram ("T1") with an optional status dot on its corner. */
export function Monogram({ label, size = 40, status }: { label: string; size?: number; status?: { tone: Tone; label: string } }) {
  const styles = useStyles();
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.monogram, { width: size, height: size, borderRadius: size / 2 }]}>
        <Text style={[styles.monogramText, { fontSize: Math.round(size * 0.34) }]} aria-hidden>
          {monogram(label)}
        </Text>
      </View>
      {status ? (
        <View style={styles.monogramDot}>
          <StatusDot tone={status.tone} label={status.label} size={9} ring />
        </View>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ market marks

/** Recent prints as bars (oldest to newest; colour = side, height = value). Used as the app mark. */
export const FlowStrip = memo(function FlowStrip({ flow, height = 22, bar = 4, gap = 2 }: { flow: FlowView; height?: number; bar?: number; gap?: number }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap }} accessible accessibilityRole="image" accessibilityLabel={flow.accessibilityLabel}>
      {flow.bars.map((b) => (
        <View
          key={b.key}
          style={{
            width: bar,
            height: Math.max(3, Math.round(3 + b.level * (height - 3))),
            borderRadius: bar / 2,
            backgroundColor: b.side === 'B' ? t.palette.up : t.palette.down,
          }}
        />
      ))}
    </View>
  );
});

/**
 * Buying vs selling in a wallet's recent trades, as one split bar plus "62% buys" (the same idea
 * as a consensus bar). The spoken label gives the counts.
 */
export const PressureBar = memo(function PressureBar({ flow, width = 88 }: { flow: FlowView; width?: number }) {
  const t = useTheme();
  const styles = useStyles();
  const total = flow.buys + flow.sells;
  if (total === 0) return null;
  const share = Math.round((flow.buys / total) * 100);
  return (
    <View style={styles.pressure} accessible accessibilityRole="image" accessibilityLabel={flow.accessibilityLabel}>
      <View style={[styles.pressureTrack, { width }]}>
        {flow.buys > 0 ? <View style={{ flex: flow.buys, backgroundColor: t.palette.up }} /> : null}
        {flow.sells > 0 ? <View style={{ flex: flow.sells, backgroundColor: t.palette.down }} /> : null}
      </View>
      <Text style={styles.pressureText} numberOfLines={1}>
        {share}% buys
      </Text>
    </View>
  );
});

/** "Buy" / "Sell" tag: the execution side, in words and colour. */
export function SideTag({ side }: { side: Side }) {
  const t = useTheme();
  const styles = useStyles();
  const buy = side === 'B';
  return (
    <View style={[styles.sideTag, { backgroundColor: sideTint(t.palette, side) }]}>
      <Text style={[styles.sideTagText, { color: buy ? t.palette.upText : t.palette.downText }]}>{sideLabel(side)}</Text>
    </View>
  );
}

// ------------------------------------------------------------------ small parts

export function Chip({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'accent' | 'bad' | 'warn' }) {
  const t = useTheme();
  const styles = useStyles();
  const look = {
    neutral: { bg: t.palette.board, fg: t.palette.muted },
    // Alerts wear the brand colour, so a wallet with an alert is easy to spot.
    accent: { bg: t.palette.accentTint, fg: t.palette.accentText },
    bad: { bg: t.tone.bad.bg, fg: t.tone.bad.fg },
    warn: { bg: t.tone.warn.bg, fg: t.tone.warn.fg },
  }[tone];
  return (
    <View style={[styles.chip, { backgroundColor: look.bg }]}>
      <Text style={[styles.chipText, { color: look.fg }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

/** Unread count ("3", "99+"). Renders nothing for 0. */
export function CountBadge({ count }: { count: number }) {
  const styles = useStyles();
  if (count <= 0) return null;
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

/** Trailing chevron that marks a row as something you can open (drawn, so it's crisp everywhere). */
export function Chevron({ color }: { color?: string }) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.chevronBox} aria-hidden>
      <View style={[styles.chevron, { borderColor: color ?? t.palette.faint }]} />
    </View>
  );
}

export function Banner({ tone, text, action }: { tone: Tone; text: string; action?: { label: string; onPress: () => void } }) {
  const t = useTheme();
  const styles = useStyles();
  const c = t.tone[tone];
  return (
    <View style={[styles.banner, { backgroundColor: c.bg }]} accessibilityRole="alert">
      <View style={[styles.bannerDot, { backgroundColor: c.dot }]} />
      <Text style={[styles.bannerText, { color: c.fg }]}>{text}</Text>
      {action ? (
        <Pressable onPress={action.onPress} hitSlop={10} accessibilityRole="button" style={styles.bannerAction}>
          <Text style={[styles.bannerActionText, { color: c.fg }]}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** App-wide connection state (see useConnectionViewModel). Renders nothing when all is normal. */
export function ConnectionBanner({ banner, onRetry }: { banner: BannerView | null; onRetry: () => void }) {
  if (!banner) return null;
  return <Banner tone={banner.tone} text={banner.text} action={banner.canRetry ? { label: 'Retry now', onPress: onRetry } : undefined} />;
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
  style,
  accessibilityHint,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  style?: ViewStyle;
  accessibilityHint?: string;
}) {
  const t = useTheme();
  const styles = useStyles();
  const look = {
    primary: { bg: t.palette.brand, fg: t.palette.onBrand, border: t.palette.brand },
    secondary: { bg: 'transparent', fg: t.palette.fg, border: t.palette.border },
    danger: { bg: 'transparent', fg: t.palette.downText, border: t.palette.down },
  }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityHint={accessibilityHint}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.button,
        {
          backgroundColor:
            hovered && !pressed && !disabled
              ? kind === 'secondary'
                ? t.palette.board
                : kind === 'danger'
                  ? t.palette.downTint
                  : look.bg
              : look.bg,
          borderColor: look.border,
          opacity: disabled ? 0.45 : pressed ? 0.8 : hovered && kind === 'primary' ? 0.92 : 1,
        },
        style,
      ]}
    >
      <Text style={[styles.buttonText, { color: look.fg }]}>{title}</Text>
    </Pressable>
  );
}

/** Segmented control (single choice), announced as a radio group. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel?: string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const SIDE_OPTIONS: readonly { value: SideFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'B', label: 'Buy' },
  { value: 'A', label: 'Sell' },
];

export function SideSegmented({ value, onChange }: { value: SideFilter; onChange: (v: SideFilter) => void }) {
  return <Segmented options={SIDE_OPTIONS} value={value} onChange={onChange} accessibilityLabel="Filter by side" />;
}

// ------------------------------------------------------------------ trade tape

export const ROW_HEIGHT = 64;
/** Desktop trade table row (fixed height, so the list can still use getItemLayout). */
export const TABLE_ROW_HEIGHT = 48;

/** Column headers for the desktop trade table; widths match FillRow's "table" variant. */
export function TradeTableHeader() {
  const styles = useStyles();
  return (
    <View style={styles.tableHead} aria-hidden>
      <Text style={[styles.th, styles.colSide]}>Side</Text>
      <Text style={[styles.th, styles.colCoin]}>Symbol</Text>
      <Text style={[styles.th, styles.colDir]}>Direction</Text>
      <Text style={[styles.th, styles.colNum]}>Size</Text>
      <Text style={[styles.th, styles.colNum]}>Price</Text>
      <Text style={[styles.th, styles.colNum]}>Notional</Text>
      <Text style={[styles.th, styles.colTime]}>Time</Text>
    </View>
  );
}

/**
 * One print in the tape (fixed height, enables getItemLayout): side tag, symbol, size @ price and
 * direction; value and time on the right. Text is validated API data.
 */
export const FillRow = memo(function FillRow({
  fill,
  dayStart,
  onFirstLayout,
  variant = 'list',
  fresh = false,
}: {
  fill: Fill;
  dayStart: number;
  onFirstLayout?: () => void;
  variant?: 'list' | 'table';
  /** Just arrived: play the arrival highlight once (rendered beneath the row's content). */
  fresh?: boolean;
}) {
  const t = useTheme();
  const styles = useStyles();
  const [arrived] = useState(fresh);
  const flash = arrived ? <EntranceFlash color={sideTint(t.palette, fill.side)} /> : null;
  const label = `${sideLabel(fill.side)} ${fill.sz} ${fill.coin} at ${formatPrice(fill.px)}, worth ${fill.notionalText}, ${formatDateTime(fill.time, dayStart)}${fill.dir ? `, ${fill.dir}` : ''}${fill.liquidation ? ', liquidation' : ''}`;
  if (variant === 'table') {
    return (
      <View style={[styles.row, styles.tableRow]} onLayout={onFirstLayout} accessible role="group" accessibilityLabel={label}>
        {flash}
        <View style={styles.colSide}>
          <SideTag side={fill.side} />
        </View>
        <View style={[styles.colCoin, styles.rowLine]}>
          <Text style={styles.coin} numberOfLines={1}>
            {fill.coin}
          </Text>
          {fill.liquidation ? <Chip text="Liq." tone="bad" /> : null}
        </View>
        <Text style={[styles.td, styles.colDir]} numberOfLines={1}>
          {fill.dir || '—'}
        </Text>
        <Text style={[styles.tdNum, styles.colNum]} numberOfLines={1}>
          {fill.sz}
        </Text>
        <Text style={[styles.tdNum, styles.colNum]} numberOfLines={1}>
          {formatPrice(fill.px)}
        </Text>
        <Text style={[styles.tdNum, styles.tdStrong, styles.colNum]} numberOfLines={1}>
          {fill.notionalText}
        </Text>
        <Text style={[styles.tdNum, styles.colTime]} numberOfLines={1}>
          {formatDateTime(fill.time, dayStart)}
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.row} onLayout={onFirstLayout} accessible role="group" accessibilityLabel={label}>
      {flash}
      <SideTag side={fill.side} />
      <View style={styles.rowMain}>
        <View style={styles.rowLine}>
          <Text style={styles.coin} numberOfLines={1}>
            {fill.coin}
          </Text>
          {fill.liquidation ? <Chip text="Liquidation" tone="bad" /> : null}
        </View>
        <Text style={styles.rowSub} numberOfLines={1}>
          {sizeAtPrice(fill)}
          {fill.dir ? <Text style={styles.rowDir}>{`  ${fill.dir}`}</Text> : null}
        </Text>
      </View>
      <View style={styles.rowRight}>
        <Text style={styles.rowValue} numberOfLines={1}>
          {fill.notionalText}
        </Text>
        <Text style={styles.rowTime} numberOfLines={1}>
          {formatDateTime(fill.time, dayStart)}
        </Text>
      </View>
    </View>
  );
});

export const GapRow = memo(function GapRow({ gap, height = ROW_HEIGHT }: { gap: Gap; height?: number }) {
  const styles = useStyles();
  return (
    <View style={[styles.row, styles.gapRow, { height }]} accessibilityRole="alert">
      <View style={styles.gapBar} />
      <Text style={styles.gapText} numberOfLines={3}>
        Missing activity after {formatDateTime(gap.from)}
        {gap.to ? ` until ${formatDateTime(gap.to)}` : ''}. {gap.reason}
      </Text>
    </View>
  );
});

export function CenterMessage({ title, body, loading, children }: { title: string; body?: string; loading?: boolean; children?: React.ReactNode }) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.center}>
      {loading ? <ActivityIndicator color={t.palette.muted} style={{ marginBottom: space.md }} /> : null}
      <Text style={styles.centerTitle}>{title}</Text>
      {body ? <Text style={styles.centerBody}>{body}</Text> : null}
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    iconButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'transparent' },
    iconButtonPressed: { backgroundColor: p.board, borderColor: p.border },
    iconBadge: { position: 'absolute', top: 1, right: -1 },
    statusText: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
    statusLabel: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, fontWeight: '600' },
    monogram: { backgroundColor: p.board, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, alignItems: 'center', justifyContent: 'center' },
    monogramText: { fontFamily: font.mono, color: p.fg, fontWeight: '500' },
    monogramDot: { position: 'absolute', right: -3, bottom: -3 },
    pressure: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    pressureTrack: { height: 5, borderRadius: 3, overflow: 'hidden', flexDirection: 'row', gap: 2 },
    pressureText: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: p.muted, fontVariant: ['tabular-nums'] },
    sideTag: { width: 44, paddingVertical: 3, borderRadius: radius.sm, alignItems: 'center' },
    sideTagText: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, fontWeight: '600' },
    chip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.sm, alignSelf: 'center' },
    chipText: { fontFamily: font.mono, fontSize: 11, lineHeight: 16, fontWeight: '500' },
    badge: { minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: p.brand, alignItems: 'center', justifyContent: 'center' },
    badgeText: { fontFamily: font.mono, color: p.onBrand, fontSize: 11, fontWeight: '500' },
    chevronBox: { width: 14, height: 14, alignItems: 'center', justifyContent: 'center' },
    chevron: { width: 8, height: 8, borderTopWidth: 1.6, borderRightWidth: 1.6, transform: [{ rotate: '45deg' }], marginLeft: -3 },
    banner: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingVertical: 10, gap: 10 },
    bannerDot: { width: 6, height: 6, borderRadius: 3 },
    bannerText: { flex: 1, fontFamily: font.sans, fontSize: 13, lineHeight: 18 },
    bannerAction: { paddingVertical: 2 },
    bannerActionText: { fontFamily: font.sans, fontSize: 13, fontWeight: '600' },
    button: { minHeight: 48, paddingHorizontal: space.lg, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    buttonText: { fontFamily: font.sans, fontSize: 15, fontWeight: '600' },
    segmented: { flexDirection: 'row', backgroundColor: p.board, borderRadius: radius.md, padding: 3 },
    segment: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 7, alignItems: 'center' },
    segmentSelected: {
      backgroundColor: t.scheme === 'dark' ? p.raised : p.surface,
      shadowColor: p.shadow,
      shadowOpacity: t.scheme === 'dark' ? 0 : 0.08,
      shadowRadius: 2,
      shadowOffset: { width: 0, height: 1 },
      elevation: t.scheme === 'dark' ? 0 : 1,
    },
    segmentText: { fontFamily: font.sans, fontSize: 14, color: p.muted, fontWeight: '500' },
    segmentTextSelected: { color: p.fg },
    row: {
      height: ROW_HEIGHT,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.lg,
      backgroundColor: p.bg,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: p.line,
    },
    rowMain: { flex: 1, minWidth: 0, gap: 2 },
    rowLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    coin: { fontFamily: font.sans, fontSize: 15, lineHeight: 20, fontWeight: '600', color: p.fg, flexShrink: 1 },
    rowSub: { fontFamily: font.mono, fontSize: 12, lineHeight: 17, color: p.muted, fontVariant: ['tabular-nums'] },
    rowDir: { fontFamily: font.sans, fontSize: 12, color: p.muted },
    rowRight: { alignItems: 'flex-end', gap: 2 },
    rowValue: { fontFamily: font.mono, fontSize: 15, lineHeight: 20, fontWeight: '500', color: p.fg, fontVariant: ['tabular-nums'] },
    rowTime: { fontFamily: font.mono, fontSize: 12, lineHeight: 17, color: p.muted, fontVariant: ['tabular-nums'] },
    tableRow: { height: TABLE_ROW_HEIGHT, gap: space.lg, paddingHorizontal: space.xl, backgroundColor: p.surface },
    tableHead: {
      height: 38,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.lg,
      paddingHorizontal: space.xl,
      backgroundColor: p.board,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    th: { ...t.type.section, fontSize: 10.5 },
    td: { fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: p.fg2 },
    tdNum: { fontFamily: font.mono, fontSize: 13, lineHeight: 18, color: p.fg2, textAlign: 'right', fontVariant: ['tabular-nums'] },
    tdStrong: { color: p.fg, fontWeight: '500' },
    colSide: { width: 56 },
    colCoin: { flex: 1.1, minWidth: 0 },
    colDir: { flex: 1.3, minWidth: 0 },
    colNum: { flex: 1, minWidth: 0, textAlign: 'right' },
    colTime: { flex: 1, minWidth: 0, textAlign: 'right' },
    gapRow: { backgroundColor: p.goldTint },
    gapBar: { width: 3, height: 30, borderRadius: 2, backgroundColor: p.gold },
    gapText: { fontFamily: font.sans, color: t.warnText, fontSize: 12, lineHeight: 16, flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
    centerTitle: { fontFamily: font.sans, fontSize: 22, lineHeight: 28, fontWeight: '400', color: p.fg, textAlign: 'center' },
    centerBody: { fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: p.muted, textAlign: 'center', marginTop: 6, maxWidth: 420 },
  };
});
