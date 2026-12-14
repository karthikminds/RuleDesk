import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Icon from '@/components/Icon';
import StudentNav from '@/components/StudentNav';
import {
  daysUntil, pct, revisionHref, shortDate,
  type DailyQuestion, type DashboardData,
} from '@/lib/study';
import DailyQuestionCard from './DailyQuestionCard';
import GoalPanel from './GoalPanel';
import PausedTests from '@/components/PausedTests';

export const metadata = { title: 'My dashboard' };

type Step = { title: string; body: string; href: string; cta: string; tone: string };

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/dashboard');

  const [{ data: dash, error }, { data: daily }, { data: profile }] = await Promise.all([
    supabase.rpc('my_dashboard'),
    supabase.rpc('daily_question'),
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
  ]);

  if (error || !dash) {
    return (
      <>
        <StudentNav />
        <div className="mx-auto max-w-3xl px-4 py-12">
          <h1 className="text-2xl">My dashboard</h1>
          <p className="mt-3 text-muted">Your dashboard could not load just now. Please refresh the page.</p>
        </div>
      </>
    );
  }

  const d = dash as DashboardData;
  const dq = (Array.isArray(daily) ? daily[0] : daily) as DailyQuestion | null;
  const name = profile?.full_name?.trim().split(/\s+/)[0] || user.email?.split('@')[0] || 'there';
  const accuracy = pct(d.correct, d.answered);
  const goal = d.goal;
  const dailyGoal = goal?.daily_goal ?? 20;
  const todayPct = Math.min(100, pct(d.answered_today, dailyGoal));
  const left = daysUntil(goal?.exam_date ?? null);
  const isNew = d.tests_done === 0;

  // What to do next, most useful first.
  const steps: Step[] = [];
  if (isNew) {
    steps.push({ title: 'Take your first practice test', body: 'Pick any paper. Every answer you give builds your notebook and progress.', href: '/papers', cta: 'Browse papers', tone: 'bg-brand-soft text-brand' });
  }
  if (d.open_wrong > 0) {
    steps.push({ title: `Revise your ${d.open_wrong} ${d.open_wrong === 1 ? 'mistake' : 'mistakes'}`, body: 'A short test from the questions you got wrong. Get one right and it leaves the notebook.', href: revisionHref('mistakes', { count: Math.min(20, Math.max(5, d.open_wrong)) }), cta: 'Start revision', tone: 'bg-bad-soft text-bad' });
  }
  const weak = d.weak_topics[0];
  if (weak) {
    steps.push({ title: `Strengthen ${weak.name}`, body: `You have ${weak.correct} of ${weak.answered} right so far in this topic.`, href: revisionHref('weak', { topic: weak.code }), cta: 'Practise this topic', tone: 'bg-warn-soft text-warn' });
  }
  if (!d.practised_today && dq && !dq.correct) {
    steps.push({ title: d.streak > 0 ? `Keep your ${d.streak}-day streak going` : 'Start a streak today', body: 'Answer the question of the day, or finish any test today.', href: '#daily', cta: 'Answer it', tone: 'bg-ok-soft text-ok' });
  }
  if (steps.length < 3) {
    steps.push({ title: 'Take a full paper', body: 'Practise a reference question paper under exam time.', href: '/papers', cta: 'Browse papers', tone: 'bg-brand-soft text-brand' });
  }

  const maxTrend = 100;

  return (
    <>
      <StudentNav />
      <div className="bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-6xl px-4 pt-7 pb-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex-1 min-w-[16rem]">
              <p className="eyebrow">My dashboard</p>
              <h1 className="mt-1 text-2xl sm:text-3xl">Hello, {name}</h1>
              {goal?.target_exam ? (
                <p className="mt-1 text-ink-2">
                  Preparing for <strong>{goal.target_exam}</strong>
                  {left != null && left >= 0 && <> · <strong className="text-brand">{left === 0 ? 'exam today' : `${left} ${left === 1 ? 'day' : 'days'} to go`}</strong></>}
                  {left != null && left < 0 && <> · exam date has passed</>}
                  {' '}· <GoalLink />
                </p>
              ) : (
                <p className="mt-1 text-muted">Here is where your preparation stands.</p>
              )}
            </div>
            <div className="card flex items-center gap-3 px-4 py-3">
              <span className="icon-tile bg-warn-soft text-warn"><Icon name="flame" size={20} /></span>
              <div>
                <p className="font-display text-xl font-bold tabular-nums">{d.streak} {d.streak === 1 ? 'day' : 'days'}</p>
                <p className="text-xs text-muted">Streak · best {d.best_streak}</p>
              </div>
            </div>
          </div>

          {/* Today against the daily target. */}
          <div className="mt-5 card p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold">Today&apos;s target</span>
              <span className="tabular-nums text-ink-2"><strong>{d.answered_today}</strong> of {dailyGoal} questions</span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-line" aria-hidden>
              <span className={`block h-full rounded-full ${todayPct >= 100 ? 'bg-ok' : 'bg-brand'}`} style={{ width: `${todayPct}%` }} />
            </div>
            <p className="mt-2 text-xs text-muted">
              {todayPct >= 100 ? 'Target done for today. Well done.' : 'Answered questions from any test or revision count.'}
            </p>
          </div>

          <dl className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['Tests finished', String(d.tests_done), 'doc', '/attempts'],
              ['Questions answered', String(d.answered), 'questions', '/progress'],
              ['Accuracy', d.answered ? `${accuracy}%` : '—', 'chart', '/progress'],
              ['Mistakes to revise', String(d.open_wrong), 'book', '/mistakes'],
            ].map(([label, value, icon, href]) => (
              <Link key={label} href={href} className="card flex items-center gap-3 p-4 hover:border-brand-line">
                <span className="icon-tile bg-brand-soft text-brand"><Icon name={icon as 'doc'} size={18} /></span>
                <span>
                  <dd className="font-display text-xl font-bold tabular-nums">{value}</dd>
                  <dt className="text-xs text-muted">{label}</dt>
                </span>
              </Link>
            ))}
          </dl>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-6 grid gap-5 lg:grid-cols-[1fr_22rem] items-start">
        <div className="space-y-5 min-w-0">
          <PausedTests />
          <section>
            <h2 className="text-lg">What to do next</h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {steps.slice(0, 4).map((s) => (
                <li key={s.title} className="card p-4 flex flex-col">
                  <span className={`self-start rounded-md px-2 py-0.5 text-xs font-semibold ${s.tone}`}>Next step</span>
                  <h3 className="mt-2 text-base">{s.title}</h3>
                  <p className="mt-1 text-sm text-muted flex-1">{s.body}</p>
                  <Link href={s.href} className="btn btn-primary btn-sm mt-3 self-start">
                    {s.cta}<Icon name="arrow" size={14} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {dq && <DailyQuestionCard initial={dq} />}

          <section className="card p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-lg">Score trend</h2>
              <span className="text-xs text-muted">Last {d.trend.length} {d.trend.length === 1 ? 'test' : 'tests'}</span>
            </div>
            {d.trend.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Finish a test to see your scores here.</p>
            ) : (
              <div className="mt-4 flex h-36 items-end gap-2" role="img"
                aria-label={`Scores of your last tests: ${d.trend.map((t) => `${t.pct}%`).join(', ')}`}>
                {d.trend.map((t) => (
                  <div key={t.at} className="flex-1 flex flex-col items-center gap-1 min-w-0" title={`${t.title ?? 'Test'}: ${t.pct}%`}>
                    <span className="text-[0.7rem] tabular-nums text-ink-2">{t.pct}%</span>
                    <span className={`w-full max-w-10 rounded-t ${t.pct >= 60 ? 'bg-ok' : t.pct >= 40 ? 'bg-warn' : 'bg-bad'}`}
                      style={{ height: `${Math.max(4, (t.pct / maxTrend) * 100)}px` }} />
                    <span className="text-[0.65rem] text-muted whitespace-nowrap">{shortDate(t.at)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-lg">Recent tests</h2>
              <Link href="/attempts" className="text-sm font-semibold text-brand">All attempts</Link>
            </div>
            {d.recent.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No finished tests yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {d.recent.map((r) => (
                  <li key={r.submitted_at} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
                    <span className={`tag ${r.kind === 'revision' ? 'tag-warn' : r.kind === 'topic' || r.kind === 'custom' ? 'tag-brand' : 'tag-muted'}`}>
                      {r.kind === 'revision' ? 'Revision' : r.kind === 'topic' ? 'Topic' : r.kind === 'custom' ? 'Mock' : 'Paper'}
                    </span>
                    {r.href ? <Link href={r.href} className="flex-1 min-w-0 truncate font-medium hover:text-brand">{r.title}</Link>
                      : <span className="flex-1 min-w-0 truncate font-medium">{r.title}</span>}
                    <span className="tabular-nums"><strong>{r.score ?? 0}</strong>/{r.total ?? 0}</span>
                    <span className="text-xs text-muted">{shortDate(r.submitted_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-5">
          <section className="card p-5">
            <h2 className="text-base">Mistake notebook</h2>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[['To revise', d.open_wrong, 'text-bad'], ['Skipped', d.open_skipped, 'text-muted'], ['Cleared', d.cleared, 'text-ok']].map(([k, v, c]) => (
                <div key={k as string} className="rounded-lg border border-line bg-bg py-2">
                  <dd className={`font-display text-lg font-bold tabular-nums ${c}`}>{v}</dd>
                  <dt className="text-xs text-muted">{k}</dt>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/mistakes" className="btn btn-outline btn-sm">Open notebook</Link>
              <Link href="/mistakes?view=saved" className="btn btn-ghost btn-sm">Saved ({d.saved})</Link>
            </div>
          </section>

          <section className="card p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base">Weak topics</h2>
              <Link href="/progress" className="text-sm font-semibold text-brand">All topics</Link>
            </div>
            {d.weak_topics.length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                {d.answered < 10 ? 'Answer a few more questions and your weakest topics show up here.' : 'No weak topics right now. Keep it up.'}
              </p>
            ) : (
              <ul className="mt-2 space-y-3">
                {d.weak_topics.map((w) => {
                  const p = pct(w.correct, w.answered);
                  return (
                    <li key={w.code} className="text-sm">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium">{w.name}</span>
                        <span className="tabular-nums text-xs text-muted">{w.correct}/{w.answered} · {p}%</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
                        <span className="block h-full bg-warn" style={{ width: `${Math.max(3, p)}%` }} />
                      </div>
                      <Link href={revisionHref('weak', { topic: w.code })} className="mt-1 inline-block text-xs font-semibold text-brand">
                        Practise →
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div id="goal"><GoalPanel goal={goal} /></div>
        </aside>
      </div>
    </>
  );
}

function GoalLink() {
  return <a href="#goal" className="text-sm font-semibold text-brand">change</a>;
}
