import { rng } from '@wallet-monitor/core/saas/demo';
import { Icon, type IconName } from '@wallet-monitor/ui/components';
import { AddressAvatar, Avatar, AvatarGroup, Badge, Delta, Kbd } from '@wallet-monitor/ui/ds/Badge';
import { Button } from '@wallet-monitor/ui/ds/Button';
import { AreaChart, BarChart, CandleChart, type CandleDatum, Donut, Heatmap, Sparkline } from '@wallet-monitor/ui/ds/charts';
import { Callout, EmptyState, Meter, Skeleton, Stat, Stepper } from '@wallet-monitor/ui/ds/Feedback';
import { Checkbox, CodeInput, RadioCards, Select, Switch, TextField } from '@wallet-monitor/ui/ds/Field';
import { LogoMark } from '@wallet-monitor/ui/ds/Logo';
import { Dialog, Menu, useToast } from '@wallet-monitor/ui/ds/Overlay';
import { Card } from '@wallet-monitor/ui/ds/Surface';
import { Cell, DataTable } from '@wallet-monitor/ui/ds/Table';
import { Pills, Tabs } from '@wallet-monitor/ui/ds/Tabs';
import { AnimatedNumber, LiveBeacon, SignalWave, SpotlightSurface, wakeTag } from '@wallet-monitor/ui/motion';
import { useBreakpoint } from '@wallet-monitor/ui/responsive';
import { useAppearance, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { radius, seriesColors, space } from '@wallet-monitor/ui/theme';
import React, { useId, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Columns, Container, PageHero, usePageTitle } from './ui';

const SECTIONS = ['Foundations', 'Inputs', 'Display', 'Feedback', 'Data viz', 'Motion', 'Principles'] as const;
type SectionId = (typeof SECTIONS)[number];

const TYPE_ROLES = ['display', 'h1', 'h2', 'h3', 'lead', 'title', 'body', 'label', 'meta', 'small', 'figureLarge', 'figure', 'figureMeta', 'section', 'code'] as const;

const SHOWN_ICONS: readonly IconName[] = [
  'home', 'bolt', 'bookmark', 'explore', 'markets', 'compare', 'inbox', 'rules', 'reports', 'bell', 'settings', 'wallet', 'person', 'team', 'lock', 'key',
  'plug', 'card', 'history', 'search', 'filter', 'download', 'link', 'copy', 'external', 'star', 'target', 'shield', 'sparkle', 'pulse', 'command', 'trendUp',
];

/**
 * Wake’s design system, rendered by the system itself: every swatch, type role and component on
 * this page is the production component, so the page can’t drift from the product.
 */
export default function DesignSystemPage() {
  usePageTitle('Design system');
  const [section, setSection] = useState<SectionId>('Foundations');
  return (
    <>
      <PageHero
        eyebrow="Design system"
        title="One system, three platforms"
        lede="Tokens, 17 type roles and about 30 components written once in React Native: native on iOS and Android, real HTML on the web. Everything below is the live component, not a picture."
      />
      <Container style={{ paddingBottom: 96, gap: 40 }}>
        <Tabs value={section} onChange={setSection} tabs={SECTIONS.map((s) => ({ value: s, label: s }))} accessibilityLabel="Design system sections" />
        {section === 'Foundations' ? <Foundations /> : null}
        {section === 'Inputs' ? <Inputs /> : null}
        {section === 'Display' ? <Display /> : null}
        {section === 'Feedback' ? <FeedbackSection /> : null}
        {section === 'Data viz' ? <DataViz /> : null}
        {section === 'Motion' ? <MotionSection /> : null}
        {section === 'Principles' ? <Principles /> : null}
      </Container>
    </>
  );
}

function Block({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: space.lg }}>
      <View style={{ gap: 4 }}>
        <Text style={t.type.h2}>{title}</Text>
        {note ? <Text style={[t.type.body, { color: t.palette.muted, maxWidth: 720 }]}>{note}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function Specimen({ label, children }: { label: string; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: space.md, padding: space.xl, borderRadius: radius.lg, backgroundColor: t.palette.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border }}>
      <Text style={t.type.section}>{label}</Text>
      {children}
    </View>
  );
}

// ------------------------------------------------------------------ foundations

