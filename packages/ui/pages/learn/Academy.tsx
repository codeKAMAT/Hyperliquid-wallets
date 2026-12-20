import { academy, useAcademyProgress } from '@wallet-monitor/core/saas/academy';
import React, { useId, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Icon } from '../../components';
import { Badge } from '../../ds/Badge';
import { Button } from '../../ds/Button';
import { EmptyState } from '../../ds/Feedback';
import { TextField } from '../../ds/Field';
import { confirmDestructive } from '../../confirm';
import { Menu } from '../../ds/Overlay';
import { type LinkPressState, PressableLink } from '../../ds/PressableLink';
import { VisuallyHidden } from '../../ds/VisuallyHidden';
import { Card, Grid, PageHeader, Split } from '../../ds/Surface';
import { AnimatedNumber, wakeTag } from '../../motion';
import { useBreakpoint } from '../../responsive';
import { radius, space } from '../../theme';
import { useTheme } from '../../ThemeProvider';
import { Page, useNav } from '../Page';
import type { Module } from './content';
import { useCourse } from './course';

/**
 * The Academy: five short modules, one question per lesson, and a glossary. Progress is shown
 * as one number and one next step (goal-gradient effect: the closer the finish, the stronger
 * the pull), and every lesson links into the paper account so it can be practised at once.
 */
export default function Academy() {
  const t = useTheme();
  const nav = useNav();
  const progress = useAcademyProgress();
  const { LESSONS, MODULES } = useCourse();
  const done = new Set(progress.completed);
  const doneCount = LESSONS.filter((l) => done.has(l.slug)).length;
  const answered = Object.keys(progress.quiz).length;
  const correct = Object.values(progress.quiz).filter(Boolean).length;
  const pct = doneCount / LESSONS.length;

  // Resume where the reader left off; otherwise the first lesson not yet finished.
  const last = LESSONS.find((l) => l.slug === progress.lastLesson);
  const next = last && !done.has(last.slug) ? last : (LESSONS.find((l) => !done.has(l.slug)) ?? null);
  const minutesLeft = LESSONS.filter((l) => !done.has(l.slug)).reduce((s, l) => s + l.minutes, 0);
  const totalMinutes = LESSONS.reduce((s, l) => s + l.minutes, 0);

  const resetProgress = async () => {
    const yes = await confirmDestructive({ title: 'Reset your Academy progress?', message: 'Finished lessons and quiz results are cleared on this device.', confirmLabel: 'Reset progress' });
    if (yes) academy.reset();
  };

  return (
    <Page>
      <PageHeader
        eyebrow="Learn & earn"
        title="Academy"
        description={`${LESSONS.length} short lessons on perpetuals, leverage, funding, on-chain stocks and following smart money. Each one ends with a question and a way to try it on your paper account.`}
        actions={
          <>
            <Button label="Practise in the terminal" variant="secondary" icon="trade" href={nav.href('/trade')} />
            <Menu
              trigger={(open) => <Button label="More Academy actions" icon="more" iconOnly variant="ghost" onPress={open} />}
              items={[{ label: 'Reset progress', icon: 'refresh', danger: true, onPress: () => void resetProgress() }]}
            />
          </>
        }
      />

      <Split ratio={[3, 2]}>
        <Card tone="brand">
          <View style={{ gap: space.md }}>
            <Text style={t.type.section}>{next ? (doneCount ? 'Continue where you left off' : 'Start here') : 'Course complete'}</Text>
            {next ? (
              <>
                <View style={{ gap: 6 }}>
                  <Text style={t.type.meta}>
                    Module {MODULES.indexOf(next.module) + 1} · {next.module.title}
                  </Text>
                  <Text style={[t.type.h2, { fontSize: 26, lineHeight: 32 }]}>{next.title}</Text>
                  <Text style={[t.type.body, { color: t.palette.fg2 }]}>{next.summary}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap', marginTop: space.xs }}>
                  <Button label={doneCount ? 'Continue lesson' : 'Start the first lesson'} iconRight="arrowRight" href={nav.href(`/learn/${next.slug}`)} />
                  <Text style={t.type.meta}>
                    {next.minutes} min read · lesson {next.index + 1} of {LESSONS.length}
                  </Text>
                </View>
                <UpNext after={next.index} done={done} />
              </>
            ) : (
              <>
                <Text style={[t.type.h2, { fontSize: 26, lineHeight: 32 }]}>You finished every lesson.</Text>
                <Text style={[t.type.body, { color: t.palette.fg2 }]}>
                  You answered {correct} of {answered} questions right first time. The best next step is practice: copy a trader with a stop loss, or size a trade from its stop.
                </Text>
                <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
                  <Button label="Start a copy" icon="copyTrade" href={nav.href('/copy')} />
                  <Button label="Open the terminal" variant="secondary" icon="trade" href={nav.href('/trade')} />
                </View>
              </>
            )}
          </View>
        </Card>
        <Card title="Your progress" subtitle={`${totalMinutes} minutes in total`}>
          <View style={{ gap: space.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
              <MasteryRing pct={pct} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[t.type.label, { color: t.palette.fg }]}>
                  {doneCount} of {LESSONS.length} lessons
                </Text>
                <Text style={t.type.meta}>
                  {minutesLeft && doneCount ? `About ${minutesLeft} min remaining` : doneCount === LESSONS.length ? 'All modules unlocked' : 'Start with module 1'}
                </Text>
              </View>
            </View>
            <View
              style={{ height: 8, borderRadius: radius.pill, backgroundColor: t.palette.raised, overflow: 'hidden' }}
              accessibilityRole="progressbar"
              accessibilityLabel="Course progress"
              accessibilityValue={{ min: 0, max: LESSONS.length, now: doneCount }}
            >
              <View {...wakeTag('bar-fill')} style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: t.palette.brand, borderRadius: radius.pill }} />
            </View>
            <View style={{ gap: space.sm }}>
              {MODULES.map((m) => {
                const n = m.lessons.filter((l) => done.has(l.slug)).length;
                return (
                  <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                    <Text style={[t.type.label, { flex: 1 }]} numberOfLines={1}>
                      {m.title}
                    </Text>
                    <ModuleDots total={m.lessons.length} done={n} />
                  </View>
                );
              })}
            </View>
            <Text style={t.type.small}>{answered ? `Quiz: ${correct} of ${answered} right first time.` : 'Quiz results appear here as you answer.'}</Text>
          </View>
        </Card>
      </Split>

      <Grid cols={2} min={1} stagger>
        {MODULES.map((m, i) => (
          <ModuleCard key={m.id} module={m} n={i + 1} done={done} current={next?.slug ?? null} />
        ))}
        <Card title="Practise as you learn" subtitle="Paper money, live prices">
          <View style={{ gap: space.md }}>
            <Text style={[t.type.body, { color: t.palette.fg2 }]}>
              Your paper account trades against Hyperliquid’s live order books, with the same margin, liquidation and funding rules the lessons describe. Nothing you do there costs real money.
            </Text>
            {[
              { icon: 'trade' as const, label: 'Place a trade with a stop loss', path: '/trade/BTC' },
              { icon: 'copyTrade' as const, label: 'Copy a trader, with a stop on the copy', path: '/copy' },
              { icon: 'portfolio' as const, label: 'Read your statement: realized PnL vs funding', path: '/portfolio' },
            ].map((x) => (
              <PressableLink
                key={x.path}
                href={nav.href(x.path)}
                style={({ hovered, focused }: LinkPressState) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.md,
                  padding: space.md,
                  borderRadius: radius.md,
                  backgroundColor: hovered ? t.palette.raised : t.palette.board,
                  ...(focused ? { outlineColor: t.palette.brand, outlineWidth: 2, outlineStyle: 'solid' as const } : null),
                })}
              >
                <Icon name={x.icon} size={18} color={t.palette.accentText} />
                <Text style={[t.type.label, { flex: 1, color: t.palette.fg }]}>{x.label}</Text>
                <Icon name="chevronRight" size={16} color={t.palette.muted} />
              </PressableLink>
            ))}
          </View>
        </Card>
      </Grid>

      <Glossary />
    </Page>
  );
}

