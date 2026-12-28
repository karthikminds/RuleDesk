import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import DailyDay from '@/components/DailyDay';
import { DAILY_PATH, dailyMeta, dailyTitle, dayLabel, type DailyHome } from '@/lib/dailyQuiz';
import { createClient } from '@/lib/supabase/server';

type Params = Promise<{ date: string }>;
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { date } = await params;
  if (!DATE.test(date)) return { title: 'Daily quiz' };
  return dailyMeta(dailyTitle(date), '30 office rules questions in one timed quiz, with the rule behind every answer. A new quiz opens every day.', `${DAILY_PATH}/${date}`);
}

/** The page a shared old quiz opens on: what it is and how to start, also without logging in. */
export default async function DailyDayPage({ params }: { params: Params }) {
  const { date } = await params;
  if (!DATE.test(date)) notFound();
  const supabase = await createClient();
  const [{ data, error }, { data: { user } }] = await Promise.all([supabase.rpc('daily_quiz_home'), supabase.auth.getUser()]);
  if (error) redirect(DAILY_PATH); // its page says that the quiz could not load
  const home = data as DailyHome | null;
  const q = home?.quizzes.find((x) => x.quiz_date === date);
  if (!home || !q) notFound();
  if (q.set_no === home.today) redirect(DAILY_PATH);

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-3xl px-3.5 pt-4 pb-4 sm:px-6">
          <h1 className="text-[1.375rem] leading-tight sm:text-[1.625rem]">Daily quiz, {dayLabel(date)}</h1>
          <p className="mt-0.5 text-sm text-muted">Office rules questions, the ones exams ask most. No maths, reasoning or GK.</p>
        </div>
      </div>
      <div className="mx-auto max-w-3xl px-3.5 py-4 sm:px-6">
        <section className="card p-5 sm:p-6">
          <DailyDay q={q} minutes={home.minutes} signedIn={Boolean(user)} today={false} />
        </section>
        <p className="mt-4 text-sm text-muted">
          This is an old quiz, so it does not count for the day streak or the top 10.{' '}
          <Link href={DAILY_PATH} className="font-semibold text-brand">Today&apos;s quiz and all quizzes</Link>
        </p>
      </div>
    </>
  );
}
