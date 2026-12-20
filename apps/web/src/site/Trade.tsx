import { fmtPct, fmtPrice, fmtUsd } from '@wallet-monitor/core/saas/format';
import type { Market } from '@wallet-monitor/core/saas/info';
import { LEADERBOARD, leaderName, rankLeaders } from '@wallet-monitor/core/saas/leaderboard';
import { useAccountState, useUniverse } from '@wallet-monitor/core/saas/market';
import { REWARD_MONTHS, TIERS, TRIAL_DAYS } from '@wallet-monitor/core/saas/rewardsProgram';
import { ASSET_CLASSES, ASSET_CLASS_LABEL, type AssetClass, assetInfo, displaySymbol } from '@wallet-monitor/core/trade/assets';
import { MIN_COPY_POSITION_USD } from '@wallet-monitor/core/trade/copy';
import { STARTING_BALANCE } from '@wallet-monitor/core/trade/paper';
import { Icon, type IconName } from '@wallet-monitor/ui/components';
import { AddressAvatar, Badge, Delta } from '@wallet-monitor/ui/ds/Badge';
import { Button } from '@wallet-monitor/ui/ds/Button';
import { Skeleton } from '@wallet-monitor/ui/ds/Feedback';
import { LiveBeacon, SpotlightSurface, enter, staggerStyle, wakeTag } from '@wallet-monitor/ui/motion';
import { OUTLINE } from '@wallet-monitor/ui/pages/learn/outline';
import { useBreakpoint } from '@wallet-monitor/ui/responsive';
import { makeStyles, useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { radius, space } from '@wallet-monitor/ui/theme';
import React, { useId, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Columns, Container, PageHero, Section, Tick, useGutter, usePageTitle } from './ui';

/** Markets shown in the live ticker: a spread across every asset class. */
const TICKER = ['BTC', 'ETH', 'HYPE', 'SOL', 'xyz:NVDA', 'xyz:TSLA', 'xyz:AAPL', 'xyz:SP500', 'xyz:XYZ100', 'xyz:GOLD', 'xyz:CL', 'xyz:EUR'] as const;

const CLASS_ICON: Record<AssetClass, IconName> = { crypto: 'coins', stock: 'building', index: 'layers', commodity: 'globe', fx: 'percent' };
const CLASS_BLURB: Record<AssetClass, string> = {
  crypto: 'Every Hyperliquid perp, from BTC and ETH to this week’s new listing.',
  stock: 'NVIDIA, Tesla, Apple and the rest of the US large caps, long or short, around the clock.',
  index: 'The S&P 500, Nasdaq-style tech, Nikkei, Nifty and sector ETFs.',
  commodity: 'Gold, silver, WTI and Brent crude, natural gas and more.',
  fx: 'The euro and the yen against the dollar, with up to 50× leverage.',
};

const TRADE_FAQS: readonly { q: string; a: string }[] = [
  { q: 'Is this real money?', a: `No. Every Wake account starts with ${fmtUsd(STARTING_BALANCE, { dp: 0 })} of paper money. Prices, order books and funding are live from Hyperliquid; your orders are simulated against them and never reach the exchange.` },
  { q: 'Do I own the stocks I trade?', a: 'No. Stocks, indices and commodities trade as perpetual futures on a builder-deployed Hyperliquid market: you trade the price in USDC, with no shares, dividends or votes.' },
  { q: 'What happens when the US market is closed?', a: 'The perp keeps trading 24/7, but the stock it tracks does not. Wake shows the US session on every equity market, because spreads widen and weekend moves can reverse at the open.' },
  { q: 'How does copy trading size my positions?', a: `By your allocation over the trader’s account value. Allocate $1,000 to a $100,000 account and their $20,000 long becomes your $200 long. Positions under ${fmtUsd(MIN_COPY_POSITION_USD, { dp: 0 })} are skipped, your leverage cap applies, and a stop loss on the whole copy closes everything if it is hit.` },
  { q: 'Can I lose more than I put in?', a: 'Not on the paper account: every position uses isolated margin, so the most a trade can lose is the margin behind it. Liquidation follows Hyperliquid’s own maintenance margin rules.' },
];

/** Public page for trading in Wake: the terminal, copy trading, the Academy and rewards. */
export default function TradePage() {
  usePageTitle('Trade and copy');
  return (
    <>
      <PageHero
        eyebrow="Trade · Copy · Learn"
        title="Crypto, US stocks and gold in one account. Practise first."
        lede={`Trade every Hyperliquid perp and on-chain stocks, indices, commodities and FX from one terminal, copy the traders you already follow, and learn the mechanics as you go. Start with ${fmtUsd(STARTING_BALANCE, { dp: 0 })} of paper money on live prices.`}
        actions={[
          { label: 'Open the terminal', href: '/sign-in', iconRight: 'arrowRight' },
          { label: 'See pricing', href: '/pricing', variant: 'secondary' },
        ]}
      />
      <Ticker />
      <AssetClasses />
      <CopySection />
      <PaperSection />
      <LearnEarn />
      <TradeFaq />
    </>
  );
}

function Ticker() {
  const t = useTheme();
  const styles = useStyles();
  const { data } = useUniverse();
  const byCoin = useMemo(() => new Map((data ?? []).map((m) => [m.coin, m])), [data]);
  // Start the strip on the page's content edge, so it lines up with the hero above it.
  const gutter = useGutter();
  const { width } = useWindowDimensions();
  const inset = Math.max(gutter, (width - 1200) / 2);
  return (
    <View style={styles.band}>
      {/* Focusable so keyboard users can scroll it too (the chips themselves are not controls). */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: inset, gap: space.sm }} focusable role="region" aria-label="Live prices">
        {TICKER.map((coin) => {
          const m = byCoin.get(coin);
          const info = assetInfo(coin);
          return (
            <SpotlightSurface key={coin} style={styles.tick}>
              <View {...wakeTag('card')} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden />
              <View style={{ gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 6, height: 6, alignItems: 'center', justifyContent: 'center' }} aria-hidden>
                    {m ? <LiveBeacon color={m.change24h >= 0 ? t.palette.up : t.palette.down} size={5} /> : null}
                    <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: m ? (m.change24h >= 0 ? t.palette.up : t.palette.down) : t.palette.muted }} />
                  </View>
                  <Text style={[t.type.label, { color: t.palette.fg, fontWeight: '600' }]}>{displaySymbol(coin)}</Text>
                  <Text style={[t.type.small, { fontSize: 11 }]}>{info.kind}</Text>
                </View>
                {m ? <Text style={t.type.figure}>${fmtPrice(m.markPx)}</Text> : <Skeleton w={72} h={18} />}
              </View>
              {m ? <Delta value={m.change24h} size={12} /> : null}
            </SpotlightSurface>
          );
        })}
      </ScrollView>
      <Container>
        <Text style={[t.type.small, { marginTop: space.md }]}>Live marks from Hyperliquid, including its builder-deployed equities venue. 24h change.</Text>
      </Container>
    </View>
  );
}

