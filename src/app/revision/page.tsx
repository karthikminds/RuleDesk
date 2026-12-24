import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Icon from '@/components/Icon';
import StudentNav from '@/components/StudentNav';
import { navFlags } from '@/lib/navFlags';
import { pct, revisionHref } from '@/lib/study';

export const metadata = { title: 'Revision' };

type Options = {
  open_wrong: number; open_skipped: number; saved: number; premium: boolean;
  weak_topics: { code: string; name: string; answered: number; correct: number }[];
};

const SIZES = [10, 20, 30];

export default async function RevisionPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/revision');

  const { data } = await supabase.rpc('revision_options');
  const o = (data ?? { open_wrong: 0, open_skipped: 0, saved: 0, premium: false, weak_topics: [] }) as Options;
  const mistakes = o.open_wrong + o.open_skipped;
  // The upsell line shows only while the Plans tab is visible.
  const plansVisible = (await navFlags()).plans;
  const hasWeak = o.weak_topics.length > 0;

  const modes = [
    {
      mode: 'mistakes', title: 'My mistakes', icon: 'book' as const, tone: 'bg-bad-soft text-bad',
      body: 'Questions you got wrong, then the ones you skipped. Answer one right and it leaves your notebook.',
      ready: mistakes > 0, size: mistakes,
      empty: 'No mistakes to revise yet.',
      meta: `${o.open_wrong} wrong · ${o.open_skipped} skipped`,
    },
    {
      mode: 'weak', title: 'Weak topics', icon: 'target' as const, tone: 'bg-warn-soft text-warn',
      body: 'Fresh questions from the topics where your accuracy is lowest, ones you have not got right yet first.',
      ready: hasWeak, size: 50,
      empty: 'Answer a few more questions so we can find your weak topics.',
      meta: hasWeak ? o.weak_topics.map((w) => w.name).join(', ') : '',
    },
    {
      mode: 'mixed', title: 'Mixed revision', icon: 'layers' as const, tone: 'bg-brand-soft text-brand',
      body: 'Half from your mistakes and half from your weak topics. A good daily habit.',
      ready: mistakes > 0 || hasWeak, size: 50,
      empty: 'Take a practice test first.',
      meta: '',
    },
    {
      mode: 'saved', title: 'Saved questions', icon: 'key' as const, tone: 'bg-ok-soft text-ok',
      body: 'Go over the questions you saved, with your own notes in the notebook.',
      ready: o.saved > 0, size: o.saved,
      empty: 'Save questions from your results or the notebook to revise them here.',
      meta: `${o.saved} saved`,
    },
  ];

  return (
    <>
      <StudentNav />
      <div className="mx-auto max-w-5xl px-4 py-7">
        <h1 className="text-2xl sm:text-3xl">Revision</h1>
        <p className="mt-1 text-muted text-sm max-w-2xl">
          Short tests built from your own record, in Practice or Exam mode, with no negative marks.
          Results go back into your notebook and progress.
        </p>

        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {modes.map((m) => (
            <li key={m.mode} className="card p-5 flex flex-col">
              <div className="flex items-center gap-3">
                <span className={`icon-tile ${m.tone}`}><Icon name={m.icon} size={18} /></span>
                <div>
                  <h2 className="text-base">{m.title}</h2>
                  {m.meta && m.ready && <p className="text-xs text-muted">{m.meta}</p>}
                </div>
              </div>
              <p className="mt-3 text-sm text-ink-2 flex-1">{m.body}</p>
              {m.ready ? (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted mr-1">Questions:</span>
                  {[...new Set(SIZES.map((n) => Math.max(5, Math.min(n, m.size))))].map((n, i, all) => (
                    <Link key={n} href={revisionHref(m.mode, { count: n })}
                      className={`btn btn-sm ${n === Math.min(20, all[all.length - 1]) ? 'btn-primary' : 'btn-outline'}`}>
                      {n}
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted">{m.empty}</p>
              )}
            </li>
          ))}
        </ul>

        {hasWeak && (
          <section className="mt-8">
            <h2 className="text-lg">Revise one weak topic</h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-3">
              {o.weak_topics.map((w) => {
                const p = pct(w.correct, w.answered);
                return (
                  <li key={w.code} className="card p-4">
                    <p className="font-semibold">{w.name}</p>
                    <p className="mt-1 text-xs text-muted tabular-nums">{w.correct} of {w.answered} right · {p}%</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
                      <span className="block h-full bg-warn" style={{ width: `${Math.max(3, p)}%` }} />
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Link href={revisionHref('weak', { topic: w.code, count: 20 })} className="btn btn-primary btn-sm">Practise 20</Link>
                      <Link href={revisionHref('mistakes', { topic: w.code, count: 10 })} className="btn btn-ghost btn-sm">My mistakes here</Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {!o.premium && plansVisible && (
          <p className="mt-8 rounded-lg border border-dashed border-brand-line bg-brand-soft px-4 py-3 text-sm text-ink-2">
            Revision uses questions from papers you can open. With <Link href="/plans" className="text-brand font-semibold">a plan</Link> it
            draws on the whole question bank and shows the rule position for every answer.
          </p>
        )}
      </div>
    </>
  );
}
