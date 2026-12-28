import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { isDailyTitle } from '../lib/dailyQuiz';
import { minutes, pct, scoreColor, shortDate, type MyTest, type PausedRowT } from '../lib/myTests';
import { supabase } from '../lib/supabase';
import { C, F, R, SOFT } from '../lib/theme';
import { openPaused } from './PausedTests';
import { Icon } from './ui';

/** Small rows for the signed-in screens (Home, My tests, Your answers, Mistakes), as on the website. */

/** A card with a heading and rows under it. Each row draws the line above itself. */
export function Group({ title, right, children }: { title: string; right?: { label: string; onPress: () => void }; children: ReactNode }) {
  return (
    <View style={r.group}>
      <View style={r.head}>
        <Text style={r.headText} accessibilityRole="header">{title}</Text>
        {right && (
          <Pressable onPress={right.onPress} hitSlop={8} accessibilityRole="button" style={{ justifyContent: 'center', minHeight: 40 }}>
            <Text style={r.link}>{right.label}</Text>
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

export const Short = ({ text, on, narrow }: { text: string; on?: boolean; narrow?: boolean }) => (
  <View style={[r.short, narrow && { width: 58 }, on && { backgroundColor: C.brandLine }]}><Text style={r.shortText} numberOfLines={1} maxFontSizeMultiplier={1.1}>{text}</Text></View>
);

/** "Resume >" at the end of a row. */
export function Go({ text, down }: { text: string; down?: boolean }) {
  return (
    <View style={r.go}>
      {text ? <Text style={r.goText}>{text}</Text> : null}
      <Icon name={down ? 'chevron-down' : 'chevron-forward'} size={15} color={C.brand} />
    </View>
  );
}

/** One row: a small box, a title with a line under it, and something at the end. */
export function StudyRow({ box, title, sub, end, onPress, first, label, open, light }: {
  /** The small box in front; none when left out. */
  box?: string; title: string; sub?: ReactNode; end?: ReactNode; onPress: () => void;
  first?: boolean; label?: string; open?: boolean;
  /** Question text: normal weight. */
  light?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={open === undefined ? undefined : { expanded: open }}
      android_ripple={{ color: C.brandLine }}
      style={({ pressed }) => [r.row, !first && r.line, (pressed || open) && { backgroundColor: C.brandSoft }]}
    >
      {box ? <Short text={box} on={open} /> : null}
      <View style={r.mid}>
        <Text style={[r.title, light && { fontWeight: '500' }]} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={r.sub} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {end}
    </Pressable>
  );
}

/** A finished test. Opens your answers. */
export function TestRow({ t, first }: { t: MyTest; first?: boolean }) {
  const p = pct(t.score, t.total);
  return (
    <StudyRow box={t.box} title={t.title} first={first} sub={`${t.practice ? 'Practice' : 'Exam'}, ${shortDate(t.at)}`}
      label={`${t.title}, ${t.from}, ${shortDate(t.at)}, ${t.score} of ${t.total} right`}
      end={(
        <>
          <Text style={r.score}>{t.score}/{t.total}</Text>
          <Text style={[r.pct, { color: scoreColor(p) }]}>{p}%</Text>
        </>
      )}
      onPress={() => openTest(t)} />
  );
}

/** Opens the student's answers in a finished test. */
export function openTest(t: MyTest) {
  const line = `${t.practice ? 'Practice' : 'Exam'} on ${shortDate(t.at)}${t.seconds != null ? `, ${minutes(t.seconds)}` : ''}`;
  router.push({
    pathname: '/review',
    params: { kind: t.kind, id: t.id, title: t.title, line: `${t.from}. ${line}`, ...(t.slug ? { slug: t.slug } : {}) },
  });
}

/** The last row of a short list: "See all 24 to revise". */
export function SeeAll({ text, onPress, down }: { text: string; onPress: () => void; down?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" android_ripple={{ color: C.brandLine }}
      style={[r.line, { minHeight: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface }]}>
      <Go text={text} down={down} />
    </Pressable>
  );
}

/** A paused test, with Resume and a cross to discard it. */
export function PausedRow({ t, onGone }: { t: PausedRowT; onGone: () => void }) {
  const left = t.mode !== 'exam' || t.seconds_left == null ? ', practice' : isDailyTitle(t.title) ? ', timed' : `, ${minutes(t.seconds_left)} left`;
  function discard() {
    Alert.alert('Discard this paused test?', `${t.short}: your ${t.answered} ${t.answered === 1 ? 'answer' : 'answers'} in it will not be kept.`, [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Discard', style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('discard_paused_test', { p_kind: t.kind, p_id: t.id });
          if (error) Alert.alert('Could not discard', 'Please check your internet and try again.');
          else onGone();
        },
      },
    ]);
  }
  return (
    <View style={[{ flexDirection: 'row' }, r.line]}>
      <View style={{ flex: 1 }}>
        <StudyRow first box={t.box} title={t.short} sub={`${t.answered} of ${t.total}${left}`}
          label={`Resume ${t.short}, ${t.answered} of ${t.total} answered${left}`} end={<Go text="Resume" />} onPress={() => openPaused(t)} />
      </View>
      <Pressable onPress={discard} accessibilityRole="button" accessibilityLabel={`Discard ${t.short}`} android_ripple={{ color: C.brandLine }} style={r.cross}>
        <Icon name="close" size={18} color={C.muted} />
      </Pressable>
    </View>
  );
}

/** What opens under a row. */
export const Under = ({ children }: { children: ReactNode }) => <View style={r.under}>{children}</View>;

/** Joins the rows of a long list into one card: give each row's place in the list. */
export const joined = (first: boolean, last: boolean) => [r.side, first && r.top, last && r.bottom];

export const r = StyleSheet.create({
  group: { ...SOFT, backgroundColor: C.surface, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40, paddingHorizontal: 14 },
  headText: { fontFamily: F.semi, fontSize: 15.5, color: C.ink },
  link: { fontSize: 13.5, fontWeight: '600', color: C.brand },
  none: { borderTopWidth: 1, borderTopColor: C.line, padding: 14, fontSize: 13.5, lineHeight: 20, color: C.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: C.surface },
  line: { borderTopWidth: 1, borderTopColor: C.line },
  short: { width: 72, height: 26, borderRadius: R.pill, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' },
  shortText: { fontSize: 12, fontWeight: '600', color: C.brand },
  mid: { flex: 1, minWidth: 0 },
  title: { fontSize: 13.5, lineHeight: 18, fontWeight: '600', color: C.ink },
  sub: { fontSize: 12, lineHeight: 17, color: C.muted },
  go: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  goText: { fontSize: 13.5, fontWeight: '600', color: C.brand },
  score: { fontSize: 13, color: C.ink2, fontVariant: ['tabular-nums'] },
  pct: { width: 40, textAlign: 'right', fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  end: { fontSize: 13, color: C.muted, fontVariant: ['tabular-nums'] },
  cross: { width: 44, alignItems: 'center', justifyContent: 'center' },
  under: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 16, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.surface },
  meta: { fontSize: 12.5, lineHeight: 18, color: C.muted, marginBottom: 4 },
  question: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: C.ink },
  side: { backgroundColor: C.surface, borderLeftWidth: 1, borderRightWidth: 1, borderColor: C.line, overflow: 'hidden' },
  top: { borderTopWidth: 1, borderTopLeftRadius: R.card, borderTopRightRadius: R.card },
  bottom: { borderBottomWidth: 1, borderBottomLeftRadius: R.card, borderBottomRightRadius: R.card },
});
