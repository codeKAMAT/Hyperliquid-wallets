import { type BillingCycle, PLANS } from '@wallet-monitor/core/saas/demo';
import { Icon } from '@wallet-monitor/ui/components';
import { Badge } from '@wallet-monitor/ui/ds/Badge';
import { Button } from '@wallet-monitor/ui/ds/Button';
import { EmptyState } from '@wallet-monitor/ui/ds/Feedback';
import { TextField } from '@wallet-monitor/ui/ds/Field';
import { Pills } from '@wallet-monitor/ui/ds/Tabs';
import { PlanGrid } from '@wallet-monitor/ui/pages/settings/Workspace';
import { useBreakpoint } from '@wallet-monitor/ui/responsive';
import { useTheme } from '@wallet-monitor/ui/ThemeProvider';
import { radius, space } from '@wallet-monitor/ui/theme';
import { PressableLink } from '@wallet-monitor/ui/ds/PressableLink';
import { type Href, Link, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { CHANGELOG, DOCS, type Doc, FAQS, FEATURE_GROUPS, LEGAL, POSTS } from './content';
import { Columns, Container, FeatureTile, PageHero, Prose, Section, usePageTitle } from './ui';

type PressState = { pressed: boolean; hovered?: boolean };

const fmtDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

// ------------------------------------------------------------------ pricing

const LIMIT_ROWS: readonly { label: string; get: (p: (typeof PLANS)[number]) => string }[] = [
  { label: 'Live (streamed) wallets', get: (p) => String(p.limits.liveWallets) },
  { label: 'Tracked wallets', get: (p) => (p.limits.trackedWallets === null ? 'Unlimited' : String(p.limits.trackedWallets)) },
  { label: 'Alert rules', get: (p) => (p.limits.rules === null ? 'Unlimited' : String(p.limits.rules)) },
  { label: 'Seats', get: (p) => (p.limits.seats === null ? 'Unlimited' : String(p.limits.seats)) },
  { label: 'Trade history', get: (p) => (p.limits.historyDays === null ? 'Unlimited' : `${p.limits.historyDays} days`) },
  { label: 'API calls per day', get: (p) => (p.limits.apiCallsPerDay ? p.limits.apiCallsPerDay.toLocaleString('en-US') : '—') },
];

const FEATURE_ROWS: readonly { label: string; from: number }[] = [
  { label: 'Live tape, markets and leaderboard', from: 0 },
  { label: 'Email and in-app alerts', from: 0 },
  { label: 'Slack, Telegram, Discord and webhooks', from: 1 },
  { label: 'Wallet compare and private notes', from: 1 },
  { label: 'CSV export', from: 1 },
  { label: 'Roles and permissions', from: 2 },
  { label: 'Shared watchlists', from: 2 },
  { label: 'Audit log', from: 2 },
  { label: 'Scheduled reports', from: 2 },
  { label: 'SAML SSO and SCIM', from: 3 },
  { label: 'Uptime SLA and named support', from: 3 },
];

export function PricingPage() {
  usePageTitle('Pricing');
  const t = useTheme();
  const router = useRouter();
  const { atLeast } = useBreakpoint();
  const [cycle, setCycle] = useState<BillingCycle>('yearly');
  return (
    <>
      <PageHero eyebrow="Pricing" title="Simple plans that grow with your desk" lede="Free for one trader. Pro is free for 14 days, no card needed. Save about 20% with yearly billing.">
        <Pills
          value={cycle}
          onChange={setCycle}
          options={[
            { value: 'monthly', label: 'Monthly' },
            { value: 'yearly', label: 'Yearly · save 20%' },
          ]}
        />
      </PageHero>
      <Container style={{ paddingBottom: 64 }}>
        <PlanGrid cycle={cycle} onChoose={(id) => router.push(id === 'enterprise' ? '/contact' : '/sign-up')} ctaFor={(id) => (id === 'enterprise' ? 'Talk to us' : id === 'free' ? 'Start free' : 'Start 14-day trial')} />
      </Container>
      <Section tinted eyebrow="Compare plans" title="Every limit, side by side">
        <ScrollView horizontal={!atLeast('sm')} showsHorizontalScrollIndicator={false} focusable={!atLeast('sm')} role={!atLeast('sm') ? 'region' : undefined} aria-label={!atLeast('sm') ? 'Plan comparison table' : undefined}>
          <View style={{ minWidth: atLeast('sm') ? '100%' : 560, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: t.palette.border, overflow: 'hidden', backgroundColor: t.palette.bg }}>
            <View style={[rowStyle(t), { backgroundColor: t.palette.board }]}>
              <Text style={[t.type.label, { flex: 2 }]}>{atLeast('sm') ? 'Plan' : ''}</Text>
              {PLANS.map((p) => (
                <Text key={p.id} style={[t.type.label, { flex: 1, textAlign: 'center' }]} numberOfLines={1}>
                  {p.name}
                </Text>
              ))}
            </View>
            {LIMIT_ROWS.map((r) => (
              <View key={r.label} style={rowStyle(t)}>
                <Text style={[t.type.body, { flex: 2, color: t.palette.fg2 }]}>{r.label}</Text>
                {PLANS.map((p) => (
                  <Text key={p.id} style={[t.type.figure, { flex: 1, textAlign: 'center' }]}>
                    {r.get(p)}
                  </Text>
                ))}
              </View>
            ))}
            {FEATURE_ROWS.map((r) => (
              <View key={r.label} style={rowStyle(t)}>
                <Text style={[t.type.body, { flex: 2, color: t.palette.fg2 }]}>{r.label}</Text>
                {PLANS.map((p, i) => (
                  <View key={p.id} style={{ flex: 1, alignItems: 'center' }} accessible accessibilityRole="image" accessibilityLabel={i >= r.from ? `${p.name}: included` : `${p.name}: not included`}>
                    {i >= r.from ? <Icon name="check" size={17} color={t.palette.upText} /> : <Text style={t.type.meta}>—</Text>}
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </Section>
      <Section eyebrow="FAQ" title="Billing questions">
        <Columns cols={2}>
          {[
            { q: 'Can I change plans later?', a: 'Any time, from Settings → Billing. Upgrades apply immediately and are prorated; downgrades apply at the end of the period.' },
            { q: 'What counts as a seat?', a: 'Each member of the workspace. Pending invites don’t count until accepted.' },
            { q: 'Do you offer refunds?', a: 'Yearly plans can be refunded in full within 30 days.' },
            ...FAQS.slice(0, 1),
          ].map((f) => (
            <View key={f.q} style={{ gap: 8 }}>
              <Text style={t.type.h3}>{f.q}</Text>
              <Text style={[t.type.body, { color: t.palette.muted }]}>{f.a}</Text>
            </View>
          ))}
        </Columns>
      </Section>
    </>
  );
}

function rowStyle(t: ReturnType<typeof useTheme>) {
  return { flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.md, paddingHorizontal: space.lg, minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.palette.border };
}

// ------------------------------------------------------------------ features

export function FeaturesPage() {
  usePageTitle('Product');
  return (
    <>
      <PageHero
        eyebrow="Product"
        title="Everything a desk needs to follow Hyperliquid flow"
        lede="Live monitoring, research, alerts and a team workspace, on web, iOS and Android."
        actions={[
          { label: 'Start free', href: '/sign-up', iconRight: 'arrowRight' },
          { label: 'Open the live demo', href: '/sign-in', variant: 'secondary' },
        ]}
      />
      {FEATURE_GROUPS.map((g, i) => (
        <Section key={g.id} id={g.id} tinted={i % 2 === 0} eyebrow={g.title} title={g.lede} pad="md">
          <Columns cols={3}>
            {g.items.map((f) => (
              <FeatureTile key={f.title} icon={f.icon} title={f.title} body={f.body} tag={f.tag} />
            ))}
          </Columns>
        </Section>
      ))}
    </>
  );
}

// ------------------------------------------------------------------ changelog

export function ChangelogPage() {
  usePageTitle('Changelog');
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const tone = { new: 'brand', improved: 'up', fixed: 'warn' } as const;
  return (
    <>
      <PageHero eyebrow="Changelog" title="What’s new in Wake" lede="Every release, newest first." />
      <Container style={{ paddingBottom: 96, gap: 56 }}>
        {CHANGELOG.map((r) => (
          <View key={r.version} style={{ flexDirection: atLeast('md') ? 'row' : 'column', gap: atLeast('md') ? 48 : 12 }}>
            <View style={{ width: atLeast('md') ? 200 : undefined, gap: 6 }}>
              <Badge label={`v${r.version}`} tone="brand" />
              <Text style={t.type.meta}>{fmtDate(r.date)}</Text>
            </View>
            <View style={{ flex: 1, gap: space.lg, maxWidth: 720 }}>
              <Text style={t.type.h2}>{r.title}</Text>
              <Text style={[t.type.body, { color: t.palette.muted, fontSize: 16, lineHeight: 26 }]}>{r.summary}</Text>
              <View style={{ gap: 10 }}>
                {r.items.map((it) => (
                  <View key={it.text} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                    <View style={{ width: 82 }}>
                      <Badge label={it.kind === 'new' ? 'New' : it.kind === 'improved' ? 'Improved' : 'Fixed'} tone={tone[it.kind]} />
                    </View>
                    <Text style={[t.type.body, { flex: 1, color: t.palette.fg2 }]}>{it.text}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        ))}
      </Container>
    </>
  );
}

// ------------------------------------------------------------------ blog

export function BlogIndexPage() {
  usePageTitle('Blog');
  const t = useTheme();
  const [tag, setTag] = useState<'all' | 'Design' | 'Engineering'>('all');
  const posts = POSTS.filter((p) => tag === 'all' || p.tag === tag).slice().sort((a, b) => b.date.localeCompare(a.date));
  const [lead, ...rest] = posts;
  return (
    <>
      <PageHero eyebrow="Blog" title="Notes on building Wake" lede="Design and engineering decisions behind a live trading product.">
        <Pills
          value={tag}
          onChange={setTag}
          options={[
            { value: 'all', label: 'All' },
            { value: 'Design', label: 'Design' },
            { value: 'Engineering', label: 'Engineering' },
          ]}
        />
      </PageHero>
      <Container style={{ paddingBottom: 96, gap: 24 }}>
        {lead ? <PostCard post={lead} large /> : null}
        <Columns cols={3}>
          {rest.map((p) => (
            <PostCard key={p.slug} post={p} />
          ))}
        </Columns>
        {!posts.length ? <Text style={t.type.meta}>No posts yet.</Text> : null}
      </Container>
    </>
  );
}

function PostCard({ post, large }: { post: (typeof POSTS)[number]; large?: boolean }) {
  const t = useTheme();
  return (
    <PressableLink href={`/blog/${post.slug}` as Href}
        accessibilityRole="link"
        style={({ hovered }: PressState) => ({
          flexGrow: 1,
          padding: large ? 32 : space.xl,
          gap: space.md,
          borderRadius: radius.lg,
          backgroundColor: t.palette.surface,
          borderWidth: 1,
          borderColor: hovered ? t.palette.brand : t.palette.border,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Badge label={post.tag} tone={post.tag === 'Design' ? 'violet' : 'brand'} />
          <Text style={t.type.small}>
            {fmtDate(post.date)} · {post.minutes} min read
          </Text>
        </View>
        <Text style={large ? [t.type.h1, { fontSize: 32, lineHeight: 38 }] : t.type.h3}>{post.title}</Text>
        <Text style={[t.type.body, { color: t.palette.muted }, large && { fontSize: 17, lineHeight: 27, maxWidth: 720 }]}>{post.excerpt}</Text>
      </PressableLink>
  );
}

export function BlogPostPage() {
  const t = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const post = POSTS.find((p) => p.slug === slug);
  usePageTitle(post?.title ?? 'Post not found');
  if (!post)
    return (
      <Container style={{ paddingVertical: 96 }}>
        <EmptyState icon="doc" title="That post doesn’t exist" body="It may have moved." action={{ label: 'All posts', href: '/blog' }} />
      </Container>
    );
  const more = POSTS.filter((p) => p.slug !== post.slug).slice(0, 2);
  return (
    <Container width={760} style={{ paddingTop: 64, paddingBottom: 96, gap: 32 }}>
      <Button label="All posts" icon="chevronLeft" variant="ghost" size="sm" href="/blog" style={{ alignSelf: 'flex-start', marginLeft: -12 }} />
      <View style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Badge label={post.tag} tone={post.tag === 'Design' ? 'violet' : 'brand'} />
          <Text style={t.type.small}>
            {fmtDate(post.date)} · {post.minutes} min read
          </Text>
        </View>
        <Text style={[t.type.display, { fontSize: 44, lineHeight: 50, letterSpacing: -0.9 }]} accessibilityRole="header">
          {post.title}
        </Text>
        <Text style={[t.type.lead, { fontSize: 20, lineHeight: 30 }]}>{post.excerpt}</Text>
      </View>
      <Prose blocks={post.body} />
      <View style={{ gap: space.lg, paddingTop: 32, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.palette.border }}>
        <Text style={t.type.section}>Keep reading</Text>
        <Columns cols={2}>
          {more.map((p) => (
            <PostCard key={p.slug} post={p} />
          ))}
        </Columns>
      </View>
    </Container>
  );
}

// ------------------------------------------------------------------ docs

const DOC_SECTIONS = ['Get started', 'Using Wake', 'Developers', 'Reference'] as const;

function DocsNav({ current, query }: { current?: string; query: string }) {
  const t = useTheme();
  const q = query.trim().toLowerCase();
  return (
    <View style={{ gap: space.xl }}>
      {DOC_SECTIONS.map((s) => {
        const docs = DOCS.filter((d) => d.section === s && (!q || `${d.title} ${d.summary}`.toLowerCase().includes(q)));
        if (!docs.length) return null;
        return (
          <View key={s} style={{ gap: 2 }}>
            <Text style={[t.type.section, { marginBottom: 6, paddingHorizontal: 10 }]}>{s}</Text>
            {docs.map((d) => {
              const active = d.slug === current;
              return (
                <PressableLink key={d.slug} href={`/docs/${d.slug}` as Href}
                    accessibilityRole="link"
                    accessibilityState={{ selected: active }}
                    style={({ hovered }: PressState) => ({ paddingVertical: 7, paddingHorizontal: 10, borderRadius: radius.sm, backgroundColor: active ? t.palette.accentTint : hovered ? t.palette.board : 'transparent' })}
                  >
                    <Text style={[t.type.body, { color: active ? t.palette.accentText : t.palette.fg2, fontWeight: active ? '600' : '400' }]}>{d.title}</Text>
                  </PressableLink>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

function DocsFrame({ current, children }: { current?: string; children: React.ReactNode }) {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const [query, setQuery] = useState('');
  return (
    <Container style={{ paddingTop: 48, paddingBottom: 96, flexDirection: atLeast('md') ? 'row' : 'column', gap: atLeast('md') ? 56 : 32 }}>
      <View style={{ width: atLeast('md') ? 240 : '100%', gap: space.lg }}>
        <TextField value={query} onChangeText={setQuery} placeholder="Search docs" icon="search" />
        {atLeast('md') || query ? <DocsNav current={current} query={query} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: space.xl, borderLeftWidth: atLeast('md') ? StyleSheet.hairlineWidth : 0, borderLeftColor: t.palette.border, paddingLeft: atLeast('md') ? 56 : 0 }}>{children}</View>
    </Container>
  );
}

export function DocsIndexPage() {
  usePageTitle('Docs');
  const t = useTheme();
  return (
    <DocsFrame>
      <View style={{ gap: space.md }}>
        <Text style={t.type.section}>Documentation</Text>
        <Text style={t.type.h1} accessibilityRole="header">
          Learn Wake
        </Text>
        <Text style={[t.type.lead, { maxWidth: 640 }]}>Guides for following wallets, building alerts and using the API.</Text>
      </View>
      {DOC_SECTIONS.map((s) => (
        <View key={s} style={{ gap: space.md }}>
          <Text style={t.type.h3}>{s}</Text>
          <Columns cols={2} gap={14}>
            {DOCS.filter((d) => d.section === s).map((d) => (
              <DocCard key={d.slug} doc={d} />
            ))}
          </Columns>
        </View>
      ))}
    </DocsFrame>
  );
}

function DocCard({ doc }: { doc: Doc }) {
  const t = useTheme();
  return (
    <PressableLink href={`/docs/${doc.slug}` as Href} accessibilityRole="link" style={({ hovered }: PressState) => ({ flexGrow: 1, padding: space.lg, gap: 6, borderRadius: radius.md, borderWidth: 1, borderColor: hovered ? t.palette.brand : t.palette.border, backgroundColor: t.palette.surface })}>
        <Text style={t.type.label}>{doc.title}</Text>
        <Text style={t.type.meta}>{doc.summary}</Text>
      </PressableLink>
  );
}

export function DocArticlePage() {
  const t = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const i = DOCS.findIndex((d) => d.slug === slug);
  const doc = DOCS[i];
  usePageTitle(doc ? `${doc.title} · Docs` : 'Docs');
  const prev = i > 0 ? DOCS[i - 1] : undefined;
  const next = i >= 0 && i < DOCS.length - 1 ? DOCS[i + 1] : undefined;
  return (
    <DocsFrame current={slug}>
      {doc ? (
        <>
          <View style={{ gap: space.sm }}>
            <Text style={t.type.section}>{doc.section}</Text>
            <Text style={t.type.h1} accessibilityRole="header">
              {doc.title}
            </Text>
            <Text style={[t.type.lead, { maxWidth: 640 }]}>{doc.summary}</Text>
          </View>
          <Prose blocks={doc.body} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingTop: space.xl, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.palette.border, maxWidth: 720 }}>
            {prev ? <Button label={prev.title} icon="chevronLeft" variant="ghost" href={`/docs/${prev.slug}` as Href} /> : <View />}
            {next ? <Button label={next.title} iconRight="chevronRight" variant="ghost" href={`/docs/${next.slug}` as Href} /> : null}
          </View>
        </>
      ) : (
        <EmptyState icon="doc" title="Page not found" body="That doc may have moved." action={{ label: 'All docs', href: '/docs' }} />
      )}
    </DocsFrame>
  );
}

// ------------------------------------------------------------------ legal

export function LegalPage() {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const page = useMemo(() => (doc && doc in LEGAL ? LEGAL[doc as keyof typeof LEGAL] : undefined), [doc]);
  usePageTitle(page?.title ?? 'Legal');
  return (
    <Container style={{ paddingTop: 64, paddingBottom: 96, flexDirection: atLeast('md') ? 'row' : 'column', gap: 48 }}>
      <View style={{ width: atLeast('md') ? 220 : '100%', gap: 4 }}>
        <Text style={[t.type.section, { marginBottom: 8 }]}>Legal</Text>
        {(Object.keys(LEGAL) as (keyof typeof LEGAL)[]).map((k) => (
          <Link key={k} href={`/legal/${k}` as Href} style={[t.type.body, { paddingVertical: 6, color: k === doc ? t.palette.accentText : t.palette.fg2, fontWeight: k === doc ? '600' : '400' }]}>
            {LEGAL[k].title}
          </Link>
        ))}
      </View>
      <View style={{ flex: 1, gap: space.xl }}>
        {page ? (
          <>
            <View style={{ gap: 8 }}>
              <Text style={t.type.h1} accessibilityRole="header">
                {page.title}
              </Text>
              <Text style={t.type.meta}>Last updated {fmtDate(page.updated)}</Text>
            </View>
            <Prose blocks={page.body} />
          </>
        ) : (
          <EmptyState icon="doc" title="Document not found" action={{ label: 'Terms of Service', href: '/legal/terms' }} />
        )}
      </View>
    </Container>
  );
}