function Foundations() {
  const t = useTheme();
  const appearance = useAppearance();
  const p = t.palette;
  const groups: { title: string; keys: (keyof typeof p)[] }[] = [
    { title: 'Brand', keys: ['brand', 'brandHover', 'accentText', 'accentTint'] },
    { title: 'Semantic', keys: ['up', 'upText', 'upTint', 'down', 'downText', 'downTint', 'gold', 'goldTint', 'violet', 'cyan'] },
    { title: 'Surfaces', keys: ['bg', 'surface', 'board', 'raised', 'border'] },
    { title: 'Text', keys: ['fg', 'fg2', 'muted', 'faint'] },
  ];
  return (
    <>
      <Block title="Colour" note="Semantic tokens with identical names in light and dark, so components never branch on the theme. Up and down always come with a text cue, never colour alone.">
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button label="Dark" size="sm" variant={t.scheme === 'dark' ? 'primary' : 'secondary'} onPress={() => appearance.setPreference('dark')} />
          <Button label="Light" size="sm" variant={t.scheme === 'light' ? 'primary' : 'secondary'} onPress={() => appearance.setPreference('light')} />
        </View>
        {groups.map((g) => (
          <View key={g.title} style={{ gap: space.sm }}>
            <Text style={t.type.label}>{g.title}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
              {g.keys.map((k) => (
                <View key={String(k)} style={{ width: 132, gap: 6 }}>
                  <View style={{ height: 64, borderRadius: radius.md, backgroundColor: String(p[k]), borderWidth: StyleSheet.hairlineWidth, borderColor: p.border }} />
                  <Text style={t.type.label}>{String(k)}</Text>
                  <Text style={t.type.figureMeta}>{String(p[k])}</Text>
                </View>
              ))}
            </View>
          </View>
        ))}
        <View style={{ gap: space.sm }}>
          <Text style={t.type.label}>Series (charts)</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {seriesColors(p).map((c) => (
              <View key={c} style={{ flex: 1, height: 28, borderRadius: radius.sm, backgroundColor: c }} />
            ))}
          </View>
        </View>
      </Block>
      <Block title="Type" note="Source Serif 4 for headlines, Geist for interface text, Geist Mono with tabular figures for every number, so price columns line up and don’t jitter as they update.">
        <View style={{ borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, overflow: 'hidden' }}>
          {TYPE_ROLES.map((r, i) => {
            const s = t.type[r] as { fontSize?: number; lineHeight?: number; fontWeight?: string; fontFamily?: string };
            return (
              <View key={r} style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.lg, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: p.border, flexWrap: 'wrap' }}>
                <View style={{ width: 150 }}>
                  <Text style={t.type.label}>{r}</Text>
                  <Text style={t.type.figureMeta}>{`${s.fontSize}/${s.lineHeight} · ${s.fontWeight} · ${s.fontFamily === 'GeistMono' ? 'Mono' : 'Sans'}`}</Text>
                </View>
                <Text style={[t.type[r], { flex: 1, minWidth: 220 }]} numberOfLines={1}>
                  {r.startsWith('figure') ? '$1,284,903.27' : r === 'code' ? 'session.alerts.setRule(addr, "250k")' : 'Follow the smart money'}
                </Text>
              </View>
            );
          })}
        </View>
      </Block>
      <Block title="Space and radius" note="A 4-point scale. Components pick from it; nothing uses an arbitrary margin.">
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.lg, flexWrap: 'wrap' }}>
          {Object.entries(space).map(([k, v]) => (
            <View key={k} style={{ alignItems: 'center', gap: 6 }}>
              <View style={{ width: v, height: v, backgroundColor: p.brand, borderRadius: 2 }} />
              <Text style={t.type.figureMeta}>{`${k} ${v}`}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: space.lg, flexWrap: 'wrap' }}>
          {Object.entries(radius)
            .filter(([k]) => k !== 'pill')
            .map(([k, v]) => (
              <View key={k} style={{ alignItems: 'center', gap: 6 }}>
                <View style={{ width: 64, height: 64, borderRadius: v, backgroundColor: p.board, borderWidth: 1, borderColor: p.border }} />
                <Text style={t.type.figureMeta}>{`${k} ${v}`}</Text>
              </View>
            ))}
        </View>
      </Block>
      <Block title="Iconography" note="One name, three renderers: SF Symbols on iOS, Material Symbols on Android and the web. About 90 icons in the set.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {SHOWN_ICONS.map((n) => (
            <View key={n} style={{ width: 92, alignItems: 'center', gap: 6, paddingVertical: space.md, borderRadius: radius.md, backgroundColor: p.surface }}>
              <Icon name={n} size={22} color={p.fg} />
              <Text style={t.type.small}>{n}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'center' }}>
          <LogoMark size={64} />
          <LogoMark size={40} />
          <LogoMark size={24} />
          <LogoMark size={40} mono />
          <Text style={[t.type.meta, { flex: 1 }]}>The mark: three widening chevrons, the wake a fast boat leaves. Drawn as SVG so it stays crisp at 16 px.</Text>
        </View>
      </Block>
    </>
  );
}

