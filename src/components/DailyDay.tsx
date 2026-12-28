import Link from 'next/link';
import DailyInvite from '@/components/DailyInvite';
import WhatsAppScore from '@/components/WhatsAppScore';
import { DAILY_PATH, clock, type DailyQuizRow } from '@/lib/dailyQuiz';

export const startHref = (set: number) => `${DAILY_PATH}/start?set=${set}`;

/** One day's quiz: the way in, or the student's score once it is done, and the row to invite others. */
export default function DailyDay({ q, minutes, signedIn, today }: {
  q: DailyQuizRow; minutes: number; signedIn: boolean; today: boolean;
}) {
  const done = q.done_attempt && q.score != null && q.total ? { score: q.score, total: q.total } : null;
  const invite = <DailyInvite date={q.quiz_date} today={today} questions={q.questions} minutes={minutes} />;
  if (done) {
    return (
      <>
        <p className="mt-2 font-display text-2xl font-semibold">{done.score} of {done.total} right</p>
        <p className="mt-0.5 text-sm text-muted">
          {q.seconds != null && `In ${clock(q.seconds)}. `}{today && <>Tomorrow&apos;s questions open at midnight.</>}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/attempts/attempt/${q.done_attempt}`} className="btn btn-primary">See the answers</Link>
          <WhatsAppScore score={done.score} total={done.total} date={q.quiz_date} />
          <Link href={startHref(q.set_no)} className="btn btn-ghost">Take it again</Link>
        </div>
        {invite}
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
        {!signedIn ? (
          <>
            <Link href={`/login?next=${encodeURIComponent(startHref(q.set_no))}`} className="btn btn-primary">Log in to start</Link>
            <Link href={`/signup?next=${encodeURIComponent(startHref(q.set_no))}`} className="btn btn-ghost">Sign up free</Link>
          </>
        ) : q.open_attempt ? <Link href={`/resume/attempt/${q.open_attempt}`} className="btn btn-primary">Carry on</Link>
          : <Link href={startHref(q.set_no)} className="btn btn-primary">{today ? "Start today's quiz" : 'Start this quiz'}</Link>}
      </div>
      {invite}
    </>
  );
}
