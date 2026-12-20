import { fmtCompact, fmtPct, fmtPrice, fmtUsd } from '@wallet-monitor/core/saas/format';
import { LEADERBOARD, leaderName, rankLeaders } from '@wallet-monitor/core/saas/leaderboard';
import { useCandles, useMarkets } from '@wallet-monitor/core/saas/market';
import { Icon } from '@wallet-monitor/ui/components';
import { AddressAvatar, Badge, Delta } from '@wallet-monitor/ui/ds/Badge';
import { Button } from '@wallet-monitor/ui/ds/Button';
import { AreaChart } from '@wallet-monitor/ui/ds/charts';
import { Skeleton } from '@wallet-monitor/ui/ds/Feedback';
import { Pills } from '@wallet-monitor/ui/ds/Tabs';
import { AnimatedNumber, LiveBeacon, SpotlightSurface, enter, staggerStyle, wakeTag } from '@wallet-monitor/ui/motion';
import { LivePreview } from '@wallet-monitor/ui/pages/LivePreview';
import { PlanGrid } from '@wallet-monitor/ui/pages/settings/Workspace';
import { useBreakpoint } from '@wallet-monitor/ui/responsive';
import { makeStyles, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { radius, space } from '@wallet-monitor/ui/theme';
import { useRouter } from 'expo-router';
import React, { useId, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { FAQS, FEATURE_GROUPS } from './content';
import { Columns, Container, FeatureTile, Section, Tick, usePageTitle } from './ui';

/**
 * The front page. Every number on it is live: market totals, BTC candles, the streaming desk and
 * the leaderboard. Proof over promises.
 */
export default function Landing() {
  usePageTitle('');
  return (
    <>
      <Hero />
      <LiveNumbers />
      <Pillars />
      <Showcase />
      <TradeTeaser />
      <HowItWorks />
      <PricingTeaser />
      <Faq />
      <FinalCta />
    </>
  );
}

function Glow({ grid }: { grid?: boolean }) {
  const t = useTheme();
  const id = useId().replace(/:/g, '');
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
      {grid ? <View {...wakeTag('dot-grid')} style={[StyleSheet.absoluteFill, { opacity: t.scheme === 'dark' ? 0.65 : 0.45 }]} /> : null}
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="0%" rx="60%" ry="70%">
            <Stop offset="0" stopColor={t.palette.brand} stopOpacity={t.scheme === 'dark' ? 0.24 : 0.13} />
            <Stop offset="1" stopColor={t.palette.brand} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

function Hero() {
  const t = useTheme();
  const styles = useStyles();
  const { atLeast } = useBreakpoint();
  const wide = atLeast('lg');
  return (
    <View style={{ overflow: 'hidden' }}>
      <Glow grid />
      <Container style={[styles.hero, wide && { flexDirection: 'row', alignItems: 'center', gap: 64, paddingTop: 112, paddingBottom: 96 }]}>
        <View style={[{ gap: space.xl, maxWidth: 620 }, wide && { flex: 1 }, enter.page]}>
          <View style={styles.pill}>
            <View style={{ width: 7, height: 7, alignItems: 'center', justifyContent: 'center' }} aria-hidden>
              <LiveBeacon color={t.palette.up} size={7} />
              <View style={[styles.pillDot, { backgroundColor: t.palette.up }]} />
            </View>
            <Text style={[t.type.small, { color: t.palette.fg2 }]}>Live on Hyperliquid perps</Text>
          </View>
          <Text style={[t.type.display, wide ? { fontSize: 68, lineHeight: 72, letterSpacing: -1.4 } : !atLeast('sm') && { fontSize: 42, lineHeight: 46, letterSpacing: -0.8 }]} accessibilityRole="header">
            Follow the smart money <Text style={t.type.headingAccent}>as it moves.</Text>
          </Text>
          <Text style={[t.type.lead, { fontSize: atLeast('md') ? 20 : 17, lineHeight: atLeast('md') ? 31 : 27 }]}>
            Wake streams every trade from the Hyperliquid wallets you follow, finds the traders worth following, and alerts your desk the moment size moves.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
            <Button label="Start free" size="lg" href="/sign-up" iconRight="arrowRight" />
            <Button label="Open the live demo" size="lg" variant="secondary" href="/sign-in" icon="play" />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.lg }}>
            {['No wallet connection', 'Real-time WebSocket', 'Web, iOS and Android'].map((x) => (
              <View key={x} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name="check" size={15} color={t.palette.upText} />
                <Text style={t.type.meta}>{x}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={[{ minWidth: 0, gap: space.sm }, wide && { flex: 1 }, staggerStyle(2)]}>
          <LivePreview showFlow={atLeast('xl')} />
          <Text style={[t.type.small, { paddingHorizontal: 4 }]}>Real trades, streaming now from Hyperliquid’s public WebSocket. Not a recording.</Text>
        </View>
      </Container>
    </View>
  );
}

function LiveNumbers() {
  const t = useTheme();
  const styles = useStyles();
  const markets = useMarkets();
  const stats = useMemo(() => {
    const list = markets.data ?? [];
    const btc = list.find((m) => m.coin === 'BTC');
    return {
      volume: list.reduce((s, m) => s + m.volume24h, 0),
      oi: list.reduce((s, m) => s + m.openInterest, 0),
      count: list.length,
      btc,
    };
  }, [markets.data]);
  const loading = !markets.data;
  const items = [
    { label: '24h perp volume', value: stats.volume, format: (v: number) => `$${fmtCompact(v)}`, wait: loading },
    { label: 'Open interest', value: stats.oi, format: (v: number) => `$${fmtCompact(v)}`, wait: loading },
    { label: 'Listed perps', value: stats.count, format: (v: number) => String(Math.round(v)), wait: loading },
    { label: 'Traders ranked', value: LEADERBOARD.rows.length, format: (v: number) => String(Math.round(v)), wait: false },
  ];
  return (
    <View style={styles.band}>
      <Container>
        <View style={styles.numbers}>
          {items.map((it) => (
            <View key={it.label} style={styles.number}>
              {it.wait ? (
                <Skeleton w={120} h={30} />
              ) : (
                <AnimatedNumber value={it.value} format={it.format} style={[t.type.figureLarge, { fontSize: 30, lineHeight: 36 }]} />
              )}
              <Text style={t.type.meta}>{it.label}</Text>
            </View>
          ))}
        </View>
        <Text style={[t.type.small, { marginTop: space.md }]}>Hyperliquid totals right now, refreshed every 15 seconds.</Text>
      </Container>
    </View>
  );
}

function Pillars() {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const pick = FEATURE_GROUPS.slice(0, 3);
  return (
    <Section eyebrow="What Wake does" title="Watch. Research. React." lede="Three jobs, one workspace. Built for trading desks and the people who follow them.">
      <Columns cols={3}>
        {pick.map((g, gi) => (
          <View key={g.id} style={{ gap: atLeast('md') ? 20 : 14 }}>
            <Text style={[t.type.section, { color: t.palette.accentText }]}>{g.title}</Text>
            {g.items.map((f, fi) => (
              <FeatureTile key={f.title} icon={f.icon} title={f.title} body={f.body} tag={f.tag} index={gi * 2 + fi} />
            ))}
          </View>
        ))}
      </Columns>
    </Section>
  );
}

function Showcase() {
  const t = useTheme();
  const styles = useStyles();
  const { atLeast } = useBreakpoint();
  const [coin, setCoin] = useState<'BTC' | 'ETH' | 'HYPE' | 'SOL'>('BTC');
  const candles = useCandles(coin, '1W');
  const markets = useMarkets();
  const m = markets.data?.find((x) => x.coin === coin);
  const series = (candles.data ?? []).map((c) => ({ t: c.t, v: c.c }));
  const leaders = useMemo(() => rankLeaders(LEADERBOARD.rows, 'month', 'pnl').slice(0, 5), []);
  return (
    <Section tinted eyebrow="Research" title="Markets and the traders moving them" lede="Live prices, funding and open interest for every perp, and the leaderboard’s best traders one click from their positions.">
      <View style={{ flexDirection: atLeast('lg') ? 'row' : 'column', gap: 20 }}>
        <SpotlightSurface style={[styles.panel, { flex: 1.5 }]}>
          <View {...wakeTag('card')} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.md }}>
            <View style={{ gap: 4 }}>
              <Text style={t.type.section}>{coin}-PERP · 7 DAYS</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.md }}>
                {m ? <AnimatedNumber value={m.markPx} format={(v) => `$${fmtPrice(v)}`} style={t.type.figureLarge} /> : <Text style={t.type.figureLarge}>—</Text>}
                {m ? <Delta value={m.change24h} /> : null}
              </View>
            </View>
            <Pills size="sm" value={coin} onChange={setCoin} options={(['BTC', 'ETH', 'HYPE', 'SOL'] as const).map((c) => ({ value: c, label: c }))} />
          </View>
          {series.length ? <AreaChart data={series} height={240} timeFormat="hour" format={(v) => `$${fmtPrice(v)}`} label={`${coin} price, last 7 days`} /> : <Skeleton h={240} />}
          {m ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xl }}>
              <Mini label="24h volume" value={fmtUsd(m.volume24h, { compact: true })} />
              <Mini label="Open interest" value={fmtUsd(m.openInterest, { compact: true })} />
              <Mini label="Funding (1h)" value={fmtPct(m.funding, { sign: true, dp: 4 })} />
              <Mini label="Max leverage" value={`${m.maxLeverage}×`} />
            </View>
          ) : null}
        </SpotlightSurface>
        <SpotlightSurface style={[styles.panel, { flex: 1 }]}>
          <View {...wakeTag('card')} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={t.type.h3}>Top traders · 30d</Text>
            <Badge label="Leaderboard" tone="brand" />
          </View>
          {leaders.map((l, i) => (
            <View key={l.address} style={[styles.leader, i > 0 && styles.leaderDivider]}>
              <Text style={[t.type.figureMeta, { width: 18 }]}>{i + 1}</Text>
              <AddressAvatar address={l.address} size={28} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={t.type.label} numberOfLines={1}>
                  {leaderName(l)}
                </Text>
                <Text style={t.type.small}>{fmtUsd(l.accountValue, { compact: true })} equity</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[t.type.figure, { color: t.palette.upText }]}>{fmtUsd(l.pnl.month, { compact: true, sign: true })}</Text>
                <Text style={t.type.small}>{fmtPct(l.roi.month, { sign: true })} ROI</Text>
              </View>
            </View>
          ))}
          <Button label="Explore all 240 traders" variant="secondary" iconRight="arrowRight" href="/sign-in" />
        </SpotlightSurface>
      </View>
    </Section>
  );
}

