import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import {
  clock, dayLabel, days, openDailyAnswers, openDailyQuiz, startDaily, useDailyHome, type DailyHome, type DailyQuizItem,
} from '../lib/dailyQuiz';
import { C, F, R } from '../lib/theme';
import { openPaused } from './PausedTests';
import { Icon } from './ui';

type Part = { line: ReactNode; facts: [string, string, string?][]; label: string; go: () => void; more: string };

/** What the band says: today's score once the quiz is done, else what it is and the way in. */
function words(q: DailyQuizItem, home: DailyHome, signedIn: boolean): Part {
  if (q.done_attempt && q.score != null && q.total) {
    const facts: Part['facts'] = [[String(q.score), 'right', `/${q.total}`]];
    if (q.seconds != null) facts.push([clock(q.seconds), 'time taken']);
    if (home.streak > 0) facts.push([days(home.streak), 'in a row']);
    return { line: 'Done for today. Tomorrow’s questions open at midnight.', facts, label: 'See the answers', go: () => openDailyAnswers(q), more: 'Today’s top 10' };
  }
  const facts: Part['facts'] = [[String(q.questions), 'questions'], [String(home.minutes), 'minutes'], ['Top 10', 'every day']];
  const more = 'All quizzes';
  if (q.open_attempt) {
    const id = q.open_attempt;
    return {
      line: q.open_ranked ? <><Text style={b.strong}>Your quiz is still running.</Text> {clock(q.open_left ?? 0)} left.</> : 'You have not handed in today’s quiz yet.',
      facts, label: 'Carry on', go: () => openPaused({ kind: 'attempt', id }), more,
    };
  }
  return {
    line: home.streak > 0
      ? <><Text style={b.strong}>{days(home.streak)} in a row.</Text> Take today’s quiz to keep it going.</>
      : 'New office rules questions every day, the ones exams ask most.',
    facts, more, label: signedIn ? 'Start today’s quiz' : 'Log in to start',
    go: signedIn ? () => startDaily(q, home) : () => router.push('/login'),
  };
}

/**
 * The Daily quiz on Home: one blue band under the two lists. Nothing while the
 * quiz is hidden from this person or today's questions are not ready. The
 * website has the same band (src/components/HomeDaily.tsx on main); change both.
 */
export function DailyQuizBand() {
  const { session } = useAuth();
  const { home } = useDailyHome();
  const q = home?.quizzes.find((x) => x.set_no === home.today);
  if (!home || !q) return null;
  const { line, facts, label, go, more } = words(q, home, Boolean(session));
  return (
    <View style={b.band}>
      <Pressable onPress={openDailyQuiz} accessibilityRole="button" accessibilityLabel="Daily quiz" style={b.top}>
        <View style={b.icon}><Icon name="flame" size={24} color="#c2410c" /></View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text accessibilityRole="header" style={b.title}>Daily quiz</Text>
            <View style={b.day}><Text style={b.dayText} maxFontSizeMultiplier={1.2}>{dayLabel(home.today_date, false)}</Text></View>
          </View>
          <Text style={b.line}>{line}</Text>
        </View>
      </Pressable>
      <View style={b.facts}>
        {facts.map(([v, k, of], i) => (
          <View key={k} style={[b.fact, i > 0 && b.split]}>
            <Text style={b.value} numberOfLines={1} maxFontSizeMultiplier={1.15}>{v}{of ? <Text style={b.of}>{of}</Text> : null}</Text>
            <Text style={b.name} numberOfLines={1} maxFontSizeMultiplier={1.15}>{k}</Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={go} accessibilityRole="button" style={({ pressed }) => [b.btn, b.main, pressed && { backgroundColor: C.brandLine }]}>
          <Text style={[b.btnText, { color: C.brand }]} maxFontSizeMultiplier={1.15}>{label}</Text>
        </Pressable>
        <Pressable onPress={openDailyQuiz} accessibilityRole="button" style={({ pressed }) => [b.btn, b.side, pressed && { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
          <Text style={[b.btnText, { color: '#fff' }]} maxFontSizeMultiplier={1.15}>{more}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const b = StyleSheet.create({
  band: { marginTop: 14, gap: 13, paddingHorizontal: 14, paddingTop: 15, paddingBottom: 14, borderRadius: R.card, backgroundColor: C.brand, boxShadow: '0 2px 4px rgba(15,35,90,0.12), 0 8px 22px rgba(29,78,216,0.22)' },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: F.semi, fontSize: 19, lineHeight: 24, color: '#fff' },
  day: { height: 22, paddingHorizontal: 9, borderRadius: R.pill, backgroundColor: 'rgba(255,255,255,0.17)', justifyContent: 'center' },
  dayText: { fontSize: 12, fontWeight: '600', color: '#fff' },
  line: { marginTop: 2, fontSize: 13.5, lineHeight: 19, color: C.brandLine },
  strong: { fontWeight: '600', color: '#fff' },
  facts: { flexDirection: 'row', paddingVertical: 9, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)' },
  fact: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  split: { borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.2)' },
  value: { fontFamily: F.semi, fontSize: 19, lineHeight: 24, color: '#fff' },
  of: { fontSize: 15, color: C.brandLine },
  name: { fontSize: 12, lineHeight: 16, color: C.brandLine },
  btn: { flex: 1, minHeight: 44, borderRadius: R.pill, borderWidth: 1, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  main: { backgroundColor: '#fff', borderColor: '#fff' },
  side: { borderColor: 'rgba(255,255,255,0.55)' },
  btnText: { fontSize: 14.5, fontWeight: '600', textAlign: 'center' },
});
