import { academy, useAcademyProgress } from '@wallet-monitor/core/saas/academy';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '../../components';
import { Badge } from '../../ds/Badge';
import { Button } from '../../ds/Button';
import { Callout, EmptyState } from '../../ds/Feedback';
import { type LinkPressState, PressableLink } from '../../ds/PressableLink';
import { Card, PageHeader, Split } from '../../ds/Surface';
import { radius, space } from '../../theme';
import { useBreakpoint } from '../../responsive';
import { useTheme } from '../../ThemeProvider';
import { Page, useNav } from '../Page';
import type { Block, Quiz } from './content';
import { useCourse } from './course';

type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

export default function LessonRoute() {
  const params = useLocalSearchParams<{ slug?: string }>();
  const slug = typeof params.slug === 'string' ? params.slug : '';
  // Keyed by slug so the quiz resets when "Next lesson" swaps the content in place.
  return <Lesson key={slug} slug={slug} />;
}

/**
 * One lesson: a readable column of text and worked examples, the takeaways, one question with
 * an explanation either way, and a link to practise it. Completing it moves straight on to the
 * next lesson, so the course keeps momentum (Zeigarnik effect: an open loop pulls you back).
 */
function Lesson({ slug }: { slug: string }) {
  const t = useTheme();
  const nav = useNav();
  const { atLeast } = useBreakpoint();
  const progress = useAcademyProgress();
  const { LESSONS, MODULES, findLesson } = useCourse();
  const lesson = findLesson(slug);

  useEffect(() => {
    if (lesson) academy.visit(lesson.slug);
  }, [lesson]);

  if (!lesson) {
    return (
      <Page>
        <EmptyState icon="school" title="Lesson not found" body="It may have been renamed. Every lesson is listed on the Academy page." action={{ label: 'Back to the Academy', href: nav.href('/learn') }} />
      </Page>
    );
  }

  const prev = LESSONS[lesson.index - 1];
  const next = LESSONS[lesson.index + 1];
  const finished = progress.completed.includes(lesson.slug);
  const moduleNo = MODULES.indexOf(lesson.module) + 1;

  const complete = () => {
    academy.complete(lesson.slug);
    nav.go(next ? `/learn/${next.slug}` : '/learn');
  };

  return (
    <Page>
      <PageHeader
        eyebrow={`Academy · Module ${moduleNo} of ${MODULES.length}`}
        title={lesson.title}
        description={lesson.summary}
        actions={<Button label="All lessons" variant="ghost" icon="chevronLeft" href={nav.href('/learn')} />}
      />

      <Split ratio={[2, 1]}>
        <View style={{ gap: space.xl }}>
          <Card>
            <View style={{ gap: space.lg, maxWidth: 720 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
                <Badge label={`${lesson.minutes} min read`} icon="clock" />
                <Badge label={`Lesson ${lesson.index + 1} of ${LESSONS.length}`} />
                {finished ? <Badge label="Finished" tone="up" icon="check" /> : null}
              </View>
              {lesson.body.map((b, i) => (
                <BlockView key={i} block={b} />
              ))}
            </View>
          </Card>

          <QuizCard slug={lesson.slug} quiz={lesson.quiz} />

          <Card>
            <View style={{ gap: space.lg }}>
              <View style={{ gap: 2 }}>
                <Text style={t.type.title}>{finished ? 'You have finished this lesson' : 'Done reading?'}</Text>
                <Text style={t.type.meta}>{next ? `Next: ${next.title}` : 'This is the last lesson in the course.'}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
                <Button label={finished ? (next ? 'Next lesson' : 'Back to the Academy') : next ? 'Complete and continue' : 'Complete the course'} iconRight={next ? 'arrowRight' : undefined} onPress={complete} />
                {lesson.practice ? <Button label={lesson.practice.label} variant="secondary" icon="trade" href={nav.href(lesson.practice.path)} /> : null}
              </View>
            </View>
          </Card>

          <View style={{ flexDirection: 'row', gap: space.md }}>
            {prev ? <PagerLink dir="prev" title={prev.title} path={`/learn/${prev.slug}`} /> : <View style={{ flex: 1 }} />}
            {next ? <PagerLink dir="next" title={next.title} path={`/learn/${next.slug}`} /> : <View style={{ flex: 1 }} />}
          </View>
        </View>

        <View style={{ gap: space.xl }}>
          <Card title="Key takeaways">
            <View style={{ gap: space.md }}>
              {lesson.takeaways.map((k) => (
                <View key={k} style={{ flexDirection: 'row', gap: space.sm }}>
                  <View style={{ paddingTop: 2 }}>
                    <Icon name="checkCircle" size={16} color={t.palette.upText} />
                  </View>
                  <Text style={[t.type.body, { flex: 1, fontSize: 14, lineHeight: 21 }]}>{k}</Text>
                </View>
              ))}
            </View>
          </Card>
          <Card title={`Module ${moduleNo}: ${lesson.module.title}`} subtitle={`${lesson.module.lessons.filter((l) => progress.completed.includes(l.slug)).length} of ${lesson.module.lessons.length} finished`} padded={false}>
            {lesson.module.lessons.map((l) => {
              const here = l.slug === lesson.slug;
              const done = progress.completed.includes(l.slug);
              return (
                <PressableLink
                  key={l.slug}
                  href={nav.href(`/learn/${l.slug}`)}
                  aria-current={here ? 'page' : undefined}
                  style={({ hovered, focused }: LinkPressState) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space.md,
                    paddingHorizontal: atLeast('sm') ? space.xl : space.lg,
                    paddingVertical: space.md,
                    borderTopWidth: 1,
                    borderTopColor: t.palette.line,
                    borderLeftWidth: 3,
                    borderLeftColor: here ? t.palette.brand : 'transparent',
                    backgroundColor: here ? t.palette.accentTint : hovered ? t.palette.board : 'transparent',
                    ...(focused ? { outlineColor: t.palette.brand, outlineWidth: 2, outlineStyle: 'solid' as const, outlineOffset: -2 } : null),
                  })}
                >
                  <Icon name={done ? 'checkCircle' : 'doc'} size={16} color={done ? t.palette.upText : here ? t.palette.accentText : t.palette.muted} />
                  <Text style={[t.type.label, { flex: 1, color: here ? t.palette.fg : t.palette.fg2 }]} numberOfLines={2}>
                    {l.title}
                  </Text>
                  <Text style={[t.type.small, t.common.mono]}>{l.minutes}m</Text>
                </PressableLink>
              );
            })}
          </Card>
          <Callout tone="idle" icon="lightbulb" title="Paper money, real prices" body="Everything here can be tried on your paper account: live Hyperliquid order books, the same margin and funding rules, no real money." />
        </View>
      </Split>
    </Page>
  );
}