function TradeTeaser() {
  return (
    <Section eyebrow="New · Trade and copy" title="Act on what you see" lede="A trading terminal for crypto, US stocks, indices, commodities and FX, copy trading for the wallets you follow, and a short course to learn the mechanics. All on $10,000 of paper money and live prices.">
      <Columns cols={3}>
        <FeatureTile index={0} icon="trade" tag="Terminal" title="Trade every market" body="Market and limit orders, take profit and stop loss, filled against Hyperliquid’s live order books, with your liquidation price shown first." href="/trade" />
        <FeatureTile index={1} icon="copyTrade" tag="Copy" title="Copy a trader" body="Mirror any account’s positions, scaled to your allocation, with a leverage cap and a stop loss on the whole copy." href="/trade" />
        <FeatureTile index={2} icon="school" tag="Learn & earn" title="Learn, then share" body="Five short modules with a question in every lesson, and a referral programme that pays a share of subscriptions in USDC." href="/trade" />
      </Columns>
    </Section>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text style={t.type.small}>{label}</Text>
      <Text style={t.type.figure}>{value}</Text>
    </View>
  );
}

/** Custom animated SVG illustrations for the three workflow steps. */
function StepIllustration({ kind }: { kind: 'stream' | 'radar' | 'fanout' }) {
  const t = useTheme();
  const uid = useId().replace(/:/g, '');
  const p = t.palette;
  return (
    <View
      {...wakeTag('svg-flow')}
      style={{
        height: 112,
        borderRadius: radius.md,
        backgroundColor: p.board,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: p.line,
        overflow: 'hidden',
        justifyContent: 'center',
        alignItems: 'center',
      }}
      aria-hidden
    >
      <View {...wakeTag('dot-grid')} style={[StyleSheet.absoluteFill, { opacity: 0.45 }]} />
      {kind === 'stream' ? (
        <Svg width={260} height={92} viewBox="0 0 260 92">
          {/* Three watched wallet rings converging into the Wake socket hub */}
          <Path d="M40 20 C96 20, 128 46, 178 46" stroke={p.border} strokeWidth={1.5} fill="none" />
          <Path d="M40 46 L178 46" stroke={p.border} strokeWidth={1.5} fill="none" />
          <Path d="M40 72 C96 72, 128 46, 178 46" stroke={p.border} strokeWidth={1.5} fill="none" />
          <Path id={`${uid}-flow-1`} d="M40 20 C96 20, 128 46, 178 46" stroke={p.up} strokeWidth={2} strokeDasharray="5 11" fill="none" strokeLinecap="round" />
          <Path id={`${uid}-flow-2`} d="M40 46 L178 46" stroke={p.brand} strokeWidth={2} strokeDasharray="5 11" fill="none" strokeLinecap="round" />
          <Path id={`${uid}-flow-3`} d="M40 72 C96 72, 128 46, 178 46" stroke={p.down} strokeWidth={2} strokeDasharray="5 11" fill="none" strokeLinecap="round" />
          <Circle cx={32} cy={20} r={7} fill={p.surface} stroke={p.up} strokeWidth={1.5} />
          <Circle cx={32} cy={46} r={7} fill={p.surface} stroke={p.brand} strokeWidth={1.5} />
          <Circle cx={32} cy={72} r={7} fill={p.surface} stroke={p.down} strokeWidth={1.5} />
          <Circle id={`${uid}-pulse`} cx={196} cy={46} r={16} fill={p.brand} opacity={0.32} />
          <Circle cx={196} cy={46} r={16} fill={p.surface} stroke={p.brand} strokeWidth={1.5} />
          <Path d="M190 48 L196 42 L202 48" stroke={p.accentText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Path d="M188 53 L196 46 L204 53" stroke={p.accentText} strokeOpacity={0.6} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      ) : kind === 'radar' ? (
        <Svg width={260} height={92} viewBox="0 0 260 92">
          {/* Radar sweep + threshold bar */}
          <Circle cx={64} cy={46} r={32} stroke={p.border} strokeWidth={1} strokeDasharray="3 5" fill="none" />
          <Circle cx={64} cy={46} r={20} stroke={p.line} strokeWidth={1} fill="none" />
          <Circle id={`${uid}-pulse`} cx={64} cy={46} r={9} fill={p.gold} opacity={0.35} />
          <Circle cx={64} cy={46} r={4} fill={p.brand} />
          <Path id={`${uid}-orbit`} d="M64 46 L86 24" stroke={p.brand} strokeWidth={1.8} strokeLinecap="round" />
          <Rect x={118} y={24} width={118} height={44} rx={8} fill={p.surface} stroke={p.border} strokeWidth={1} />
          <Rect x={128} y={35} width={98} height={7} rx={3.5} fill={p.raised} />
          <Rect x={128} y={35} width={72} height={7} rx={3.5} fill={p.brand} />
          <Line x1={182} y1={31} x2={182} y2={46} stroke={p.gold} strokeWidth={1.8} strokeLinecap="round" />
          <Line x1={128} y1={54} x2={186} y2={54} stroke={p.fg2} strokeWidth={2.2} strokeLinecap="round" opacity={0.7} />
          <Circle cx={216} cy={54} r={3.5} fill={p.up} />
        </Svg>
      ) : (
        <Svg width={260} height={92} viewBox="0 0 260 92">
          {/* Deduplication checksum gate fanning to 3 delivery nodes */}
          <Path id={`${uid}-flow-1`} d="M22 46 L72 46" stroke={p.brand} strokeWidth={2} strokeDasharray="4 8" strokeLinecap="round" />
          <Rect x={72} y={28} width={44} height={36} rx={9} fill={p.surface} stroke={p.brand} strokeWidth={1.4} />
          <Path d="M88 46 L93 51 L102 41" stroke={p.upText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Path d="M116 46 C152 46, 162 20, 210 20" stroke={p.border} strokeWidth={1.4} fill="none" />
          <Path d="M116 46 L210 46" stroke={p.border} strokeWidth={1.4} fill="none" />
          <Path d="M116 46 C152 46, 162 72, 210 72" stroke={p.border} strokeWidth={1.4} fill="none" />
          <Path id={`${uid}-flow-2`} d="M116 46 C152 46, 162 20, 210 20" stroke={p.up} strokeWidth={1.8} strokeDasharray="5 10" fill="none" strokeLinecap="round" />
          <Path id={`${uid}-flow-3`} d="M116 46 L210 46" stroke={p.brand} strokeWidth={1.8} strokeDasharray="5 10" fill="none" strokeLinecap="round" />
          <Path id={`${uid}-flow-4`} d="M116 46 C152 46, 162 72, 210 72" stroke={p.cyan} strokeWidth={1.8} strokeDasharray="5 10" fill="none" strokeLinecap="round" />
          <Rect x={210} y={11} width={28} height={18} rx={5} fill={p.surface} stroke={p.up} strokeWidth={1.2} />
          <Rect x={210} y={37} width={28} height={18} rx={5} fill={p.surface} stroke={p.brand} strokeWidth={1.2} />
          <Rect x={210} y={63} width={28} height={18} rx={5} fill={p.surface} stroke={p.cyan} strokeWidth={1.2} />
        </Svg>
      )}
    </View>
  );
}

function HowItWorks() {
  const t = useTheme();
  const styles = useStyles();
  const steps: readonly { n: string; title: string; body: string; kind: 'stream' | 'radar' | 'fanout' }[] = [
    { n: '01', kind: 'stream', title: 'Pick wallets', body: 'Start with the live desk, add traders from the leaderboard, or paste any address.' },
    { n: '02', kind: 'radar', title: 'Set a threshold', body: 'Say what size matters, like $250K in a single fill. Wake checks every trade against it.' },
    { n: '03', kind: 'fanout', title: 'Get told once', body: 'In-app, email, push, Slack or Telegram. Never twice for the same fill, even after a reconnect.' },
  ];
  return (
    <Section eyebrow="How it works" title="From sign-up to first alert in two minutes">
      <Columns cols={3}>
        {steps.map((s, idx) => (
          <SpotlightSurface key={s.n} lift style={[styles.stepCard, staggerStyle(idx)]}>
            <View {...wakeTag('card-lift')} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden />
            <StepIllustration kind={s.kind} />
            <Text style={[t.type.figureMeta, { color: t.palette.accentText }]}>{s.n}</Text>
            <Text style={t.type.h2}>{s.title}</Text>
            <Text style={[t.type.body, { color: t.palette.muted }]}>{s.body}</Text>
          </SpotlightSurface>
        ))}
      </Columns>
    </Section>
  );
}

function PricingTeaser() {
  const router = useRouter();
  return (
    <Section tinted eyebrow="Pricing" title="Free for one trader. Fair for a desk." lede="Start on Starter, upgrade when your team joins. Pro is free for 14 days.">
      <PlanGrid cycle="yearly" onChoose={(id) => router.push(id === 'enterprise' ? '/contact' : '/sign-up')} ctaFor={(id) => (id === 'enterprise' ? 'Talk to us' : id === 'free' ? 'Start free' : 'Start 14-day trial')} />
      <Button label="Compare every feature" variant="ghost" iconRight="arrowRight" href="/pricing" style={{ alignSelf: 'center' }} />
    </Section>
  );
}

function Faq() {
  const t = useTheme();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Section eyebrow="Questions" title="Good questions, straight answers">
      <View style={{ maxWidth: 820, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.palette.border }}>
        {FAQS.map((f, i) => {
          const isOpen = open === i;
          return (
            <View key={f.q} style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.palette.border }}>
              <Pressable onPress={() => setOpen(isOpen ? null : i)} accessibilityRole="button" accessibilityState={{ expanded: isOpen }} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.lg }}>
                <Text style={[t.type.h3, { flex: 1 }]}>{f.q}</Text>
                <View style={{ transform: [{ rotate: isOpen ? '90deg' : '0deg' }] }}>
                  <Icon name="chevronRight" size={18} color={isOpen ? t.palette.accentText : t.palette.muted} />
                </View>
              </Pressable>
              {isOpen ? (
                <View style={enter.reveal}>
                  <Text style={[t.type.body, { color: t.palette.muted, paddingBottom: space.lg, maxWidth: 680 }]}>{f.a}</Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </Section>
  );
}

function FinalCta() {
  const t = useTheme();
  const styles = useStyles();
  return (
    <Container style={{ paddingBottom: 104 }}>
      <SpotlightSurface style={styles.cta}>
        <View {...wakeTag('card')} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden />
        <Glow grid />
        <Text style={[t.type.h1, { textAlign: 'center' }]}>See what the smart money is doing right now</Text>
        <Text style={[t.type.lead, { textAlign: 'center', maxWidth: 560 }]}>Open a demo profile, no sign-up needed. Everything you see is live.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md }}>
          <Button label="Open the live demo" size="lg" href="/sign-in" iconRight="arrowRight" />
          <Button label="Read the case study" size="lg" variant="secondary" href="/case-study" />
        </View>
        <View style={{ gap: 8, marginTop: space.sm }}>
          <Tick muted>Free forever for a single trader</Tick>
        </View>
      </SpotlightSurface>
    </Container>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    hero: { paddingTop: 64, paddingBottom: 64, gap: 48 },
    pill: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 12, height: 30, borderRadius: radius.pill, backgroundColor: p.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border },
    pillDot: { width: 7, height: 7, borderRadius: 4 },
    band: { paddingVertical: 40, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: p.border, backgroundColor: p.surface },
    numbers: { flexDirection: 'row', flexWrap: 'wrap', gap: 32, justifyContent: 'space-between' },
    number: { gap: 6, minWidth: 150 },
    panel: { padding: space.xl, gap: space.lg, borderRadius: radius.lg, backgroundColor: p.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, overflow: 'hidden' },
    stepCard: { flexGrow: 1, padding: space.xl, gap: space.md, borderRadius: radius.lg, backgroundColor: p.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, overflow: 'hidden' },
    leader: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10 },
    leaderDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
    cta: { alignItems: 'center', gap: space.lg, paddingVertical: 72, paddingHorizontal: space.xl, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, backgroundColor: p.surface, overflow: 'hidden' },
  };
});