// ------------------------------------------------------------------ inputs

function Inputs() {
  const [email, setEmail] = useState('alex@northwind');
  const [check, setCheck] = useState(true);
  const [sw, setSw] = useState(true);
  const [radio, setRadio] = useState<'trade' | 'position'>('trade');
  const [sel, setSel] = useState<'15m' | '1h' | '4h'>('1h');
  const [code, setCode] = useState('4821');
  const [pill, setPill] = useState<'24h' | '7d' | '30d'>('7d');
  return (
    <>
      <Block title="Buttons" note="One primary per view. Sizes on a 32/40/48 rhythm; on touch screens forms use 48 so targets clear 44pt (Fitts’s law).">
        <Specimen label="Variants">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Button label="Primary" />
            <Button label="Secondary" variant="secondary" />
            <Button label="Subtle" variant="subtle" />
            <Button label="Ghost" variant="ghost" />
            <Button label="Delete" variant="danger" icon="trash" />
          </View>
        </Specimen>
        <Specimen label="Sizes and states">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm }}>
            <Button label="Small" size="sm" />
            <Button label="Medium" />
            <Button label="Large" size="lg" iconRight="arrowRight" />
            <Button label="Saving" loading />
            <Button label="Disabled" disabled />
            <Button label="Add" iconOnly icon="add" variant="secondary" />
          </View>
        </Specimen>
      </Block>
      <Block title="Fields" note="Labels above, hints below, errors replace hints and appear on blur, not on the first keystroke.">
        <Columns cols={2}>
          <TextField label="Work email" value={email} onChangeText={setEmail} error={/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? null : 'That doesn’t look like an email address.'} icon="mail" />
          <TextField label="Threshold" value="250,000" hint="Notional = size × price of one fill." icon="target" mono />
          <TextField label="Password" value="correct horse battery" secure />
          <Select label="Candle interval" value={sel} onChange={setSel} options={[{ value: '15m', label: '15 minutes' }, { value: '1h', label: '1 hour' }, { value: '4h', label: '4 hours' }]} />
        </Columns>
        <Specimen label="Choices">
          <Checkbox checked={check} onChange={setCheck} label="Email me a daily digest" description="Sent at 08:00 in your timezone" />
          <Switch value={sw} onChange={setSw} label="Pause tape on hover" description="Rows hold still while you read" />
          <RadioCards<'trade' | 'position'>
            columns={2}
            value={radio}
            onChange={setRadio}
            options={[
              { value: 'trade', label: 'Trade size', description: 'A single fill above a notional', icon: 'bolt' },
              { value: 'position', label: 'Position opened', description: 'A new position in any market', icon: 'layers', badge: 'Soon' },
            ]}
          />
        </Specimen>
        <Specimen label="Segmented and one-time code">
          <Pills value={pill} onChange={setPill} options={[{ value: '24h', label: '24h' }, { value: '7d', label: '7d' }, { value: '30d', label: '30d' }]} />
          <CodeInput value={code} onChange={setCode} />
        </Specimen>
      </Block>
    </>
  );
}

// ------------------------------------------------------------------ display

const ADDRS = ['0xf5d8a3c0b9e4d2f17a60c4b0f3a1e2d9c8b7ad53', '0x31ca8395cf837de08b24da3f660e77761dfb974b', '0xecb63caa47c7c4e77f60f1ce858cf28dc2b82b00'];

