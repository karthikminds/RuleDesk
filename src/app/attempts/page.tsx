import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import PausedRows from '@/components/PausedRows';
import ShowMore from '@/components/ShowMore';
import StudentNav, { BackToStudy } from '@/components/StudentNav';
import TestRow from '@/components/TestRow';
import { loadMyTests } from '@/lib/myTests';
import { publishedPapers } from '@/lib/papersBySlug';
import { loadPausedRows } from '@/lib/pausedRows';
import { pct } from '@/lib/study';

export const metadata = { title: 'My tests' };

const LIMIT = 100;

export default async function MyTestsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/attempts');

  const { bySlug } = await publishedPapers();
  const [tests, paused] = await Promise.all([
    loadMyTests(supabase, user.id, bySlug, LIMIT),
    loadPausedRows(supabase, bySlug),
  ]);
  const n = tests?.length ?? 0;
  const right = pct((tests ?? []).reduce((s, t) => s + t.score, 0), (tests ?? []).reduce((s, t) => s + t.attempted, 0));

  return (
    <>
      <StudentNav current="tests" />
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 pt-2.5 pb-3">
          <BackToStudy to="tests" />
          <h1 className="text-[1.375rem] sm:text-[1.625rem] leading-tight">My tests</h1>
          <p className="mt-0.5 text-sm text-muted">
            {n > 0 ? (
              <>
                {n === LIMIT ? 'Your last ' : ''}<strong className="font-semibold text-ink-2">{n}</strong> {n === 1 ? 'test' : 'tests'},{' '}
                <strong className="font-semibold text-ink-2">{right}%</strong> right. Press a test to see your answers.
              </>
            ) : 'Every test you finish is kept here with your answers.'}
          </p>
        </div>
      </div>

      <div className="st-stack mx-auto max-w-7xl px-3.5 sm:px-6 pt-3.5 pb-7">
        {paused.length > 0 && (
          <section className="card overflow-hidden">
            <div className="st-head"><h2>Paused tests</h2></div>
            <ul><PausedRows rows={paused} lead /></ul>
          </section>
        )}
        {!tests ? (
          <p className="card p-8 text-center text-sm text-bad">Could not load your tests. Please refresh the page.</p>
        ) : n === 0 ? (
          <div className="card p-8 text-center text-sm text-muted">
            <p className="text-base font-semibold text-ink">No finished tests yet</p>
            <p>Take any paper and your score shows here.</p>
            <Link href="/papers" className="btn btn-primary mt-4">Browse papers</Link>
          </div>
        ) : (
          <section className="card overflow-hidden">
            <div className="st-head"><h2>Finished tests</h2></div>
            <ShowMore step={15}>{tests.map((t) => <TestRow key={t.id} t={t} full />)}</ShowMore>
          </section>
        )}
      </div>
    </>
  );
}
