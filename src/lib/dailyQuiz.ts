import type { Metadata } from 'next';

/**
 * The Daily quiz: 30 office rules questions a day, never repeated
 * (db/20261228_daily_quiz.sql). Only admins see it until
 * app_settings.daily_quiz_live is 'true'. The app has the same words
 * (mobile/src/lib/dailyQuiz.ts on the native-app branch); change both.
 */
export const DAILY_PATH = '/daily-quiz';
export const DAILY_QUESTIONS = 30;

/** One day's quiz as the student sees it: their first score, and a paused try if there is one. */
export type DailyQuizRow = {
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
  quizzes: DailyQuizRow[];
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

/** The message for WhatsApp; the link is added after it. */
export const scoreText = (score: number, total: number, date: string) =>
  `I got ${score} out of ${total} in the RuleDesk Daily quiz of ${dayLabel(date)}. ${DAILY_QUESTIONS} new office rules questions every day:`;

/** The public page of one day's quiz; today's is the Daily quiz page itself. */
export const dayPath = (date: string, today: boolean) => (today ? DAILY_PATH : `${DAILY_PATH}/${date}`);

/** The message that invites others to take a quiz; the link is added after it. */
export const inviteText = (questions: number, minutes: number, date: string, today: boolean) =>
  `${today ? 'Take today’s Daily quiz on RuleDesk' : `Take the RuleDesk Daily quiz of ${dayLabel(date)}`}. ${questions} office rules questions in ${minutes} minutes, with the rule behind every answer:`;

/** Title and words under a shared link, as WhatsApp and Telegram show them. */
export function dailyMeta(title: string, description: string, path: string): Metadata {
  return {
    title, description, alternates: { canonical: path },
    openGraph: {
      type: 'website', siteName: 'RuleDesk.in', locale: 'en_IN', url: path, title: `${title} on RuleDesk`, description,
      images: [{ url: '/icons/icon-512.png', width: 512, height: 512, alt: 'RuleDesk' }],
    },
    twitter: { card: 'summary', title: `${title} on RuleDesk`, description, images: ['/icons/icon-512.png'] },
  };
}