function Display() {
  const t = useTheme();
  const [tab, setTab] = useState<'overview' | 'positions' | 'trades'>('overview');
  const rows = [
    { coin: 'BTC', side: 'Long', size: '12.40', value: 1_284_903, pnl: 48_221 },
    { coin: 'ETH', side: 'Short', size: '310.0', value: 1_012_420, pnl: -12_884 },
    { coin: 'HYPE', side: 'Long', size: '25,000', value: 712_500, pnl: 9_310 },
  ];
  return (
    <>
      <Block title="Badges, deltas and avatars" note="Status is text first: a dot and a colour back it up.">
        <Specimen label="Badge tones">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Badge label="Neutral" />
            <Badge label="Live" tone="brand" dot />
            <Badge label="Long" tone="up" />
            <Badge label="Short" tone="down" />
            <Badge label="Pending" tone="warn" dot />
            <Badge label="Design" tone="violet" />
            <Kbd>⌘K</Kbd>
          </View>
          <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'center' }}>
            <Delta value={0.0421} />
            <Delta value={-0.0133} />
            <Delta value={48221} format="usd" />
          </View>
          <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'center' }}>
            <Avatar name="Maya Chen" size={36} />
            <Avatar name="Diego Alvarez" size={36} />
            {ADDRS.map((a) => (
              <AddressAvatar key={a} address={a} size={36} />
            ))}
            <AvatarGroup names={['Maya Chen', 'Diego Alvarez', 'Priya Raman', 'Tom Becker', 'Alex Morgan']} />
          </View>
        </Specimen>
      </Block>
      <Block title="Tabs, cards and tables" note="Tables right-align numbers in mono and drop secondary columns on small screens instead of scrolling sideways (progressive disclosure).">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'Overview' }, { value: 'positions', label: 'Positions', count: 3 }, { value: 'trades', label: 'Trades', count: 128 }]} />
        <Card title="Open positions" subtitle="Live desk · 3 markets" padded={false} action={<Button label="Export" size="sm" variant="ghost" icon="download" />}>
          <DataTable
            rows={rows}
            keyOf={(r) => r.coin}
            columns={[
              { key: 'c', header: 'Market', render: (r) => <Cell strong>{r.coin}</Cell> },
              { key: 's', header: 'Side', render: (r) => <Badge label={r.side} tone={r.side === 'Long' ? 'up' : 'down'} /> },
              { key: 'z', header: 'Size', align: 'right', hideBelow: 'sm', render: (r) => <Cell mono>{r.size}</Cell> },
              { key: 'v', header: 'Value', align: 'right', render: (r) => <Cell mono>{`$${r.value.toLocaleString('en-US')}`}</Cell> },
              { key: 'p', header: 'uPnL', align: 'right', render: (r) => <Cell mono color={r.pnl >= 0 ? t.palette.upText : t.palette.downText}>{`${r.pnl >= 0 ? '+' : '−'}$${Math.abs(r.pnl).toLocaleString('en-US')}`}</Cell> },
            ]}
          />
        </Card>
      </Block>
      <Block title="Overlays" note="Dialogs become bottom sheets on phones. Destructive actions confirm with the consequence, not “Are you sure?”.">
        <OverlayDemo />
      </Block>
    </>
  );
}

function OverlayDemo() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      <Button label="Open dialog" variant="secondary" onPress={() => setOpen(true)} />
      <Menu
        trigger={(o) => <Button label="Open menu" variant="secondary" iconRight="chevronDown" onPress={o} />}
        items={[
          { label: 'Rename', icon: 'edit', onPress: () => toast.show({ title: 'Rename' }) },
          { label: 'Share', icon: 'link', onPress: () => toast.show({ title: 'Link copied' }) },
          'divider',
          { label: 'Delete', icon: 'trash', danger: true, onPress: () => toast.show({ title: 'Deleted', tone: 'bad' }) },
        ]}
      />
      <Button label="Show toast" variant="secondary" onPress={() => toast.show({ title: 'Alert rule saved', body: 'Northwind Desk · $250K+', action: { label: 'Undo', onPress: () => undefined } })} />
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Revoke “Risk dashboard”?"
        description="Requests with this key start failing immediately. This can’t be undone."
        footer={
          <>
            <Button label="Cancel" variant="ghost" onPress={() => setOpen(false)} />
            <Button label="Revoke key" variant="danger" onPress={() => setOpen(false)} />
          </>
        }
      >
        <View />
      </Dialog>
    </View>
  );
}