/** The two lessons after the current one, so the next step and the one after are both visible. */
function UpNext({ after, done }: { after: number; done: ReadonlySet<string> }) {
  const t = useTheme();
  const nav = useNav();
  const { atLeast } = useBreakpoint();
  const { LESSONS } = useCourse();
  const upcoming = LESSONS.slice(after + 1).filter((l) => !done.has(l.slug)).slice(0, 2);
  if (!upcoming.length) return null;
  return (
    <View style={{ marginTop: space.md, gap: space.xs }}>
      <Text style={[t.type.section, { marginBottom: space.xs }]}>After this</Text>
      {upcoming.map((l) => (
        <PressableLink
          key={l.slug}
          href={nav.href(`/learn/${l.slug}`)}
          style={({ hovered, focused }: LinkPressState) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.md,
            paddingVertical: space.sm,
            paddingHorizontal: space.md,
            marginHorizontal: -space.md,
            borderRadius: radius.md,
            backgroundColor: hovered ? t.palette.board : 'transparent',
            ...(focused ? { outlineColor: t.palette.brand, outlineWidth: 2, outlineStyle: 'solid' as const } : null),
          })}
        >
          <Text style={[t.type.small, t.common.mono, { width: 18 }]}>{l.index + 1}</Text>
          <Text style={[t.type.label, { flex: 1, minWidth: 0, color: t.palette.fg }]} numberOfLines={1}>
            {l.title}
          </Text>
          <Text style={[t.type.small, { flexShrink: 0 }]}>
            {atLeast('sm') ? `${l.module.title} · ` : ''}{l.minutes} min
          </Text>
        </PressableLink>
      ))}
    </View>
  );
}

