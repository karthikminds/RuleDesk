import { notFound, redirect } from 'next/navigation';
import PracticeRunner from '@/app/paper/[slug]/practice/PracticeRunner';
import { DAILY_PATH, dailyTitle, type DailyHome } from '@/lib/dailyQuiz';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Daily quiz' };

type Search = Record<string, string | string[] | undefined>;

export default async function DailyQuizStartPage({ searchParams }: { searchParams: Promise<Search> }) {
  const asked = Number((await searchParams).set);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`${DAILY_PATH}/start${asked ? `?set=${asked}` : ''}`)}`);

  const { data, error } = await supabase.rpc('daily_quiz_home');
  if (error) redirect(DAILY_PATH); // its page says that the quiz could not load
  const home = data as DailyHome | null;
  const q = home?.quizzes.find((x) => x.set_no === (asked || home.today));
  if (!home || !q) notFound();

  // The try for the top 10 is still running: go back to it, on its own clock.
  if (q.open_attempt && q.open_ranked) redirect(`/resume/attempt/${q.open_attempt}`);

  const today = q.set_no === home.today;
  return (
    <PracticeRunner
      paperTitle={dailyTitle(q.quiz_date)}
      daily={{ set: q.set_no, date: q.quiz_date, today, ranked: today && home.can_rank }}
      plannedCount={q.questions}
      minutes={home.minutes}
      questions={[]}
      backHref={DAILY_PATH}
      backLabel="Daily quiz"
    />
  );
}