// ------------------------------------------------------------------ feedback

function FeedbackSection() {
  const { atLeast } = useBreakpoint();
  return (
    <>
      <Block title="Callouts" note="Info, success, warning and danger, each with an icon so tone isn’t carried by colour alone.">
        <Columns cols={2}>
          <Callout title="Leaderboard is a snapshot" body="Account values and positions are live." />
          <Callout tone="ok" title="Webhook delivered" body="200 OK in 182 ms" />
          <Callout tone="warn" title="Approaching your rule limit" body="3 of 3 rules used on Starter." action={{ label: 'Upgrade' }} />
          <Callout tone="bad" title="Connection lost" body="Retrying in 4s. Trades are cached." />
        </Columns>
      </Block>
      <Block title="Progress and loading" note="Skeletons match the layout they replace. Steppers show the whole journey (goal-gradient).">
        <Specimen label="Stepper">
          <Stepper steps={['Trigger', 'Wallets', 'Threshold', 'Delivery']} current={2} />
        </Specimen>
        <Columns cols={atLeast('md') ? 3 : 1}>
          <Specimen label="Meters">
            <Meter label="Seats" used={8} limit={10} />
            <Meter label="Alert rules" used={3} limit={3} />
            <Meter label="API calls today" used={1240} limit={null} />
          </Specimen>
          <Specimen label="Stats">
            <Stat label="Desk equity" value="$48.2M" delta={0.0213} caption="vs 24h ago" />
            <Stat label="Unrealised PnL" value="+$1.31M" tone="up" />
          </Specimen>
          <Specimen label="Skeleton">
            <Skeleton h={18} w="60%" />
            <Skeleton h={40} />
            <Skeleton h={14} w="80%" />
            <Skeleton h={14} w="40%" />
          </Specimen>
        </Columns>
        <EmptyState icon="bookmark" title="No watchlists yet" body="Group wallets by thesis, then share the list with your team." action={{ label: 'Create watchlist', icon: 'add' }} secondary={{ label: 'Browse top traders', variant: 'ghost' }} />
      </Block>
    </>
  );
}

// ------------------------------------------------------------------ data viz

/** Deterministic sample series for the chart specimens. */
function sampleData() {
  const r = rng(42);
  const now = Date.UTC(2026, 11, 15);
  const area: { t: number; v: number }[] = [];
  for (let i = 0, v = 4_000_000; i < 90; i++) {
    v += (r() - 0.45) * 120_000;
    area.push({ t: now - (89 - i) * 86_400_000, v });
  }
  const bars = Array.from({ length: 30 }, (_, i) => ({ t: now - (29 - i) * 86_400_000, v: (r() - 0.42) * 180_000 }));
  let c = 96_000;
  const candles: CandleDatum[] = Array.from({ length: 60 }, (_, i) => {
    const o = c;
    c = o * (1 + (r() - 0.5) * 0.02);
    return { t: now - (59 - i) * 3_600_000, o, c, h: Math.max(o, c) * (1 + r() * 0.006), l: Math.min(o, c) * (1 - r() * 0.006), v: 200 + r() * 900 };
  });
  const grid = Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => Math.round(r() * (h > 12 && h < 20 ? 12 : 4) * (d < 5 ? 1 : 0.4))));
  const spark = Array.from({ length: 24 }, () => r());
  return { area, bars, candles, grid, spark };
}

const SAMPLE = sampleData();