function BlockView({ block }: { block: Block }) {
  const t = useTheme();
  const { atLeast } = useBreakpoint();
  const stackRow = !atLeast('sm');
  const prose = [t.type.body, { fontSize: 16, lineHeight: 26, color: t.palette.fg2 }];
  switch (block.kind) {
    case 'p':
      return <Text style={prose}>{block.text}</Text>;
    case 'h':
      return (
        <Text style={[t.type.h3, { marginTop: space.sm }]} accessibilityRole="header">
          {block.text}
        </Text>
      );
    case 'list':
      return (
        <View style={{ gap: space.sm }} accessibilityRole="list">
          {block.items.map((item) => (
            <View key={item} style={{ flexDirection: 'row', gap: space.md }} accessibilityRole="listitem">
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.palette.brand, marginTop: 10 }} />
              <Text style={[prose, { flex: 1 }]}>{item}</Text>
            </View>
          ))}
        </View>
      );
    case 'example':
      return (
        <View style={{ borderRadius: radius.md, backgroundColor: t.palette.board, padding: stackRow ? space.md : space.lg, gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Icon name="note" size={15} color={t.palette.accentText} />
            <Text style={[t.type.section, { flex: 1, minWidth: 0 }]}>Worked example · {block.title}</Text>
          </View>
          <View>
            {block.rows.map(([k, v], i) => (
              <View
                key={k}
                style={{
                  flexDirection: stackRow ? 'column' : 'row',
                  justifyContent: 'space-between',
                  gap: stackRow ? 2 : space.lg,
                  paddingVertical: space.sm,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: t.palette.line,
                }}
              >
                <Text style={[t.type.meta, { flexShrink: 0 }]}>{k}</Text>
                <Text style={[t.type.label, t.common.mono, { color: t.palette.fg, textAlign: stackRow ? 'left' : 'right', flexShrink: 1 }]}>{v}</Text>
              </View>
            ))}
          </View>
          {block.note ? <Text style={[t.type.meta, { color: t.palette.fg2 }]}>{block.note}</Text> : null}
        </View>
      );
    case 'note':
      return <Callout tone={block.tone} icon={block.tone === 'warn' ? 'warning' : 'lightbulb'} title={block.title} body={block.text} />;
  }
}

