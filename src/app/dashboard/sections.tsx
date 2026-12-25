import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import TestRow from '@/components/TestRow';
import { MISTAKE_TABS, mistakeRow } from '@/lib/mistakeRows';
import { scoreTone, type MyTest } from '@/lib/myTests';
import { navFlags } from '@/lib/navFlags';
import type { PaperItem } from '@/lib/paperList';
import { pct, revisionHref, shortDate, type DashboardData, type StudyQuestion } from '@/lib/study';
import { topicTestsVisible } from '@/lib/topicTests';
import MistakesList from './MistakesList';
import SeeAll from './SeeAll';
import TopicList, { type TopicRow } from './TopicList';

/** The sections under the dashboard. Each loads by itself, so the top of the page never waits for them. */

const FIRST = 5;
const num = (n: number) => n.toLocaleString('en-IN');

function Head({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="st-sechead"><h2>{title}</h2><p>{children}</p></div>;
}
const Failed = () => <p className="card st-none text-bad">This part could not load just now. Please refresh the page.</p>;

/** Stands in for a section on its way, about as tall as the section will be. */
export function SectionWait({ title, className }: { title: string; className: string }) {
  return (
    <>
      <div className="st-sechead"><h2>{title}</h2><p>Loading…</p></div>
      <div className={`card animate-pulse ${className}`} aria-hidden />
    </>
  );
}

const EMPTY = {
  wrong: 'No mistakes yet. Questions you get wrong in any test come here.',
  skipped: 'No skipped questions. The ones you leave out in a test come here.',
  learned: 'Nothing learned yet. Questions you clear or mark as learned come here.',
  saved: 'No saved questions. Press Save on any question to keep it here.',
};
const WHAT = { wrong: 'to revise', skipped: 'skipped', learned: 'learned', saved: 'saved' };

export async function MistakesSection({ db, papers }: { db: SupabaseClient; papers: Map<string, PaperItem> }) {
  const [flags, f, ...lists] = await Promise.all([
    navFlags(),
    db.rpc('my_question_filters', { p_view: 'open', p_kind: 'wrong' }),
    ...MISTAKE_TABS.map((t) => db.rpc('my_questions', { p_view: t.view, p_kind: t.kind, p_limit: FIRST, p_offset: 0 })),
  ]);
  if (f.error || lists.some((l) => l.error)) return <><Head title="Mistakes">Press a question to see the answer and the rule.</Head><Failed /></>;
  const counts = (f.data as { counts: Record<keyof typeof WHAT, number> } | null)?.counts ?? { wrong: 0, skipped: 0, learned: 0, saved: 0 };
  const none = counts.wrong + counts.skipped + counts.learned + counts.saved === 0;
  return (
    <>
      <Head title="Mistakes">{none ? 'Questions you get wrong come here with the rule.' : 'Press a question to see the answer and the rule.'}</Head>
      {none ? <p className="card st-none">{EMPTY.wrong}</p> : (
        <MistakesList discuss={flags.discussions} tabs={MISTAKE_TABS.map((t, i) => ({
          key: t.key, label: t.label, count: counts[t.key], what: WHAT[t.key],
          empty: t.key === 'wrong' && counts.learned > 0 ? 'Nothing left to revise. Every mistake is cleared.' : EMPTY[t.key],
          rows: ((lists[i].data ?? []) as StudyQuestion[]).map((q) => mistakeRow(q, t.key, papers)),
        }))} />
      )}
    </>
  );
}

type RevisionOptions = {
  open_wrong: number; open_skipped: number; saved: number; premium: boolean;
  weak_topics: { code: string; name: string; answered: number; correct: number }[];
};
const SIZES = [10, 20, 30];

export async function RevisionSection({ db }: { db: SupabaseClient }) {
  const [{ data, error }, flags] = await Promise.all([db.rpc('revision_options'), navFlags()]);
  const head = (
    <Head title="Revision">
      <span className="max-[699px]:hidden">Short tests from your own record, no negative marks. Pick how many questions.</span>
      <span className="min-[700px]:hidden">Pick how many questions. No negative marks.</span>
    </Head>
  );
  if (error) return <>{head}<Failed /></>;
  const o = (data ?? { open_wrong: 0, open_skipped: 0, saved: 0, premium: false, weak_topics: [] }) as RevisionOptions;
  const mistakes = o.open_wrong + o.open_skipped;
  const weak = o.weak_topics.length;
  const modes = [
    { mode: 'mistakes', box: 'Wrong', title: 'My mistakes', size: mistakes, short: `${num(o.open_wrong)} wrong, ${num(o.open_skipped)} skipped`,
      body: 'Wrong ones first, then skipped. Get one right and it leaves the list.', none: 'No mistakes to revise yet.' },
    { mode: 'weak', box: 'Weak', title: 'Weak topics', size: weak ? 50 : 0, short: `${weak} ${weak === 1 ? 'topic' : 'topics'}`,
      body: 'New questions from the topics where you score lowest.', none: 'Answer a few more questions first.' },
    { mode: 'mixed', box: 'Mixed', title: 'Mixed revision', size: mistakes || weak ? 50 : 0, short: 'Both together',
      body: 'Half from your mistakes, half from your weak topics.', none: 'Take a practice test first.' },
    { mode: 'saved', box: 'Saved', title: 'Saved questions', size: o.saved, short: `${num(o.saved)} saved`,
      body: 'The questions you saved, with your own notes.', none: 'Save questions to revise them here.' },
  ];
  return (
    <>
      {head}
      <div className={weak ? 'st-two st-pair' : undefined}>
        <section className="card overflow-hidden">
          <div className="st-head"><h3>Start a revision test</h3><span>Questions</span></div>
          <ul>
            {modes.map((m) => (
              <li key={m.mode} className="st-li st-still">
                <span className="nl-sn">{m.box}</span>
                <span className="nl-ln nl-two">
                  <b>{m.title}</b>
                  {m.size > 0
                    ? <span><span className="max-[699px]:hidden">{m.body}</span><span className="min-[700px]:hidden">{m.short}</span></span>
                    : <span>{m.none}</span>}
                </span>
                {m.size > 0 && (
                  <span className="st-sizes">
                    {[...new Set(SIZES.map((n) => Math.max(5, Math.min(n, m.size))))].map((n) => (
                      <Link key={n} href={revisionHref(m.mode, { count: n })} prefetch={false} aria-label={`${m.title}, ${n} questions`}>{n}</Link>
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
        {weak > 0 && (
          <section className="card overflow-hidden">
            <div className="st-head"><h3>One weak topic</h3></div>
            <ul>
              {o.weak_topics.map((w) => {
                const p = pct(w.correct, w.answered);
                return (
                  <li key={w.code} className="st-li st-still">
                    <span className="nl-ln nl-two">
                      <b>{w.name}</b>
                      <span>{w.correct} of {w.answered} right, <span className={`font-semibold ${scoreTone(p)}`}>{p}%</span></span>
                    </span>
                    <Link href={revisionHref('mistakes', { topic: w.code, count: 10 })} prefetch={false} className="st-go" aria-label={`Revise my mistakes in ${w.name}`}>Revise</Link>
                    <Link href={revisionHref('weak', { topic: w.code, count: 20 })} prefetch={false} className="st-go" aria-label={`Practise ${w.name}, 20 questions`}>Practise</Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
      {/* The upsell line shows only while the Plans tab is visible. */}
      {!o.premium && flags.plans && (
        <p className="mt-3.5 rounded-lg border border-dashed border-brand-line bg-brand-soft px-4 py-3 text-sm text-ink-2">
          Revision uses questions from papers you can open. With <Link href="/plans" className="text-brand font-semibold">a plan</Link> it
          draws on the whole question bank and shows the rule position for every answer.
        </p>
      )}
    </>
  );
}

type Progress = {
  topics: TopicRow[];
  weeks: { week: string; answered: number; correct: number }[];
  days: { day: string; answered: number }[];
  totals: { answered: number; correct: number; skipped: number; questions_seen: number };
};

export async function ProgressSection({ db }: { db: SupabaseClient }) {
  const [{ data, error }, topicTests] = await Promise.all([db.rpc('my_progress'), topicTestsVisible(db)]);
  if (error) return <><Head title="Progress">Your scores topic by topic.</Head><Failed /></>;
  const p = data as Progress | null;
  const t = p?.totals;
  if (!p || !t || t.answered + t.skipped === 0) {
    return <><Head title="Progress">Your scores topic by topic.</Head><p className="card st-none">Nothing to show yet. Finish a practice test and your progress shows here.</p></>;
  }
  const maxWeek = Math.max(1, ...p.weeks.map((w) => w.answered));
  const maxDay = Math.max(1, ...p.days.map((d) => d.answered));
  const active = p.days.filter((d) => d.answered > 0).length;
  const shade = (n: number) => (n === 0 ? undefined : n / maxDay < 0.34 ? 'a' : n / maxDay < 0.67 ? 'b' : 'c');
  const topics = p.topics.filter((r) => r.answered > 0 || r.skipped > 0);
  const right = pct(t.correct, t.answered);
  return (
    <>
      <Head title="Progress">
        <span className="max-[699px]:hidden">
          <b>{num(t.answered)}</b> answered, <b>{num(t.correct)}</b> right, <b>{right}%</b>. You practised on <b>{active}</b> of the last {p.days.length} days.
        </span>
        <span className="min-[700px]:hidden"><b>{num(t.answered)}</b> answered, <b>{right}%</b> right. Practised <b>{active}</b> of {p.days.length} days.</span>
      </Head>
      <div className="st-half">
        <section className="card overflow-hidden">
          <div className="st-head"><h3>Questions per week</h3><span className="st-key"><i />Right <i />Wrong</span></div>
          <div className="st-weeks" role="img" aria-label={`Questions answered in each of the last 12 weeks: ${p.weeks.map((w) => w.answered).join(', ')}`}>
            {p.weeks.map((w) => {
              const acc = pct(w.correct, w.answered);
              return (
                <div key={w.week} title={`Week of ${shortDate(w.week)}: ${w.answered} answered, ${acc}% right`}>
                  {w.answered > 0 && w.answered}
                  <i style={{ height: `${w.answered ? Math.max(4, Math.round((w.answered / maxWeek) * 74)) : 2}px` }}><u style={{ height: `${acc}%` }} /></i>
                </div>
              );
            })}
          </div>
          <p className="st-axis"><span>{p.weeks[0] && shortDate(p.weeks[0].week)}</span><span>This week</span></p>
        </section>
        <section className="card overflow-hidden">
          <div className="st-head"><h3>Practice calendar</h3><span>Last 12 weeks</span></div>
          <div className="st-cal" role="img" aria-label={`You practised on ${active} of the last ${p.days.length} days`}>
            {p.days.map((d) => <i key={d.day} data-n={shade(d.answered)} title={`${shortDate(d.day)}: ${d.answered} answered`} />)}
          </div>
          <p className="st-axis"><span>Darker means more questions that day</span></p>
        </section>
      </div>
      {topics.length > 0 && <TopicList topics={topics} topicTests={topicTests} />}
    </>
  );
}

export async function TestsSection({ tests, dash }: { tests: MyTest[] | null; dash: DashboardData }) {
  return (
    <>
      <Head title="My tests">
        {dash.tests_done > 0
          ? <><b>{num(dash.tests_done)}</b> {dash.tests_done === 1 ? 'test' : 'tests'}, <b>{pct(dash.correct, dash.answered)}%</b> right. Press a test to see your answers.</>
          : 'Every test you finish is kept here with your answers.'}
      </Head>
      {tests === null ? <Failed /> : tests.length === 0
        ? <p className="card st-none">No finished tests yet. Take any paper and your score shows here.</p>
        : (
          <ul className="card overflow-hidden">
            {tests.slice(0, FIRST).map((t) => <TestRow key={t.id} t={t} full />)}
            {tests.length > FIRST && <SeeAll href="/attempts">See all {num(dash.tests_done)} tests</SeeAll>}
          </ul>
        )}
    </>
  );
}