function MasteryRing({ pct }: { pct: number }) {
  const t = useTheme();
  const uid = useId().replace(/:/g, '');
  const size = 84;
  const r = 34;
  const c = 2 * Math.PI * r;
  const dash = c * Math.max(0, Math.min(1, pct));
  return (
    <View {...wakeTag('svg-flow')} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} aria-hidden>
      <Svg width={size} height={size} viewBox="0 0 84 84">
        <Circle id={`${uid}-orbit`} cx={42} cy={42} r={40} stroke={t.palette.line} strokeWidth={1} strokeDasharray="3 5" fill="none" />
        <Circle cx={42} cy={42} r={r} stroke={t.palette.raised} strokeWidth={7} fill="none" />
        <Circle
          cx={42}
          cy={42}
          r={r}
          stroke={pct >= 1 ? t.palette.up : t.palette.brand}
          strokeWidth={7}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          transform="rotate(-90 42 42)"
        />
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
        <AnimatedNumber value={Math.round(pct * 100)} format={(v) => `${Math.round(v)}%`} style={[t.type.figure, { fontSize: 18, fontWeight: '600' }]} />
      </View>
    </View>
  );
}

function ModuleDots({ total, done }: { total: number; done: number }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} accessibilityRole="image" accessibilityLabel={`${done} of ${total} lessons done`}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ width: 18, height: 6, borderRadius: 3, backgroundColor: i < done ? t.palette.brand : t.palette.border }} />
      ))}
    </View>
  );
}

function ModuleCard({ module: m, n, done, current }: { module: Module; n: number; done: ReadonlySet<string>; current: string | null }) {
  const t = useTheme();
  const nav = useNav();
  const { atLeast } = useBreakpoint();
  const padX = atLeast('sm') ? space.xl : space.lg;
  const { LESSONS } = useCourse();
  const count = m.lessons.filter((l) => done.has(l.slug)).length;
  const minutes = m.lessons.reduce((s, l) => s + l.minutes, 0);
  const complete = count === m.lessons.length;
  return (
    <Card
      title={`${n}. ${m.title}`}
      subtitle={`${m.lessons.length} lessons · ${minutes} min`}
      action={complete ? <Badge label="Done" tone="up" icon="check" /> : count ? <Badge label={`${count}/${m.lessons.length}`} tone="brand" /> : null}
      padded={false}
    >
      <Text style={[t.type.meta, { paddingHorizontal: padX, paddingBottom: space.md }]}>{m.blurb}</Text>
      {m.lessons.map((l) => {
        const finished = done.has(l.slug);
        const isNext = l.slug === current;
        return (
          <PressableLink
            key={l.slug}
            href={nav.href(`/learn/${l.slug}`)}
            style={({ hovered, focused }: LinkPressState) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.md,
              paddingHorizontal: padX,
              paddingVertical: space.md,
              borderTopWidth: 1,
              borderTopColor: t.palette.line,
              backgroundColor: hovered ? t.palette.board : 'transparent',
              ...(focused ? { outlineColor: t.palette.brand, outlineWidth: 2, outlineStyle: 'solid' as const, outlineOffset: -2 } : null),
            })}
          >
            <View
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: finished ? t.palette.upTint : isNext ? t.palette.accentTint : t.palette.board,
              }}
            >
              {finished ? (
                <Icon name="check" size={14} color={t.palette.upText} />
              ) : (
                <Text style={[t.type.small, t.common.mono, { color: isNext ? t.palette.accentText : t.palette.muted }]}>{LESSONS.findIndex((x) => x.slug === l.slug) + 1}</Text>
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={[t.type.label, { color: t.palette.fg }]} numberOfLines={2}>
                {l.title}
              </Text>
              <Text style={t.type.small} numberOfLines={2}>
                {l.summary}
              </Text>
            </View>
            {isNext ? <Badge label="Up next" tone="brand" /> : <Text style={[t.type.small, t.common.mono, { flexShrink: 0 }]}>{l.minutes} min</Text>}
            {finished ? <VisuallyHidden>, finished</VisuallyHidden> : null}
          </PressableLink>
        );
      })}
    </Card>
  );
}

function Glossary() {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const { GLOSSARY } = useCourse();
  const [q, setQ] = useState('');
  const terms = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? GLOSSARY.filter(([term, def]) => term.toLowerCase().includes(s) || def.toLowerCase().includes(s)) : GLOSSARY;
  }, [q, GLOSSARY]);
  return (
    <Card
      title="Glossary"
      subtitle={`${GLOSSARY.length} terms, in plain English`}
      action={
        <View style={{ width: atLeast('sm') ? 240 : '100%', maxWidth: '100%' }}>
          <TextField value={q} onChangeText={setQ} placeholder="Search terms" icon="search" size="sm" />
        </View>
      }
    >
      {terms.length ? (
        <Grid cols={2} min={1} gap="md">
          {terms.map(([term, def]) => (
            <View key={term} style={{ gap: 3, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: t.palette.line }}>
              <Text style={[t.type.label, { color: t.palette.fg, fontWeight: '600' }]}>{term}</Text>
              <Text style={[t.type.meta, { color: t.palette.fg2 }]}>{def}</Text>
            </View>
          ))}
        </Grid>
      ) : (
        <EmptyState compact icon="search" title={`No terms match “${q.trim()}”`} body="Try a shorter word, such as “margin” or “funding”." />
      )}
    </Card>
  );
}
