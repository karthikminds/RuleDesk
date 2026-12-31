import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { DAILY_PATH, dailyTitle, isDailyTitle, type DailyHome } from '@/lib/dailyQuiz';
import { MOST_ASKED_PATH, isMostAskedTitle } from '@/lib/mostAsked';
import { createClient } from '@/lib/supabase/server';
import PracticeRunner, { type DailySpec, type ResumeData } from '@/app/paper/[slug]/practice/PracticeRunner';

export const metadata = { title: 'Resume test' };

type Resumed = ResumeData & {
  paper_id: string | null; paper_slug: string | null; topic_set: string | null;
  custom: boolean; revision_mode: string | null;
};

const ERRORS: Record<string, string> = {
  TEST_NOT_OPEN: 'This test has already been submitted, so there is nothing to resume.',
  NOT_PAUSED: 'This test was not paused, so there is nothing saved to resume.',
  PASS_REQUIRED: 'This test is part of RuleDesk Pass.',
  PAPER_NOT_OPEN: 'This paper is not open to your account right now.',
};

export default async function ResumePage({
  params,
}: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if ((kind !== 'attempt' && kind !== 'revision') || !/^[0-9a-f-]{36}$/.test(id)) notFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/resume/${kind}/${id}`);

  const { data, error } = await supabase.rpc('resume_test', { p_kind: kind, p_id: id });
  const t = data as Resumed | null;

  if (error || !t || t.questions.length === 0) {
    const code = error ? Object.keys(ERRORS).find((k) => error.message.includes(k)) : undefined;
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <h1 className="text-2xl sm:text-3xl">This test can&apos;t be resumed</h1>
        <p className="text-muted mt-2">{code ? ERRORS[code] : 'It could not load just now. Please refresh the page.'}</p>
        <Link href="/dashboard" className="inline-block mt-4 text-brand font-semibold">← My dashboard</Link>
      </div>
    );
  }

  // A Daily quiz ends on its own result, with the day streak and the top 10.
  let daily: DailySpec | undefined;
  if (t.custom && isDailyTitle(t.title)) {
    const home = (await supabase.rpc('daily_quiz_home')).data as DailyHome | null;
    const q = home?.quizzes.find((x) => dailyTitle(x.quiz_date) === t.title);
    if (home && q) daily = { set: q.set_no, date: q.quiz_date, today: q.set_no === home.today, ranked: q.open_attempt === t.id && q.open_ranked };
    // That clock kept running on the server while the page was closed.
    if (daily?.ranked) t.seconds_left = q?.open_left ?? 0;
  }

  const back = t.paper_slug ? { href: `/paper/${t.paper_slug}`, label: 'Back to paper' }
    : t.topic_set ? { href: '/concepts#topic-tests', label: 'All topics' }
    : daily ? { href: DAILY_PATH, label: 'Daily quiz' }
    : t.custom && isMostAskedTitle(t.title) ? { href: MOST_ASKED_PATH, label: 'Most asked' }
    : t.custom && /^Chapter \d+\b/.test(t.title) ? { href: '/concepts', label: 'Chapter practice' }
    : t.custom ? { href: '/custom-test', label: 'Mock tests' }
    : t.kind === 'revision' ? { href: '/dashboard#revision', label: 'Back to revision' }
    : { href: '/dashboard', label: 'My dashboard' };

  return (
    <PracticeRunner
      key={t.id}
      resume={t}
      paperId={t.paper_id ?? undefined}
      paperTitle={t.title}
      slug={t.paper_slug ?? undefined}
      minutes={Math.round((t.limit_seconds ?? 0) / 60)}
      questions={t.questions}
      topicSet={t.topic_set ?? undefined}
      daily={daily}
      backHref={back.href}
      backLabel={back.label}
    />
  );
}
