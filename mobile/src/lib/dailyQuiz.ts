import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useAuth } from './auth';
import { readCache, writeCache } from './cache';
import type { Shared } from './paperShare';
import { SITE, supabase } from './supabase';

/**
 * The Daily quiz: 30 office rules questions a day, never repeated. Only admins
 * see it until app_settings.daily_quiz_live is 'true'. The website has the
 * same words (src/lib/dailyQuiz.ts on main); change both.
 */
export const DAILY_QUESTIONS = 30;

/** One day's quiz as the student sees it: their first score, and a paused try if there is one. */
export type DailyQuizItem = {
  set_no: number; quiz_date: string; questions: number;
  score: number | null; total: number | null; seconds: number | null;
  done_attempt: string | null; open_attempt: string | null;
  /** The open try is the one that can go on the top 10: its clock never stops. Seconds left of it. */
  open_ranked: boolean; open_left: number | null;
};

/** What daily_quiz_home() returns; null while the quiz is hidden from the reader. */
export type DailyHome = {
  live: boolean; is_admin: boolean; today: number; today_date: string; ready: boolean;
  /** Minutes for one quiz, and whether an Exam try started now can still go on today's top 10. */
  minutes: number; can_rank: boolean;
  streak: number; best_streak: number; done_today: boolean;
  board_name: string | null; hide_name: boolean; days_left: number | null;
  quizzes: DailyQuizItem[];
};

export type BoardRow = { place: number; name: string; score: number; total: number; seconds: number; me: boolean };
export type DailyBoardData = {
  set_no: number; quiz_date: string; students: number; rows: BoardRow[];
  me: { place: number; score: number; total: number; seconds: number; in_top: boolean } | null;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 2026-12-28 as "28 Dec 2026", or "28 Dec" without the year. */
export function dayLabel(date: string, year = true): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${year ? ` ${y}` : ''}`;
}

/** What the database calls the test, so a paused or finished one can be recognised. */
const TITLE = 'Daily quiz, ';
export const dailyTitle = (date: string) => TITLE + dayLabel(date);
export const isDailyTitle = (title: string | null | undefined) => Boolean(title?.startsWith(TITLE));

/** 12m 05s, or 1h 02m for a long one. */
export function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m ${String(seconds % 60).padStart(2, '0')}s`;
}

export const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** The message for WhatsApp, with the link to the quiz. */
export const scoreShare = (score: number, total: number, date: string): Shared => ({
  text: `I got ${score} out of ${total} in the RuleDesk Daily quiz of ${dayLabel(date)}. ${DAILY_QUESTIONS} new office rules questions every day:`,
  url: `${SITE}/daily-quiz`,
});

/** The message that invites others to take a quiz, with the page of that day's quiz; today's is the Daily quiz page itself. */
export const inviteShare = (questions: number, minutes: number, date: string, today: boolean): Shared => ({
  text: `${today ? 'Take today’s Daily quiz on RuleDesk' : `Take the RuleDesk Daily quiz of ${dayLabel(date)}`}. ${questions} office rules questions in ${minutes} minutes, with the rule behind every answer:`,
  url: `${SITE}/daily-quiz${today ? '' : `/${date}`}`,
});

export const openDailyQuiz = () => router.push('/daily-quiz');

/** Opens the start card of one day's quiz. */
export const startDaily = (q: DailyQuizItem, home: DailyHome) => router.push({
  pathname: '/test',
  params: { kind: 'daily', set: String(q.set_no), date: q.quiz_date, mins: String(home.minutes), day: q.set_no !== home.today ? 'old' : home.can_rank ? 'ranked' : 'again' },
});

/** Opens the student's answers in a finished quiz. */
export const openDailyAnswers = (q: DailyQuizItem) => router.push({
  pathname: '/review',
  params: { kind: 'attempt', id: q.done_attempt ?? '', title: dailyTitle(q.quiz_date), line: `Daily quiz. ${q.score} of ${q.total} right` },
});

const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/**
 * The student's Daily quiz page, read again each time the screen is shown.
 * `home` is undefined while it loads and null while the quiz is hidden from this person.
 */
export function useDailyHome() {
  const { session, ready } = useAuth();
  const who = session?.user.id ?? 'out';
  const key = `u:${who}:daily-quiz`;
  const [st, setSt] = useState<{ who: string; home: DailyHome | null } | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    if (!ready) return;
    const old = await readCache<DailyHome>(key);
    // Yesterday's copy would call yesterday's quiz "today".
    if (old?.today_date === istToday()) setSt((x) => (x?.who === who ? x : { who, home: old }));
    const { data, error } = await supabase.rpc('daily_quiz_home');
    setFailed(Boolean(error));
    if (error) return;
    setSt({ who, home: (data ?? null) as DailyHome | null });
    writeCache(key, data ?? null);
  }, [ready, who, key]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  return { home: st?.who === who ? st.home : undefined, failed, load };
}