/** Compact animated SVG motif representing each asset class inside its bento tile. */
function AssetClassMotif({ cls }: { cls: AssetClass }) {
  const t = useTheme();
  const uid = useId().replace(/:/g, '');
  const p = t.palette;
  return (
    <View {...wakeTag('svg-flow')} style={{ width: 52, height: 32 }} aria-hidden>
      <Svg width={52} height={32} viewBox="0 0 52 32">
        {cls === 'crypto' ? (
          <>
            <Circle id={`${uid}-orbit`} cx={26} cy={16} r={12} stroke={p.brand} strokeWidth={1.2} strokeDasharray="3 4" fill="none" />
            <Circle cx={26} cy={16} r={4} fill={p.accentTint} stroke={p.brand} strokeWidth={1.2} />
          </>
        ) : cls === 'stock' ? (
          <>
            <Rect x={8} y={14} width={5} height={10} rx={1.5} fill={p.up} opacity={0.7} />
            <Rect x={18} y={8} width={5} height={16} rx={1.5} fill={p.up} />
            <Rect x={28} y={12} width={5} height={11} rx={1.5} fill={p.down} opacity={0.75} />
            <Rect x={38} y={5} width={5} height={18} rx={1.5} fill={p.up} />
          </>
        ) : cls === 'index' ? (
          <>
            <Path d="M4 25 L16 19 L28 21 L48 8" stroke={p.cyan} strokeWidth={1.8} fill="none" strokeLinecap="round" />
            <Path id={`${uid}-flow`} d="M4 25 L16 19 L28 21 L48 8" stroke={p.fg} strokeWidth={1.8} strokeDasharray="4 10" fill="none" strokeLinecap="round" />
          </>
        ) : cls === 'commodity' ? (
          <>
            <Path d="M4 22 Q16 8, 28 18 T48 10" stroke={p.gold} strokeWidth={1.8} fill="none" strokeLinecap="round" />
            <Circle id={`${uid}-pulse`} cx={48} cy={10} r={3} fill={p.gold} opacity={0.5} />
            <Circle cx={48} cy={10} r={2.5} fill={p.gold} />
          </>
        ) : (
          <>
            <Path id={`${uid}-flow`} d="M8 11 L44 11" stroke={p.brand} strokeWidth={1.6} strokeDasharray="4 6" strokeLinecap="round" />
            <Path id={`${uid}-flow-2`} d="M44 21 L8 21" stroke={p.up} strokeWidth={1.6} strokeDasharray="4 6" strokeLinecap="round" />
          </>
        )}
      </Svg>
    </View>
  );
}

