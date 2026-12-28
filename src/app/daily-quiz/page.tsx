import Link from 'next/link';
import { notFound } from 'next/navigation';
import DailyBoard from '@/components/DailyBoard';
import RowArrow from '@/components/RowArrow';
import ShowMore from '@/components/ShowMore';
import WhatsAppScore from '@/components/WhatsAppScore';
import {
  DAILY_PATH, DAILY_QUESTIONS, clock, dayLabel, days, type DailyHome, type DailyQuizRow,
} from '@/lib/dailyQuiz';
import { createClient } from '@/lib/supabase/server';

export const metadata = {
  title: 'Daily quiz',
  description: '30 new office rules questions every day: FR and SR, CCS rules, GFR, CSMOP and more, with the rule behind every answer.',
};

const startHref = (set: number) => `${DAILY_PATH}/start?set=${set}`;

/** Today's 30 questions, the student's day streak, the top 10, and every quiz of the days before. */
export default async function DailyQuizPage() {
  const supabase = await createClient();
  const [{ data, error }, { data: { user } }] = await Promise.all([supabase.rpc('daily_quiz_home'), supabase.auth.getUser()]);
  const home = data as DailyHome | null;
  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <h1 className="text-2xl sm:text-3xl">Daily quiz</h1>
        <p className="mt-2 text-muted">The quiz could not load just now. Please refresh the page.</p>
      </div>
    );
  }
  if (!home) notFound();

  const today = home.quizzes.find((q) => q.set_no === home.today);
  const old = home.quizzes.filter((q) => q.set_no < home.today);

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-7xl px-3.5 pt-4 pb-4 sm:px-6">
          {!home.live && (
            <p className="mb-3.5 rounded-lg border border-brand-line bg-surface px-4 py-3 text-sm">
              Preview: only admins can see this page. {home.days_left != null && <>Questions are ready for today and {days(home.days_left)} after it.</>}
            </p>
          )}
          <h1 className="text-[1.375rem] leading-tight sm:text-[1.625rem]">Daily quiz</h1>
          <p className="mt-0.5 max-w-2xl text-sm text-muted">
            {DAILY_QUESTIONS} new office rules questions every day, the ones exams ask most. No maths, reasoning or GK.
          </p>
          {user && (home.streak > 0 || home.best_streak > 0) && (
            <p className="mt-2 text-sm">
              <strong className="font-semibold">{days(home.streak)} in a row.</strong>{' '}
              <span className="text-muted">
                {home.streak > 0 && !home.done_today ? 'Take today’s quiz to keep it going. ' : ''}Your best is {days(home.best_streak)}.
              </span>
            </p>
          )}
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl items-start gap-4 px-3.5 py-4 sm:px-6 min-[1100px]:grid-cols-[minmax(0,1fr)_400px] min-[1100px]:grid-rows-[auto_1fr]">
        <section className="card p-5 sm:p-6" aria-labelledby="today">
          <h2 id="today" className="text-lg">Today, {dayLabel(home.today_date)}</h2>
          {today ? <Today q={today} minutes={home.minutes} signedIn={Boolean(user)} /> : (
            <p className="mt-2 text-[0.95rem] text-muted">Today&apos;s quiz is not ready yet. Please look again in some time.</p>
          )}
        </section>

        <div className="min-[1100px]:col-start-2 min-[1100px]:row-span-2 min-[1100px]:row-start-1">
          {user && today ? <DailyBoard set={home.today} name={home.board_name} hidden={home.hide_name} /> : (
            <section className="card p-5">
              <h2 className="text-[15.5px]">Today&apos;s top 10</h2>
              <p className="mt-1.5 text-sm text-muted">Log in to see the top 10 and to have your score on it.</p>
            </section>
          )}
        </div>

        {old.length > 0 && (
          <section className="card overflow-hidden" aria-labelledby="old">
            <div className="st-head"><h2 id="old">Old quizzes</h2><span>Open any day</span></div>
            <ShowMore step={7}>{old.map((q) => <OldRow key={q.set_no} q={q} />)}</ShowMore>
          </section>
        )}
      </div>
    </>
  );
}

function Today({ q, minutes, signedIn }: { q: DailyQuizRow; minutes: number; signedIn: boolean }) {
  const done = q.done_attempt && q.score != null && q.total ? { score: q.score, total: q.total } : null;
  if (done) {
    return (
      <>
        <p className="mt-2 font-display text-2xl font-semibold">{done.score} of {done.total} right</p>
        <p className="mt-0.5 text-sm text-muted">
          {q.seconds != null && `In ${clock(q.seconds)}. `}Tomorrow&apos;s questions open at midnight.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/attempts/attempt/${q.done_attempt}`} className="btn btn-primary">See the answers</Link>
          <WhatsAppScore score={done.score} total={done.total} date={q.quiz_date} />
          <Link href={startHref(q.set_no)} className="btn btn-ghost">Take it again</Link>
        </div>
      </>
    );
  }
  return (
    <>
      <p className="mt-2 text-[0.95rem] text-ink-2">
        {q.questions} questions, {minutes} minutes. The first 10 are easy, the other 20 are easy and medium together.
        {q.open_ranked && <strong className="block font-semibold text-warn">Your quiz is still running. {clock(q.open_left ?? 0)} left.</strong>}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {!signedIn ? <Link href={`/login?next=${encodeURIComponent(startHref(q.set_no))}`} className="btn btn-primary">Log in to start</Link>
          : q.open_attempt ? <Link href={`/resume/attempt/${q.open_attempt}`} className="btn btn-primary">Carry on</Link>
          : <Link href={startHref(q.set_no)} className="btn btn-primary">Start today&apos;s quiz</Link>}
      </div>
    </>
  );
}

function OldRow({ q }: { q: DailyQuizRow }) {
  const done = q.done_attempt && q.score != null;
  const href = done ? `/attempts/attempt/${q.done_attempt}` : q.open_attempt ? `/resume/attempt/${q.open_attempt}` : startHref(q.set_no);
  return (
    <li className="st-li">
      <Link href={href} className="nl-row st-tall">
        <span className="nl-sn">{dayLabel(q.quiz_date, false)}</span>
        <span className="nl-ln nl-two">
          <b>Daily quiz, {dayLabel(q.quiz_date)}</b>
          <span>{done ? `You got ${q.score} of ${q.total}` : q.open_attempt ? 'Not handed in yet' : `${q.questions} questions`}</span>
        </span>
        <RowArrow>{done ? 'Answers' : q.open_attempt ? 'Carry on' : 'Start'}</RowArrow>
      </Link>
    </li>
  );
}
