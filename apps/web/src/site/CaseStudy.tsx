import { Icon, type IconName } from '@wallet-monitor/ui/components';
import { Badge } from '@wallet-monitor/ui/ds/Badge';
import { Button } from '@wallet-monitor/ui/ds/Button';
import { SpotlightSurface, wakeTag } from '@wallet-monitor/ui/motion';
import { useBreakpoint } from '@wallet-monitor/ui/responsive';
import { useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { radius, space } from '@wallet-monitor/ui/theme';
import type { Href } from 'expo-router';
import React, { useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { UX_LAWS } from './DesignSystem';
import { Columns, Container, Section, Tick, usePageTitle } from './ui';

const REPO = 'https://github.com/codeKAMAT/Hyperliquid-wallets' as Href;

/** Counted from the route tree and source, December 2026. */
export const NUMBERS = [
  { value: '58', label: 'routes across marketing, auth, onboarding, app and settings' },
  { value: '40+', label: 'design-system components, plus 7 chart types' },
  { value: '346', label: 'automated tests: 194 unit, 60 end-to-end, 92 accessibility audits' },
  { value: '0', label: 'chart or UI libraries. Hand-built on react-native-svg' },
] as const;

const META = [
  { label: 'Role', value: 'Product design lead and frontend engineer (solo)' },
  { label: 'Timeline', value: 'December 2026' },
  { label: 'Platforms', value: 'Web (PWA), iOS, Android' },
  { label: 'Stack', value: 'Expo SDK 58, React Native 0.88, TypeScript, Expo Router' },
] as const;

const PERSONAS: readonly { icon: IconName; title: string; job: string }[] = [
  { icon: 'building', title: 'Desk lead', job: 'Know the moment a wallet we watch moves size, and make sure the right people on the team saw it.' },
  { icon: 'person', title: 'Independent trader', job: 'Find traders worth following and see what they are doing before it shows up on social media.' },
  { icon: 'reports', title: 'Analyst', job: 'Compare traders over time, export the data, and share a view with the desk.' },
];

const IA: readonly { title: string; tone: 'brand' | 'violet' | 'up' | 'warn'; pages: readonly string[] }[] = [
  { title: 'Marketing', tone: 'violet', pages: ['Landing', 'Product', 'Pricing', 'Docs ×9', 'Blog ×4', 'Changelog', 'About', 'Careers', 'Contact', 'Security', 'Status', 'Legal ×4', 'Design system', 'Case study'] },
  { title: 'Auth and setup', tone: 'warn', pages: ['Sign in', 'Sign up', 'Check email', 'Verify email', 'Forgot password', 'Reset password', 'Two-factor', 'Accept invite', 'Onboarding (4 steps)'] },
  { title: 'Product', tone: 'brand', pages: ['Dashboard', 'Live tape', 'Watchlists', 'Watchlist', 'Discover', 'Markets', 'Market', 'Wallet profile (5 tabs)', 'Compare', 'Alert inbox', 'Rules', 'Rule builder', 'Notifications', 'Reports'] },
  { title: 'Settings', tone: 'up', pages: ['Profile', 'Security', 'Notifications', 'Appearance', 'Workspace', 'Team', 'Billing', 'Plans', 'Invoice', 'Integrations', 'Audit log', 'API keys', 'Webhooks', 'Diagnostics', 'Danger zone'] },
];

const DECISIONS: readonly { title: string; problem: string; decision: string; law: string }[] = [
  {
    title: 'A live feed that holds still',
    problem: 'Busy wallets print several fills a second. Rows moving under the cursor caused misreads.',
    decision: 'Pause freezes the list and counts new prints in a pill. New rows flash once in their side’s tint, then settle.',
    law: 'Change blindness',
  },
  {
    title: 'Alert rules as a sentence',
    problem: 'A single form with trigger, wallets, threshold and channels was easy to get subtly wrong.',
    decision: 'Four steps, one decision each, with defaults. A live sentence underneath says exactly what will happen.',
    law: 'Hick’s law · Recognition over recall',
  },
  {
    title: 'Honest about what’s simulated',
    problem: 'A demo SaaS invites distrust if fake data looks real next to real data.',
    decision: 'Market and wallet data are live. Accounts, billing, invites and API endpoints are labelled as simulated wherever they appear.',
    law: 'Trust and credibility',
  },
  {
    title: 'Keyboard first for power users',
    problem: 'Analysts jump between wallets, markets and settings dozens of times an hour.',
    decision: '⌘K palette over pages, live wallets, 80 markets, 60 traders and actions. Pasting an address opens it.',
    law: 'Recognition over recall · Fitts’s law',
  },
  {
    title: 'Accessible by construction',
    problem: 'Dense rows were announced cell by cell, some buttons sat inside clickable rows, and tinted badges dipped under 4.5:1 in dark mode.',
    decision: 'Design-system primitives fix it once: VisuallyHidden and Spoken for one-sentence names, table columns that keep controls outside the row target, AA-checked colour tokens. axe audits every page in both themes in CI.',
    law: 'WCAG 2.2 AA · Label in Name',
  },
  {
    title: 'Tables that shrink, not scroll',
    problem: 'Eight-column tables became unusable on phones.',
    decision: 'Each column declares the breakpoint it hides below. Phones keep the two or three that matter.',
    law: 'Progressive disclosure',
  },
];

const PRACTICES = [
  'Monorepo by responsibility: core (domain, data, view models), ui (design system and screens), apps (routes only).',
  'Strict TypeScript and the React Compiler lint rules: no ref reads during render, no mutation after render.',
  'Domain logic unit-tested against API-shaped fixtures (the exact userFills and WsFill payloads): parsing, merge and dedupe, thresholds, links.',
  'Playwright journeys (sign-up to dashboard, ⌘K, alert builder, deep links, redirect safety) on desktop and phone, against the production build.',
  'An axe-core WCAG 2.2 AA audit of all 46 pages in light and dark mode. CI fails the pull request on any violation.',
  'CI on every push: typecheck, lint, unit tests, a production build with a bundle report, then end-to-end and accessibility.',
  'Small, technical, conventional commits in phases, so history reads as a changelog.',
  'An AGENTS.md contributor guide: where code goes, which docs to trust, what to run before calling something done.',
];

const SCALE = [
  { title: 'Ownership', body: 'Teams own packages, not pages: a platform team owns core, a design-systems pair owns ui/ds, feature teams own routes.' },
  { title: 'Design-system governance', body: 'New components start as an RFC with states (loading, empty, error, offline), a11y notes and a specimen on the design-system page.' },
  { title: 'Review checklist', body: 'Every PR answers: what does this look like slow, empty, offline, on a phone, with a screen reader, in light mode?' },
  { title: 'Product metrics', body: 'Time to first alert, alert precision (alerts opened ÷ alerts sent), D7 retention of watchlist creators, crash-free sessions.' },
];

/** The portfolio case study: problem, process, decisions, system, architecture and leadership. */
export default function CaseStudyPage() {
  usePageTitle('Case study');
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  return (
    <>
      <Container style={{ paddingTop: atLeast('md') ? 96 : 56, paddingBottom: 56, gap: space.xl }}>
        <Text style={[t.type.section, { color: t.palette.accentText }]}>Case study</Text>
        <Text style={[t.type.display, { maxWidth: 940 }, !atLeast('md') && { fontSize: 38, lineHeight: 42, letterSpacing: -0.8 }]} accessibilityRole="header">
          From a five-wallet take-home to a complete trading SaaS
        </Text>
        <Text style={[t.type.lead, { maxWidth: 720, fontSize: atLeast('md') ? 20 : 17, lineHeight: atLeast('md') ? 31 : 27 }]}>
          How I took a brief to monitor five Hyperliquid wallets and designed, systematised and shipped the whole product around it: brand, design system, 58 routes and three platforms.
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          <Button label="Open the live demo" size="lg" href="/sign-in" iconRight="arrowRight" />
          <Button label="Source on GitHub" size="lg" variant="secondary" href={REPO} icon="code" />
          <Button label="Design system" size="lg" variant="ghost" href="/design-system" />
        </View>
        <View style={{ flexDirection: atLeast('md') ? 'row' : 'column', gap: atLeast('md') ? 40 : 16, paddingTop: space.xl, marginTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.palette.border }}>
          {META.map((m) => (
            <View key={m.label} style={{ flex: 1, gap: 4 }}>
              <Text style={t.type.section}>{m.label}</Text>
              <Text style={[t.type.body, { color: t.palette.fg }]}>{m.value}</Text>
            </View>
          ))}
        </View>
      </Container>

      <View style={{ paddingVertical: 40, backgroundColor: t.palette.surface, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border }}>
        <Container>
          <Columns cols={4}>
            {NUMBERS.map((n) => (
              <View key={n.label} style={{ gap: 6 }}>
                <Text style={[t.type.figureLarge, { fontSize: 40, lineHeight: 46, color: t.palette.accentText }]}>{n.value}</Text>
                <Text style={t.type.meta}>{n.label}</Text>
              </View>
            ))}
          </Columns>
        </Container>
      </View>

      <Section eyebrow="01 · The brief" title="Monitor five wallets, live, everywhere" lede="The take-home asked for a real-time monitor of five Hyperliquid wallets on web and mobile, with alerts on large trades. I shipped that in v1.0, then asked what the product around it would need to be.">
        <Columns cols={3}>
          {[
            { t: 'Public API only', b: 'No backend. Everything from Hyperliquid’s info API and WebSocket, in the browser.' },
            { t: 'A shared rate limit', b: 'Every request is weighted. Every screen shares one budget, so none can starve the others.' },
            { t: 'Hostile data source', b: 'The leaderboard is a 40 MB file with no CORS. It can’t be fetched from a browser at all.' },
          ].map((c) => (
            <View key={c.t} style={{ gap: 8, padding: space.xl, borderRadius: radius.lg, backgroundColor: t.palette.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border }}>
              <Text style={t.type.section}>Constraint</Text>
              <Text style={t.type.h3}>{c.t}</Text>
              <Text style={[t.type.body, { color: t.palette.muted }]}>{c.b}</Text>
            </View>
          ))}
        </Columns>
      </Section>

      <Section tinted eyebrow="02 · Who it’s for" title="Three people, three jobs to be done">
        <Columns cols={3}>
          {PERSONAS.map((p) => (
            <View key={p.title} style={{ gap: space.md }}>
              <View style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.palette.accentTint }}>
                <Icon name={p.icon} size={22} color={t.palette.accentText} />
              </View>
              <Text style={t.type.h3}>{p.title}</Text>
              <Text style={[t.type.body, { color: t.palette.muted }]}>“{p.job}”</Text>
            </View>
          ))}
        </Columns>
      </Section>

      <Section eyebrow="03 · Information architecture" title="58 routes in four zones" lede="The product is grouped by job: watch, research, react, run the workspace. Marketing, auth and settings follow conventions people already know (Jakob’s law).">
        <Columns cols={4} gap={16}>
          {IA.map((z) => (
            <View key={z.title} style={{ gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border, backgroundColor: t.palette.surface, flexGrow: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={t.type.h3}>{z.title}</Text>
                <Badge label={String(z.pages.length)} tone={z.tone} />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {z.pages.map((p) => (
                  <View key={p} style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: t.palette.board }}>
                    <Text style={t.type.small}>{p}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </Columns>
      </Section>

      <Section tinted eyebrow="04 · Key decisions" title="Five calls that shaped the product">
        <View style={{ gap: space.lg }}>
          {DECISIONS.map((d, i) => (
            <View key={d.title} style={{ flexDirection: atLeast('md') ? 'row' : 'column', gap: atLeast('md') ? 40 : 12, padding: space.xl, borderRadius: radius.lg, backgroundColor: t.palette.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border }}>
              <View style={{ width: atLeast('md') ? 260 : undefined, gap: 8 }}>
                <Text style={[t.type.figureMeta, { color: t.palette.accentText }]}>{`0${i + 1}`}</Text>
                <Text style={t.type.h3}>{d.title}</Text>
                <Badge label={d.law} tone="violet" />
              </View>
              <View style={{ flex: 1, gap: space.md }}>
                <View style={{ gap: 4 }}>
                  <Text style={t.type.section}>Problem</Text>
                  <Text style={[t.type.body, { color: t.palette.fg2 }]}>{d.problem}</Text>
                </View>
                <View style={{ gap: 4 }}>
                  <Text style={t.type.section}>Decision</Text>
                  <Text style={[t.type.body, { color: t.palette.fg2 }]}>{d.decision}</Text>
                </View>
              </View>
            </View>
          ))}
        </View>
      </Section>

      <Section eyebrow="05 · Design system" title="Tokens first, then components" lede="The look carries over from v1: mocha on warm surfaces, Source Serif headlines, Geist Mono for every figure, all held in one token file. 17 type roles, a 4-point space scale, 85 icons mapped to SF Symbols and Material Symbols, and components that render natively on phones and as real HTML on the web.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          {['Tokens', '17 type roles', 'Buttons', 'Fields', 'Select', 'RadioCards', 'Tabs', 'Pills', 'DataTable', 'Dialog / sheet', 'Menu', 'Toast', 'Callout', 'Stepper', 'Meter', 'Stat', 'EmptyState', 'Skeleton', 'Badges', 'Avatars', 'VisuallyHidden', 'AreaChart', 'CandleChart', 'BarChart', 'Donut', 'Heatmap', 'LinesChart', 'Sparkline'].map((c) => (
            <Badge key={c} label={c} />
          ))}
        </View>
        <Button label="Explore the live design system" iconRight="arrowRight" variant="secondary" href="/design-system" style={{ alignSelf: 'flex-start' }} />
      </Section>

      <Section tinted eyebrow="06 · Principles in practice" title="Named UX laws, and where each one changed a decision">
        <View style={{ borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border, overflow: 'hidden', backgroundColor: t.palette.bg }}>
          {UX_LAWS.slice(0, 8).map((l, i) => (
            <View key={l.law} style={{ flexDirection: atLeast('md') ? 'row' : 'column', gap: atLeast('md') ? space.xl : 4, padding: space.lg, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: t.palette.border }}>
              <Text style={[t.type.label, { width: atLeast('md') ? 200 : undefined }]}>{l.law}</Text>
              <Text style={[t.type.body, { flex: 1, color: t.palette.fg2 }]}>{l.how}</Text>
            </View>
          ))}
        </View>
      </Section>

      <Section eyebrow="07 · Architecture" title="One codebase, clear boundaries" lede="Apps hold routes only. Screens and the design system live in ui. Domain logic, data and view models live in core, with no React Native imports in the domain.">
        <Architecture />
      </Section>

      <Section tinted eyebrow="08 · Engineering leadership" title="How it’s built, and how I’d grow the team around it">
        <View style={{ flexDirection: atLeast('lg') ? 'row' : 'column', gap: 48 }}>
          <View style={{ flex: 1, gap: space.md }}>
            <Text style={t.type.h3}>Practices in this repo</Text>
            {PRACTICES.map((p) => (
              <Tick key={p}>{p}</Tick>
            ))}
          </View>
          <View style={{ flex: 1, gap: space.lg }}>
            <Text style={t.type.h3}>Scaling to a team</Text>
            {SCALE.map((s) => (
              <View key={s.title} style={{ gap: 4 }}>
                <Text style={t.type.label}>{s.title}</Text>
                <Text style={[t.type.body, { color: t.palette.muted }]}>{s.body}</Text>
              </View>
            ))}
          </View>
        </View>
      </Section>

      <Section eyebrow="09 · What’s next" title="If this were going to production">
        <Columns cols={3}>
          {[
            { t: 'Server-side alerts', b: 'Evaluate rules on a server so alerts fire with the app closed, with push via APNs and FCM.' },
            { t: 'Real accounts and billing', b: 'Auth with passkeys, Stripe billing, and team invites by email.' },
            { t: 'Research on alert fatigue', b: 'Interview desks about which alerts they act on, then tune defaults and add digests.' },
          ].map((c) => (
            <View key={c.t} style={{ gap: 8 }}>
              <Text style={t.type.h3}>{c.t}</Text>
              <Text style={[t.type.body, { color: t.palette.muted }]}>{c.b}</Text>
            </View>
          ))}
        </Columns>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          <Button label="Try it live" size="lg" href="/sign-in" iconRight="arrowRight" />
          <Button label="About the author" size="lg" variant="secondary" href="/about" />
        </View>
      </Section>
    </>
  );
}

function Box({ title, items, tone }: { title: string; items: readonly string[]; tone: string }) {
  const t = useTheme();
  return (
    <SpotlightSurface style={{ flex: 1, minWidth: 220, padding: space.lg, gap: 8, borderRadius: radius.lg, borderWidth: 1.5, borderColor: tone, backgroundColor: t.palette.surface, overflow: 'hidden' }}>
      <View {...wakeTag('card')} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden />
      <Text style={t.type.h3}>{title}</Text>
      {items.map((i) => (
        <Text key={i} style={t.type.meta}>
          {i}
        </Text>
      ))}
    </SpotlightSurface>
  );
}

function Arrow({ label }: { label: string }) {
  const t = useTheme();
  const uid = useId().replace(/:/g, '');
  const { atLeast } = useBreakpoint();
  const horiz = atLeast('lg');
  return (
    <View {...wakeTag('svg-flow')} style={{ alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4 }}>
      {horiz ? (
        <Svg width={48} height={18} viewBox="0 0 48 18" aria-hidden>
          <Path d="M4 9 L40 9" stroke={t.palette.border} strokeWidth={1.5} />
          <Path id={`${uid}-flow`} d="M4 9 L40 9" stroke={t.palette.brand} strokeWidth={1.8} strokeDasharray="4 8" strokeLinecap="round" />
          <Path d="M36 4.5 L42 9 L36 13.5" stroke={t.palette.accentText} strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      ) : (
        <Icon name="arrowDown" size={20} color={t.palette.muted} />
      )}
      <Text style={[t.type.small, { textAlign: 'center' }]}>{label}</Text>
    </View>
  );
}

function Architecture() {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  return (
    <View style={{ gap: space.xl }}>
      <View style={{ flexDirection: atLeast('lg') ? 'row' : 'column', alignItems: 'stretch', gap: space.md }}>
        <Box title="apps/web · apps/mobile" tone={t.palette.violet} items={['Expo Router route files only', '/app mounted under a base path on web', 'Marketing site and shell (web only)']} />
        <Arrow label="imports" />
        <Box title="packages/ui" tone={t.palette.brand} items={['Design system (ds/)', '55 shared page components (pages/)', 'Theme, fonts, icons, motion']} />
        <Arrow label="imports" />
        <Box title="packages/core" tone={t.palette.up} items={['Domain: decimals, fills, thresholds', 'Data: socket, repositories, query cache', 'View models (MVVM), workspace store']} />
      </View>
      <View style={{ flexDirection: atLeast('lg') ? 'row' : 'column', alignItems: 'stretch', gap: space.md }}>
        <Box title="Hyperliquid WebSocket" tone={t.palette.border} items={['userFills per live wallet', 'snapshot, then deltas']} />
        <Arrow label="merge + dedupe" />
        <Box title="Repositories + KV cache" tone={t.palette.border} items={['newest-first, keyed by hash:tid', 'gap backfill on reconnect']} />
        <Arrow label="subscribe" />
        <Box title="View models → screens" tone={t.palette.border} items={['presenters format once', 'alerts fire exactly once']} />
      </View>
      <Text style={[t.type.small, { maxWidth: 720 }]}>REST reads (accounts, markets, candles, portfolio) go through one weighted rate limiter and a keyed stale-while-revalidate cache; polling pauses when the tab is hidden.</Text>
    </View>
  );
}