function AssetClasses() {
  const t = useTheme();
  const { data } = useUniverse();
  const counts = useMemo(() => {
    const c: Record<AssetClass, Market[]> = { crypto: [], stock: [], index: [], commodity: [], fx: [] };
    for (const m of data ?? []) c[assetInfo(m.coin).cls].push(m);
    return c;
  }, [data]);
  return (
    <Section eyebrow="Markets" title="One account, every market" lede="Margin in USDC, long or short, with leverage set per market. The terminal shows the order book, funding and US session for whatever you pick.">
      <Columns cols={3}>
        {ASSET_CLASSES.map((cls, idx) => {
          const list = counts[cls];
          const top = [...list].sort((a, b) => b.volume24h - a.volume24h).slice(0, 3);
          const maxLev = list.reduce((mx, m) => Math.max(mx, m.maxLeverage), 0);
          return (
            <SpotlightSurface
              key={cls}
              lift
              style={[
                {
                  flexGrow: 1,
                  padding: space.xl,
                  gap: space.md,
                  borderRadius: radius.lg,
                  backgroundColor: t.palette.surface,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: t.palette.border,
                  overflow: 'hidden',
                },
                staggerStyle(idx),
              ]}
            >
              <View {...wakeTag('card-lift')} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.palette.accentTint, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.line }}>
                  <Icon name={CLASS_ICON[cls]} size={20} color={t.palette.accentText} />
                </View>
                <AssetClassMotif cls={cls} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text style={t.type.h3}>{ASSET_CLASS_LABEL[cls]}</Text>
                {list.length ? <Badge label={`${list.length} · ${maxLev}×`} /> : <Skeleton w={76} h={20} />}
              </View>
              <Text style={[t.type.body, { color: t.palette.muted }]}>{CLASS_BLURB[cls]}</Text>
              <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
                {top.map((m) => (
                  <Text key={m.coin} style={[t.type.figureMeta, { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm, backgroundColor: t.palette.board }]}>
                    {displaySymbol(m.coin)} {fmtPct(m.change24h, { sign: true })}
                  </Text>
                ))}
              </View>
            </SpotlightSurface>
          );
        })}
        <SpotlightSurface style={[{ flexGrow: 1, padding: space.xl, gap: space.md, borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: t.palette.border, justifyContent: 'center', overflow: 'hidden' }, staggerStyle(5)]}>
          <Text style={t.type.h3}>Picked a market?</Text>
          <Text style={[t.type.body, { color: t.palette.muted }]}>Place a market or limit order with a take profit and stop loss. Wake fills it against the live order book and shows your liquidation price before you confirm.</Text>
          <Button label="Open the terminal" iconRight="arrowRight" href="/sign-in" style={{ alignSelf: 'flex-start' }} />
        </SpotlightSurface>
      </Columns>
    </Section>
  );
}

