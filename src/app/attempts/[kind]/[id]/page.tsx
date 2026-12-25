import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import QuestionList, { type ListQuestion } from '@/components/QuestionList';
import StudentNav from '@/components/StudentNav';
import { loadMyTest, minutes, scoreTone } from '@/lib/myTests';
import { navFlags } from '@/lib/navFlags';
import { publishedPapers } from '@/lib/papersBySlug';
import { pct, ruleNotes, shortDate } from '@/lib/study';

export const metadata = { title: 'Your answers' };

type ReviewRow = {
  question_id: string; q_no: number; question: string;
  option_a: string | null; option_b: string | null; option_c: string | null; option_d: string | null;
  chosen: string | null; correct: string; is_correct: boolean; explanation: string | null;
  rule_citation: string | null; rule_notes: string | null; similar_example: string | null; locked: boolean;
};
type Search = Record<string, string | string[] | undefined>;

const SHOW = [['', 'All'], ['right', 'Right'], ['wrong', 'Wrong'], ['skipped', 'Skipped']] as const;
const END = { right: ['Right', 'st-ok st-b'], wrong: ['Wrong', 'st-bad st-b'], skipped: ['Skipped', 'st-b'] } as const;
const result = (r: ReviewRow) => (r.is_correct ? 'right' : r.chosen ? 'wrong' : 'skipped');

/** A finished test of the student, opened again: every question with their answer, the right one and the rule. */
export default async function ReviewPage({ params, searchParams }: {
  params: Promise<{ kind: string; id: string }>; searchParams: Promise<Search>;
}) {
  const [{ kind, id }, sp] = await Promise.all([params, searchParams]);
  if ((kind !== 'attempt' && kind !== 'revision') || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const show = SHOW.find(([k]) => k === sp.show)?.[0] ?? '';

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/attempts/${kind}/${id}`);

  const { bySlug } = await publishedPapers();
  // test_review only ever returns the signed-in student's own finished test.
  const [test, { data, error }, flags] = await Promise.all([
    loadMyTest(supabase, user.id, bySlug, kind, id),
    supabase.rpc('test_review', { p_kind: kind, p_id: id }),
    navFlags(),
  ]);
  if (!test) notFound();

  const rows = (data ?? []) as ReviewRow[];
  const { data: savedRows } = rows.length
    ? await supabase.from('saved_questions').select('question_id,note').eq('user_id', user.id).limit(1000)
    : { data: [] };
  const saved = new Map((savedRows ?? []).map((s) => [s.question_id as string, s.note as string | null]));
  const p = pct(test.score, test.total);
  const count = (k: string) => (k ? rows.filter((r) => result(r) === k).length : rows.length);
  const list: ListQuestion[] = rows.filter((r) => !show || result(r) === show).map((r) => {
    const [end, endTone] = END[result(r)];
    return {
      id: r.question_id, box: `Q${r.q_no}`, sub: '', subPhone: '', end, endTone,
      question: r.question, options: [r.option_a, r.option_b, r.option_c, r.option_d], chosen: r.chosen, correct: r.correct,
      explanation: r.explanation, rule: r.rule_citation, notes: ruleNotes(r.rule_notes), similar: r.similar_example, locked: r.locked,
      meta: '', source: null, learned: null, saved: saved.has(r.question_id), note: saved.get(r.question_id) ?? null,
    };
  });
  const again = <Link href={test.again.href} className="btn btn-outline btn-sm">{test.again.label}</Link>;

  return (
    <>
      <StudentNav />
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-3.5 sm:px-6 pt-2.5 pb-3">
          <div className="min-w-0">
            <Link href="/attempts" className="inline-flex items-center py-1 text-sm font-semibold text-brand hover:underline">
              <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
              My tests
            </Link>
            <h1 className="text-[1.375rem] sm:text-[1.625rem] leading-tight">{test.title}</h1>
            <p className="mt-0.5 text-sm text-muted">
              {test.from}. {test.practice ? 'Practice' : 'Exam'} on {shortDate(test.at)}{test.seconds != null && `, ${minutes(test.seconds)}`}
            </p>
            <p className={`mt-1 font-semibold ${scoreTone(p)}`}>{test.score} of {test.total} right, {p}%</p>
          </div>
          <div className="shrink-0 max-sm:hidden">{again}</div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-3.5 sm:px-6 pb-7">
        {error || rows.length === 0 ? (
          <p className="card mt-4 p-8 text-center text-sm text-muted">
            {error ? 'Could not load this test. Please refresh the page.' : 'No answers were kept for this test.'}
          </p>
        ) : (
          <>
            <nav className="st-chips" aria-label="Which questions">
              {SHOW.map(([k, label]) => (
                <Link key={k} href={`/attempts/${kind}/${id}${k ? `?show=${k}` : ''}`} scroll={false}
                  aria-current={k === show ? 'page' : undefined} className={`chip ${k === show ? 'on' : ''}`}>
                  {label}<span className="tabular-nums opacity-80">{count(k)}</span>
                </Link>
              ))}
            </nav>
            {list.length > 0
              ? <QuestionList key={show} questions={list} discuss={flags.discussions} />
              : <p className="card p-8 text-center text-sm text-muted">None in this test.</p>}
          </>
        )}
        <div className="mt-4 sm:hidden">{again}</div>
      </div>
    </>
  );
}
