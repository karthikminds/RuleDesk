import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import RowArrow from '@/components/RowArrow';
import PausedRows from '@/components/PausedRows';
import StudentNav from '@/components/StudentNav';
import TestRow from '@/components/TestRow';
import { loadMyTests, scoreTone } from '@/lib/myTests';
import { publishedPapers } from '@/lib/papersBySlug';
import { loadPausedRows } from '@/lib/pausedRows';
import {
  daysUntil, pct, revisionHref, shortDate,
  type DailyQuestion, type DashboardData,
} from '@/lib/study';
import DailyQuestionRow from './DailyQuestionRow';
import GoalButton from './GoalButton';
import StreakCell from './StreakCell';

export const metadata = { title: 'My dashboard' };

const num = (n: number) => n.toLocaleString('en-IN');

/** One thing to do: a row that is a link. `main` marks the page's first and main one. */
function Step({ box, title, body, short, href, cta, main }: {
  box: string; title: string; body: string; short?: string; href: string; cta: string; main?: boolean;
}) {
  return (
    <li className="st-li">
      <Link href={href} className="nl-row st-tall">
        <span className="nl-sn">{box}</span>
        <span className="nl-ln nl-two">
          <b>{title}</b>
          {short
            ? <span><span className="max-[699px]:hidden">{body}</span><span className="min-[700px]:hidden">{short}</span></span>
            : <span>{body}</span>}
        </span>
        <RowArrow main={main}>{cta}</RowArrow>
      </Link>
    </li>
  );
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/dashboard');

  const { bySlug } = await publishedPapers();
  const [{ data: dash, error }, { data: daily }, { data: profile }, loaded, paused] = await Promise.all([
    supabase.rpc('my_dashboard'),
    supabase.rpc('daily_question'),
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
    loadMyTests(supabase, user.id, bySlug, 10),
    loadPausedRows(supabase, bySlug),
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
  const goal = d.goal;
  const dailyGoal = goal?.daily_goal ?? 20;
  const todayPct = Math.min(100, pct(d.answered_today, dailyGoal));
  const left = daysUntil(goal?.exam_date ?? null);
  const isNew = d.tests_done === 0;
  const tests = loaded ?? [];
  const trend = tests.filter((t) => t.total > 0).slice(0, 10).reverse();
  const revise = Math.min(20, Math.max(5, d.open_wrong));

  return (
    <>
      <StudentNav />
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 pt-3.5 pb-3 sm:pt-4 sm:pb-3.5">
          <h1 className="text-[1.375rem] sm:text-[1.625rem] leading-tight">Hello, {name}</h1>
          <div className="mt-0.5 text-sm text-muted">
            {goal ? (
              <>
                {goal.target_exam ? <strong className="font-semibold text-ink-2">{goal.target_exam}</strong> : 'No exam set'}
                {left != null && (left > 0 ? `, ${left} ${left === 1 ? 'day' : 'days'} to go` : left === 0 ? ', exam today' : ', exam date has passed')}
                {'. '}<GoalButton goal={goal} />
              </>
            ) : isNew ? 'Your tests, scores and mistakes will show here.' : 'Here is where your preparation stands.'}
          </div>

          {/* Everything countable in one line (two on phones). */}
          <div className="st-nums">
            <div className="st-today" title="Answered questions from any test or revision count">
              <span>Today</span>
              <span className="st-bar" aria-hidden><i className={todayPct >= 100 ? 'done' : ''} style={{ width: `${todayPct}%` }} /></span>
              <span><b>{d.answered_today}</b> of {dailyGoal}<span className="sr-only"> questions</span></span>
            </div>
            {!isNew && (
              <>
                <StreakCell now={d.streak} best={d.best_streak} />
                <Link href="/attempts"><b>{num(d.tests_done)}</b> {d.tests_done === 1 ? 'test' : 'tests'}</Link>
                <Link href="/progress"><b>{num(d.answered)}</b> answered</Link>
                <Link href="/progress"><b>{d.answered ? `${pct(d.correct, d.answered)}%` : '0%'}</b> right</Link>
                <Link href="/mistakes"><b>{num(d.open_wrong)}</b> {d.open_wrong === 1 ? 'mistake' : 'mistakes'}</Link>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="st-two mx-auto max-w-7xl px-3.5 sm:px-6">
        <div className="st-stack">
          <section className="card overflow-hidden">
            <div className="st-head"><h2>What to do now</h2></div>
            <ul>
              <PausedRows rows={paused} lead />
              {isNew && (
                <Step box="Paper" title="Take your first test" body="Pick any paper. Your scores and mistakes show here after it."
                  short="Pick any paper" href="/papers" cta="Papers" main={paused.length === 0} />
              )}
              {d.open_wrong > 0 && (
                <Step box="Revise" title={`Your ${d.open_wrong} ${d.open_wrong === 1 ? 'mistake' : 'mistakes'}`}
                  body="A short test. Get one right and it leaves the list." short="A short test from them"
                  href={revisionHref('mistakes', { count: revise })} cta="Start" main={paused.length === 0 && !isNew} />
              )}
              {dq && <DailyQuestionRow initial={dq} hint={d.streak > 0 ? 'Keeps your streak going' : 'Starts your streak'} />}
              {!goal && <GoalButton goal={null} row />}
              {!isNew && <Step box="Paper" title="Take a full paper" body="Under exam time" href="/papers" cta="Papers" />}
            </ul>
          </section>

          <section className="card overflow-hidden">
            <div className="st-head">
              <h2>Recent tests</h2>
              {!isNew && <Link href="/attempts">See all {num(d.tests_done)}</Link>}
            </div>
            {tests.length > 0
              ? <ul>{tests.slice(0, 6).map((t) => <TestRow key={t.id} t={t} />)}</ul>
              : <p className="st-none">{isNew ? 'Finish a test and your score shows here.' : 'Your tests could not load just now. Please refresh the page.'}</p>}
          </section>
        </div>

        <div className="st-stack">
          <section className="card overflow-hidden">
            <div className="st-head"><h2>Weak topics</h2><Link href="/progress">All topics</Link></div>
            {d.weak_topics.length === 0 ? (
              <p className="st-none">
                {d.answered < 10 ? 'Answer a few questions and your weakest topics show here.' : 'No weak topics right now. Keep it up.'}
              </p>
            ) : (
              <ul>
                {d.weak_topics.map((w) => {
                  const p = pct(w.correct, w.answered);
                  return (
                    <li key={w.code} className="st-li">
                      <Link href={revisionHref('weak', { topic: w.code })} className="nl-row" title={`Practise ${w.name}`}>
                        <span className="nl-ln nl-two"><b>{w.name}</b></span>
                        <span className="st-of">{w.correct} of {w.answered}</span>
                        <span className={`st-pct ${scoreTone(p)}`}>{p}%</span>
                        <span className="st-go">Practise</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {trend.length > 0 && (
            <section className="card overflow-hidden">
              <div className="st-head">
                <h2>{trend.length === 1 ? 'Last score' : `Last ${trend.length} scores`}</h2>
                <span>{trend.length === 1 ? shortDate(trend[0].at) : `${shortDate(trend[0].at)} to ${shortDate(trend[trend.length - 1].at)}`}</span>
              </div>
              <div className="st-trend">
                {trend.map((t) => {
                  const p = pct(t.score, t.total);
                  return (
                    <Link key={t.id} href={`/attempts/${t.kind}/${t.id}`} prefetch={false}
                      title={`${t.title}, ${shortDate(t.at)}: ${p}%`} aria-label={`${t.title}, ${shortDate(t.at)}, ${p}%`}>
                      {p}<i style={{ height: `${Math.max(2, Math.round(p * 0.7))}px` }} />
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