function DataViz() {
  const t = useTheme();
  const { area, bars, candles, grid, spark } = SAMPLE;
  const colors = seriesColors(t.palette);
  return (
    <>
      <Block title="Charts" note="Hand-built SVG, no chart library: about 600 lines for seven chart types. Each has an accessible summary and a scrub readout on hover or touch.">
        <Columns cols={2}>
          <Specimen label="AreaChart · equity">
            <AreaChart data={area} label="Equity, 90 days (sample data)" />
          </Specimen>
          <Specimen label="BarChart · daily PnL">
            <BarChart data={bars} label="Daily PnL, 30 days (sample data)" />
          </Specimen>
          <Specimen label="CandleChart · OHLC + volume">
            <CandleChart candles={candles} height={260} label="BTC hourly candles (sample data)" />
          </Specimen>
          <Specimen label="Heatmap · activity by hour">
            <Heatmap grid={grid} label="Trades by weekday and hour (sample data)" />
          </Specimen>
          <Specimen label="Donut · exposure">
            <Donut
              center="$4.2M"
              centerLabel="Notional"
              slices={[
                { label: 'BTC', value: 1.9, color: colors[0] },
                { label: 'ETH', value: 1.1, color: colors[1] },
                { label: 'HYPE', value: 0.7, color: colors[2] },
                { label: 'SOL', value: 0.5, color: colors[3] },
              ]}
            />
          </Specimen>
          <Specimen label="Sparkline">
            <View style={{ flexDirection: 'row', gap: space.xl, alignItems: 'center' }}>
              <Sparkline values={spark} width={160} height={40} />
              <Sparkline values={spark.slice().reverse()} width={160} height={40} color={t.palette.down} />
            </View>
          </Specimen>
        </Columns>
      </Block>
    </>
  );
}

function MotionSection() {
  const t = useTheme();
  const uid = useId().replace(/:/g, '');
  const [val, setVal] = useState(12480);
  const [range, setRange] = useState<'24h' | '7d' | '30d'>('7d');
  return (
    <>
      <Block title="Motion & tactile craft" note="GPU-composited transitions, pointer-tracked double-bezel cards, gliding switchers, live stream beacons and SVG data-flow schematics. Everything degrades instantly under prefers-reduced-motion.">
        <Columns cols={2}>
          <Specimen label="Pointer spotlight & double-bezel cards">
            <SpotlightSurface lift style={{ padding: space.xl, borderRadius: radius.lg, backgroundColor: t.palette.board, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border, gap: space.sm, overflow: 'hidden' }}>
              <View {...wakeTag('card-lift')} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden />
              <Text style={t.type.title}>Move cursor across this surface</Text>
              <Text style={t.type.meta}>Tracks pointer coordinates in requestAnimationFrame via CSS variables — zero React re-renders per frame.</Text>
            </SpotlightSurface>
          </Specimen>
          <Specimen label="Animated numeric transitions & gliding switcher">
            <View style={{ gap: space.md }}>
              <AnimatedNumber value={val} format={(v) => `$${Math.round(v).toLocaleString('en-US')}`} style={t.type.figureLarge} />
              <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
                <Button label="$12,480" size="sm" variant="secondary" onPress={() => setVal(12480)} />
                <Button label="$49,440,210" size="sm" variant="secondary" onPress={() => setVal(49440210)} />
              </View>
              <Pills size="sm" value={range} onChange={setRange} options={[{ value: '24h', label: '24h' }, { value: '7d', label: '7d' }, { value: '30d', label: '30d' }]} />
            </View>
          </Specimen>
          <Specimen label="Live stream telemetry marks">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xl }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 8, height: 8, alignItems: 'center', justifyContent: 'center' }} aria-hidden>
                  <LiveBeacon color={t.palette.up} size={8} />
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.palette.up }} />
                </View>
                <Text style={t.type.label}>LiveBeacon</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <SignalWave color={t.palette.brand} height={14} />
                <Text style={t.type.label}>SignalWave</Text>
              </View>
            </View>
          </Specimen>
          <Specimen label="SVG data-flow schematic">
            <View {...wakeTag('svg-flow')} style={{ height: 54, justifyContent: 'center' }} aria-hidden>
              <Svg width="100%" height={44} viewBox="0 0 280 44">
                <Path d="M18 22 L262 22" stroke={t.palette.border} strokeWidth={1.5} />
                <Path id={`${uid}-flow`} d="M18 22 L262 22" stroke={t.palette.brand} strokeWidth={2.2} strokeDasharray="6 10" strokeLinecap="round" />
                <Circle id={`${uid}-pulse`} cx={18} cy={22} r={7} fill={t.palette.up} opacity={0.4} />
                <Circle cx={18} cy={22} r={5} fill={t.palette.up} />
                <Circle cx={262} cy={22} r={5} fill={t.palette.brand} />
              </Svg>
            </View>
          </Specimen>
        </Columns>
      </Block>
    </>
  );
}