/** A live example: a real leaderboard trader's open positions, scaled to a $4,000 copy. */
function CopySection() {
  const t = useTheme();
  const styles = useStyles();
  const { atLeast } = useBreakpoint();
  const leader = useMemo(() => rankLeaders(LEADERBOARD.rows, 'month', 'pnl').find((r) => r.name) ?? LEADERBOARD.rows[0], []);
  const acct = useAccountState(leader.address, 30_000);
  const allocation = 4_000;
  const cap = 5;
  const scale = acct.data && acct.data.accountValue > 0 ? allocation / acct.data.accountValue : 0;
  const all = acct.data?.positions ?? [];
  // Same rule as the copy engine: if the scaled book needs more than allocation × cap, shrink it to fit.
  const scaledTotal = all.reduce((s, p) => s + p.positionValue, 0) * scale;
  const fit = scaledTotal > allocation * cap ? (allocation * cap) / scaledTotal : 1;
  const positions = [...all].sort((a, b) => b.positionValue - a.positionValue).slice(0, 4);
  return (
    <Section tinted eyebrow="Copy trading" title="Copy the traders you already watch" lede="Pick anyone on the leaderboard or paste an address. Wake mirrors their positions into your account, scaled to what you allocate, and keeps them in sync every 30 seconds.">
      <View style={{ flexDirection: atLeast('lg') ? 'row' : 'column', gap: 32 }}>
        <View style={{ flex: 1, gap: space.xl }}>
          {[
            { n: '01', title: 'Choose a trader', body: 'Start from Discover, a wallet you follow, or any address. You see their return, drawdown and what they hold first.' },
            { n: '02', title: 'Set your limits', body: 'An allocation, a leverage cap and a stop loss on the whole copy. Mirror what they hold now or only new trades.' },
            { n: '03', title: 'Stay in control', body: 'Pause, edit or stop at any time, and keep or close the positions. Every action lands in the copy’s log.' },
          ].map((s) => (
            <View key={s.n} style={{ flexDirection: 'row', gap: space.lg }}>
              <Text style={[t.type.figureMeta, { color: t.palette.accentText, paddingTop: 4 }]}>{s.n}</Text>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={t.type.h3}>{s.title}</Text>
                <Text style={[t.type.body, { color: t.palette.muted }]}>{s.body}</Text>
              </View>
            </View>
          ))}
        </View>
        <SpotlightSurface style={[styles.panel, { flex: 1.1 }]}>
          <View {...wakeTag('card')} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <AddressAvatar address={leader.address} size={36} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={t.type.title} numberOfLines={1}>
                Copying {leaderName(leader)}
              </Text>
              <Text style={t.type.small}>
                {fmtUsd(leader.pnl.month, { compact: true, sign: true })} in 30 days · {fmtPct(leader.roi.month, { sign: true })} ROI
              </Text>
            </View>
            <Badge label="Live example" tone="up" dot />
          </View>
          <View style={{ flexDirection: 'row', gap: space.xl, flexWrap: 'wrap' }}>
            <Figure label="Allocation" value={fmtUsd(allocation, { dp: 0 })} />
            <Figure label="Their account" value={acct.data ? fmtUsd(acct.data.accountValue, { compact: true }) : '—'} />
            <Figure label="Scale" value={scale ? `${(scale * fit * 100).toFixed(scale < 0.001 ? 4 : 3)}%` : '—'} />
            <Figure label="Leverage cap" value={`${cap}×`} />
            <Figure label="Stop loss" value="−30%" />
          </View>
          <View>
            <View style={[styles.row, { paddingTop: 0 }]}>
              <Text style={[t.type.section, { flex: 1.2 }]}>Market</Text>
              <Text style={[t.type.section, { flex: 1, textAlign: 'right' }]}>Their size</Text>
              <Text style={[t.type.section, { flex: 1, textAlign: 'right' }]}>Your size</Text>
            </View>
            {acct.data ? (
              positions.length ? (
                positions.map((p) => {
                  const yours = p.positionValue * scale * fit;
                  return (
                    <View key={p.coin} style={[styles.row, styles.divider]}>
                      <View style={{ flex: 1.2, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={[t.type.label, { color: t.palette.fg }]}>{displaySymbol(p.coin)}</Text>
                        <Text style={[t.type.small, { color: p.side === 'long' ? t.palette.upText : t.palette.downText }]}>{p.side === 'long' ? 'Long' : 'Short'}</Text>
                      </View>
                      <Text style={[t.type.figure, { flex: 1, textAlign: 'right', fontSize: 13 }]}>{fmtUsd(p.positionValue, { compact: true })}</Text>
                      <Text style={[t.type.figure, { flex: 1, textAlign: 'right', fontSize: 13, color: yours < MIN_COPY_POSITION_USD ? t.palette.muted : t.palette.fg }]}>{yours < MIN_COPY_POSITION_USD ? 'Skipped' : fmtUsd(yours, { dp: 0 })}</Text>
                    </View>
                  );
                })
              ) : (
                <Text style={[t.type.meta, { paddingVertical: space.md }]}>{leaderName(leader)} is flat right now. A copy would open positions as they trade.</Text>
              )
            ) : (
              <View style={{ gap: 8, paddingTop: 8 }}>
                <Skeleton h={18} />
                <Skeleton h={18} />
                <Skeleton h={18} />
              </View>
            )}
          </View>
          <Text style={t.type.small}>
            Their largest open positions, read live from Hyperliquid{all.length > positions.length ? ` (${all.length} in all)` : ''}. Sizes are notional; {fit < 1 ? `the copy is scaled down to stay within ${cap}× your allocation, and ` : ''}positions that would scale below {fmtUsd(MIN_COPY_POSITION_USD, { dp: 0 })} are skipped.
          </Text>
        </SpotlightSurface>
      </View>
    </Section>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text style={t.type.small}>{label}</Text>
      <Text style={t.type.figure}>{value}</Text>
    </View>
  );
}

function PaperSection() {
  const t = useTheme();
  const styles = useStyles();
  const { atLeast } = useBreakpoint();
  return (
    <Section eyebrow="Paper trading" title="Real prices. Real rules. No real money." lede="The paper account behaves like a Hyperliquid account, so what you learn carries over.">
      <View style={{ flexDirection: atLeast('lg') ? 'row' : 'column', gap: 32, alignItems: atLeast('lg') ? 'flex-start' : 'stretch' }}>
        <View style={{ flex: 1, gap: space.md }}>
          <Tick>Market orders fill level by level against the live order book, so size has a cost.</Tick>
          <Tick>Liquidation uses Hyperliquid’s maintenance margin: half the initial margin at the market’s maximum leverage.</Tick>
          <Tick>Funding is charged or paid every hour at the live rate, and shown apart from trading PnL.</Tick>
          <Tick>Take profit, stop loss and resting limit orders keep working while you are away.</Tick>
          <Tick>Monthly and financial-year statements, with a CSV export of every fill.</Tick>
        </View>
        <View style={[styles.panel, { flex: 1 }]}>
          <Text style={t.type.section}>Example · BTC long, 10× on a 40× market</Text>
          {[
            ['Margin', '$1,000'],
            ['Position', '$10,000 at $100,000'],
            ['Maintenance rate', '1.25%'],
            ['Liquidation price', '$91,139 (8.9% away)'],
            ['Funding at +0.0013%/h', '≈ $3.12 a day'],
          ].map(([k, v], i) => (
            <View key={k} style={[styles.row, i > 0 && styles.divider]}>
              <Text style={[t.type.meta, { flex: 1 }]}>{k}</Text>
              <Text style={t.type.figure}>{v}</Text>
            </View>
          ))}
          <Text style={t.type.small}>The same numbers the terminal shows on the order ticket before you place the trade.</Text>
        </View>
      </View>
    </Section>
  );
}

function LearnEarn() {
  const t = useTheme();
  const styles = useStyles();
  return (
    <Section tinted eyebrow="Learn & earn" title="Learn the mechanics, then get paid to share" lede="A short course built into the app, and a referral programme that pays in USDC.">
      <Columns cols={2}>
        <View style={[styles.panel, { flexGrow: 1 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={t.type.h3}>Wake Academy</Text>
            <Badge label={`${OUTLINE.length} modules · a question per lesson`} tone="brand" />
          </View>
          {OUTLINE.map((m, i) => (
            <View key={m.id} style={[styles.row, i > 0 && styles.divider, { alignItems: 'flex-start' }]}>
              <Text style={[t.type.figureMeta, { width: 22, paddingTop: 2 }]}>{i + 1}</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[t.type.label, { color: t.palette.fg }]}>{m.title}</Text>
                <Text style={t.type.small}>{m.blurb}</Text>
              </View>
            </View>
          ))}
          <View style={{ flexGrow: 1 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' }}>
            <Button label="Start the first lesson" variant="secondary" iconRight="arrowRight" href="/sign-in" />
            <Text style={[t.type.small, { flex: 1, minWidth: 200 }]}>Each lesson ends with a question and a link to try it on paper.</Text>
          </View>
        </View>
        <View style={[styles.panel, { flexGrow: 1 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={t.type.h3}>Rewards</Text>
            <Badge label="Paid in USDC" tone="up" />
          </View>
          <Text style={[t.type.body, { color: t.palette.muted }]}>
            Friends you invite get {TRIAL_DAYS} days of Pro free. When they subscribe, you earn a share of what they pay for {REWARD_MONTHS} months. Points from lessons, paper trades and copies raise your tier.
          </Text>
          {TIERS.map((tier, i) => (
            <View key={tier.id} style={[styles.row, i > 0 && styles.divider]}>
              <Text style={[t.type.label, { flex: 1, color: t.palette.fg }]}>{tier.name}</Text>
              <Text style={[t.type.small, { flex: 1.4 }]}>{tier.min ? `from ${tier.min.toLocaleString('en-US')} points` : 'when you join'}</Text>
              <Text style={[t.type.figure, { color: t.palette.accentText }]}>{fmtPct(tier.share, { dp: 0 })}</Text>
            </View>
          ))}
          <View style={{ flexGrow: 1 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' }}>
            <Button label="Get your invite link" variant="secondary" iconRight="arrowRight" href="/sign-in" />
            <Text style={[t.type.small, { flex: 1, minWidth: 200 }]}>Payouts on the 1st of each month.</Text>
          </View>
        </View>
      </Columns>
    </Section>
  );
}

function TradeFaq() {
  const t = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <>
      <Section eyebrow="Questions" title="Before you place a trade">
        <View style={{ maxWidth: 820, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.palette.border }}>
          {TRADE_FAQS.map((f, i) => {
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
      <Container style={{ paddingBottom: 104 }}>
        <View style={styles.cta}>
          <Text style={[t.type.h1, { textAlign: 'center' }]}>Your first trade is on us</Text>
          <Text style={[t.type.lead, { textAlign: 'center', maxWidth: 560 }]}>{fmtUsd(STARTING_BALANCE, { dp: 0 })} of paper money, live markets, no card and no wallet connection.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md }}>
            <Button label="Open the terminal" size="lg" href="/sign-in" iconRight="arrowRight" />
            <Button label="Start free" size="lg" variant="secondary" href="/sign-up" />
          </View>
          <Text style={[t.type.small, { textAlign: 'center', maxWidth: 560 }]}>Paper trading only. Nothing in Wake is investment advice, and perpetual futures can lose money quickly.</Text>
        </View>
      </Container>
    </>
  );
}

const useStyles = makeStyles((t) => {
  const p = t.palette;
  return {
    band: { paddingVertical: space.lg, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: p.border, backgroundColor: p.surface },
    tick: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: p.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border },
    panel: { padding: space.xl, gap: space.lg, borderRadius: radius.lg, backgroundColor: p.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
    cta: { alignItems: 'center', gap: space.lg, paddingVertical: 72, paddingHorizontal: space.xl, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, backgroundColor: p.surface, overflow: 'hidden' },
  };
});
