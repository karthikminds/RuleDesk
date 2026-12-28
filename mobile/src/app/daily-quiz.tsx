import { router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { DailyBoard } from '../components/DailyBoard';
import { DailyInvite } from '../components/DailyInvite';
import { openPaused } from '../components/PausedTests';
import { Go, Group, SeeAll, StudyRow } from '../components/StudyRows';
import { Button, Card, Empty, Loading, Notice, s } from '../components/ui';
import { WhatsAppScore } from '../components/WhatsAppScore';
import { useAuth } from '../lib/auth';
import {
  DAILY_QUESTIONS, clock, dayLabel, days, openDailyAnswers, startDaily, useDailyHome, type DailyQuizItem,
} from '../lib/dailyQuiz';
import { C, F } from '../lib/theme';

const STEP = 7;

/** Today's 30 questions, the student's day streak, the top 10, and every quiz of the days before. */
export default function DailyQuiz() {
  const { session } = useAuth();
  const { home, failed, load } = useDailyHome();
  const [refreshing, setRefreshing] = useState(false);
  const [shown, setShown] = useState(STEP);

  if (home === undefined) {
    return failed
      ? <Empty icon="cloud-offline-outline" title="Could not load the quiz" body="Check your internet and try again." action={<Button title="Try again" onPress={() => void load()} />} />
      : <Loading />;
  }
  if (!home) return <Empty icon="help-circle-outline" title="The Daily quiz is not open yet" action={<Button title="Go back" kind="outline" onPress={() => router.back()} />} />;

  const today = home.quizzes.find((q) => q.set_no === home.today);
  const old = home.quizzes.filter((q) => q.set_no < home.today);
  const paused = (q: DailyQuizItem) => openPaused({ kind: 'attempt', id: q.open_attempt ?? '' });
  const open = (q: DailyQuizItem) => (q.done_attempt ? openDailyAnswers(q) : q.open_attempt ? paused(q) : startDaily(q, home));

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { paddingTop: 14, gap: 12 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} colors={[C.brand]} />}>
      {!home.live && (
        <Notice tone="brand" text={`Preview: only admins can see this screen.${home.days_left != null ? ` Questions are ready for today and ${days(home.days_left)} after it.` : ''}`} />
      )}
      {failed ? <Notice text="Could not refresh. Showing the last copy." tone="warn" /> : null}
      <View>
        <Text style={s.muted}>{DAILY_QUESTIONS} new office rules questions every day, the ones exams ask most. No maths, reasoning or GK.</Text>
        {session && (home.streak > 0 || home.best_streak > 0) ? (
          <Text style={[s.muted, { marginTop: 8 }]}>
            <Text style={{ fontWeight: '700', color: C.ink }}>{days(home.streak)} in a row.</Text>
            {home.streak > 0 && !home.done_today ? ' Take today’s quiz to keep it going.' : ''} Your best is {days(home.best_streak)}.
          </Text>
        ) : null}
      </View>

      <Card>
        <Text style={s.h2} accessibilityRole="header">Today, {dayLabel(home.today_date)}</Text>
        {!today ? <Text style={[s.muted, { marginTop: 6 }]}>Today&apos;s quiz is not ready yet. Please look again in some time.</Text>
          : today.done_attempt && today.score != null && today.total ? (
            <>
              <Text style={{ marginTop: 8, fontFamily: F.semi, fontSize: 24, color: C.ink }}>{today.score} of {today.total} right</Text>
              <Text style={s.muted}>{today.seconds != null ? `In ${clock(today.seconds)}. ` : ''}Tomorrow&apos;s questions open at midnight.</Text>
              <View style={{ marginTop: 14, gap: 10 }}>
                <Button title="See the answers" onPress={() => openDailyAnswers(today)} />
                <WhatsAppScore score={today.score} total={today.total} date={today.quiz_date} />
                <Button title="Take it again" kind="outline" onPress={() => startDaily(today, home)} />
              </View>
            </>
          ) : (
            <>
              <Text style={[s.body, { marginTop: 6, color: C.ink2 }]}>
                {today.questions} questions, {home.minutes} minutes. The first 10 are easy, the other 20 are easy and medium together.
              </Text>
              {today.open_ranked && (
                <Text style={[s.body, { marginTop: 6, fontWeight: '700', color: C.warn }]}>Your quiz is still running. {clock(today.open_left ?? 0)} left.</Text>
              )}
              {!session ? <Button title="Log in to start" style={{ marginTop: 14 }} onPress={() => router.push('/login')} />
                : today.open_attempt ? <Button title="Carry on" icon="play" style={{ marginTop: 14 }} onPress={() => paused(today)} />
                : <Button title="Start today's quiz" style={{ marginTop: 14 }} onPress={() => startDaily(today, home)} />}
            </>
          )}
        {today && <DailyInvite date={today.quiz_date} today questions={today.questions} minutes={home.minutes} />}
      </Card>

      {session && today ? <DailyBoard set={home.today} name={home.board_name} hidden={home.hide_name} at={home} /> : (
        <Card>
          <Text style={{ fontFamily: F.semi, fontSize: 15.5, color: C.ink }}>Today&apos;s top 10</Text>
          <Text style={[s.muted, { marginTop: 4 }]}>Log in to see the top 10 and to have your score on it.</Text>
        </Card>
      )}

      {old.length > 0 && (
        <Group title="Old quizzes">
          {old.slice(0, shown).map((q) => (
            <StudyRow key={q.set_no} box={dayLabel(q.quiz_date, false)} title={`Daily quiz, ${dayLabel(q.quiz_date)}`}
              sub={q.done_attempt ? `You got ${q.score} of ${q.total}` : q.open_attempt ? 'Not handed in yet' : `${q.questions} questions`}
              end={<Go text={q.done_attempt ? 'Answers' : q.open_attempt ? 'Carry on' : 'Start'} />}
              onPress={() => (session ? open(q) : router.push('/login'))} />
          ))}
          {old.length > shown && <SeeAll down text={`Show ${Math.min(STEP, old.length - shown)} more`} onPress={() => setShown(shown + STEP)} />}
        </Group>
      )}
    </ScrollView>
  );
}