// ------------------------------------------------------------------ principles

export const UX_LAWS: readonly { law: string; where: string; how: string }[] = [
  { law: 'Fitts’s law', where: 'Buttons, rows, tab bar', how: '44pt minimum touch targets; whole table rows are the tap target, not the text inside.' },
  { law: 'Hick’s law', where: 'Alert builder, onboarding', how: 'One decision per step with a preselected default; four steps instead of one long form.' },
  { law: 'Chunking (Miller)', where: 'Sidebar, settings, addresses', how: 'Navigation grouped by job (Monitor, Research, Alerts, Workspace); 0x addresses shown in groups of four.' },
  { law: 'Recognition over recall', where: 'Command palette, RadioCards, Select', how: 'Every option visible with its consequence; ⌘K searches pages, wallets, markets and traders.' },
  { law: 'Change blindness', where: 'Live tape, previews', how: 'Pause freezes rows and counts new prints; new rows flash once in their side’s tint.' },
  { law: 'Progressive disclosure', where: 'Tables, FAQ, wallet profile', how: 'Secondary columns drop on small screens; detail lives one tab or one tap deeper.' },
  { law: 'Goal-gradient', where: 'Onboarding, rule builder', how: 'Steppers show the whole path and how far along you are.' },
  { law: 'Error prevention', where: 'Forms, destructive actions', how: 'Inline validation on blur, Luhn-checked cards, typed confirmation to delete a workspace.' },
  { law: 'Doherty threshold', where: 'Every data view', how: 'Cached data renders instantly and refreshes in the background (stale-while-revalidate).' },
  { law: 'Jakob’s law', where: 'Shell, settings, auth', how: 'Sidebar + top bar, grouped settings nav and split auth pages work like the tools people already use.' },
  { law: 'Von Restorff effect', where: 'Pricing, primary actions', how: 'One primary button per view; the recommended plan is the only outlined card.' },
  { law: 'Aesthetic–usability', where: 'Whole system', how: 'A restrained palette and strict type roles make a dense trading UI feel calm and trustworthy.' },
];

function Principles() {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  return (
    <>
      <Block title="UX principles, mapped to the product" note="Named laws are only useful if you can point at where they changed a decision. These are the ones that did.">
        <View style={{ borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border, overflow: 'hidden' }}>
          {UX_LAWS.map((l, i) => (
            <View key={l.law} style={{ flexDirection: atLeast('md') ? 'row' : 'column', gap: atLeast('md') ? space.xl : 4, padding: space.lg, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: t.palette.border, backgroundColor: i % 2 ? t.palette.bg : t.palette.surface }}>
              <Text style={[t.type.label, { width: atLeast('md') ? 200 : undefined }]}>{l.law}</Text>
              <Text style={[t.type.meta, { width: atLeast('md') ? 220 : undefined, color: t.palette.accentText }]}>{l.where}</Text>
              <Text style={[t.type.body, { flex: 1, color: t.palette.fg2 }]}>{l.how}</Text>
            </View>
          ))}
        </View>
      </Block>
      <Block title="Accessibility" note="Built in, not bolted on.">
        <Columns cols={2}>
          {[
            'Every interactive element has a role, a label and visible focus.',
            'Status and direction always have a text cue, so nothing relies on colour alone.',
            'Charts expose a text summary to screen readers.',
            'Motion respects the reduce-motion preference.',
            'Body text meets WCAG AA contrast in both themes.',
            'Keyboard: ⌘K, arrow keys in lists and menus, Esc closes overlays.',
          ].map((x) => (
            <View key={x} style={{ flexDirection: 'row', gap: 10 }}>
              <Icon name="checkCircle" size={18} color={t.palette.upText} />
              <Text style={[t.type.body, { flex: 1, color: t.palette.fg2 }]}>{x}</Text>
            </View>
          ))}
        </Columns>
      </Block>
    </>
  );
}