/** One question. The first answer counts towards the score; the explanation shows either way. */
function QuizCard({ slug, quiz }: { slug: string; quiz: Quiz }) {
  const t = useTheme();
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
  const right = picked === quiz.answer;

  const choose = (i: number) => {
    if (answered) return;
    setPicked(i);
    academy.answer(slug, i === quiz.answer);
  };

  return (
    <Card title="Check your understanding" subtitle="One question. Your first answer counts towards your score.">
      <View style={{ gap: space.md }}>
        <Text style={[t.type.title, { fontSize: 17, lineHeight: 24 }]} nativeID={`quiz-${slug}`}>
          {quiz.question}
        </Text>
        <View style={{ gap: space.sm }} accessibilityRole="radiogroup" aria-labelledby={`quiz-${slug}`}>
          {quiz.options.map((o, i) => {
            const isAnswer = i === quiz.answer;
            const chosen = i === picked;
            const tone = answered && isAnswer ? 'up' : answered && chosen ? 'down' : null;
            return (
              <Pressable
                key={o}
                onPress={() => choose(i)}
                disabled={answered}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen, disabled: answered }}
                aria-checked={chosen}
                accessibilityHint={answered ? (isAnswer ? 'Correct answer' : chosen ? 'Your answer, incorrect' : undefined) : undefined}
                style={({ hovered, focused }: PressState) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.md,
                  padding: space.md,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: tone === 'up' ? t.palette.up : tone === 'down' ? t.palette.down : hovered && !answered ? t.palette.faint : t.palette.border,
                  backgroundColor: tone === 'up' ? t.palette.upTint : tone === 'down' ? t.palette.downTint : 'transparent',
                  opacity: answered && !tone ? 0.6 : 1,
                  ...(focused ? { outlineColor: t.palette.brand, outlineWidth: 2, outlineStyle: 'solid' as const, outlineOffset: 2 } : null),
                })}
              >
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: tone === 'up' ? t.palette.up : tone === 'down' ? t.palette.down : t.palette.board,
                  }}
                >
                  {tone ? (
                    <Icon name={tone === 'up' ? 'check' : 'close'} size={14} color="#ffffff" />
                  ) : (
                    <Text style={[t.type.small, t.common.mono, { color: t.palette.fg2 }]}>{String.fromCharCode(65 + i)}</Text>
                  )}
                </View>
                <Text style={[t.type.body, { flex: 1 }]}>{o}</Text>
              </Pressable>
            );
          })}
        </View>
        {answered ? (
          <View accessibilityLiveRegion="polite" aria-live="polite">
            <Callout tone={right ? 'ok' : 'warn'} title={right ? 'Correct' : 'Not quite'} body={quiz.why} />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

function PagerLink({ dir, title, path }: { dir: 'prev' | 'next'; title: string; path: string }) {
  const t = useTheme();
  const nav = useNav();
  const next = dir === 'next';
  return (
    <PressableLink
      href={nav.href(path)}
      style={({ hovered, focused }: LinkPressState) => [
        t.common.panel,
        {
          flex: 1,
          minWidth: 0,
          padding: space.lg,
          gap: 4,
          alignItems: next ? 'flex-end' : 'flex-start',
          borderColor: hovered ? t.palette.faint : t.palette.border,
          ...(focused ? { outlineColor: t.palette.brand, outlineWidth: 2, outlineStyle: 'solid' as const, outlineOffset: 2 } : null),
        },
      ]}
    >
      <Text style={t.type.small}>{next ? 'Next lesson →' : '← Previous lesson'}</Text>
      <Text style={[t.type.label, { color: t.palette.fg, textAlign: next ? 'right' : 'left' }]} numberOfLines={2}>
        {title}
      </Text>
    </PressableLink>
  );
}
