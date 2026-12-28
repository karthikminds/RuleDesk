import Link from 'next/link';
import { currentUser } from '@/lib/currentUser';
import { DAILY_PATH, DAILY_QUESTIONS, clock, dayLabel, days, type DailyHome } from '@/lib/dailyQuiz';
import { navFlags } from '@/lib/navFlags';
import { anonClient, must, publicCached } from '@/lib/publicCache';
import { createClient } from '@/lib/supabase/server';
import { todayIST } from '@/lib/vacancies';
import Icon from './Icon';

/** Today's quiz as this visitor sees it. Signed out it is the same for everyone, so that copy is shared for the day. */
async function readHome(signedIn: boolean): Promise<DailyHome | null> {
  if (signedIn) return must(await (await createClient()).rpc('daily_quiz_home')) as DailyHome | null;
  return publicCached(`daily-home:${todayIST()}`, async () => must(await anonClient().rpc('daily_quiz_home')) as DailyHome | null);
}

type Part = { line: React.ReactNode; facts: [React.ReactNode, string][]; go: [string, string]; more?: string };

/** What the band says: today's score once the quiz is done, else what it is and the way in. */
function words(home: DailyHome, signedIn: boolean): Part | null {
  const q = home.quizzes.find((x) => x.set_no === home.today);
  if (!q) return null;
  if (q.done_attempt && q.score != null && q.total) {
    const facts: Part['facts'] = [[<>{q.score}<small>/{q.total}</small></>, 'right']];
    if (q.seconds != null) facts.push([clock(q.seconds), 'time taken']);
    if (home.streak > 0) facts.push([days(home.streak), 'in a row']);
    return {
      line: <>Done for today. Tomorrow&apos;s questions open at midnight.</>, facts,
      go: [`/attempts/attempt/${q.done_attempt}`, 'See the answers'], more: "Today's top 10",
    };
  }
  const facts: Part['facts'] = [[q.questions, 'questions'], [home.minutes, 'minutes'], ['Top 10', 'every day']];
  const start = `${DAILY_PATH}/start?set=${q.set_no}`;
  if (q.open_attempt) {
    return {
      line: q.open_ranked ? <><b>Your quiz is still running.</b> {clock(q.open_left ?? 0)} left.</> : <>You have not handed in today&apos;s quiz yet.</>,
      facts, go: [`/resume/attempt/${q.open_attempt}`, 'Carry on'],
    };
  }
  return {
    line: home.streak > 0 ? <><b>{days(home.streak)} in a row.</b> Take today&apos;s quiz to keep it going.</> : PLAIN,
    facts, go: signedIn ? [start, "Start today's quiz"] : [`/login?next=${encodeURIComponent(start)}`, 'Log in to start'],
  };
}

const PLAIN = 'New office rules questions every day, the ones exams ask most.';

/**
 * The Daily quiz on the home page: one blue band under the two lists. Nothing
 * while the quiz is hidden from this visitor or today's questions are not
 * ready. The app has the same band (mobile/src/components/DailyQuizBand.tsx on
 * the native-app branch); change both.
 */
export default async function HomeDaily() {
  const signedIn = Boolean(await currentUser());
  let home: DailyHome | null;
  let part: Part | null;
  try {
    home = await readHome(signedIn);
    part = home && words(home, signedIn);
  } catch {
    // Not read just now: the way to the quiz stays, without the day's details.
    if (!(await navFlags()).dailyQuiz) return null;
    home = null;
    part = { line: PLAIN, facts: [[DAILY_QUESTIONS, 'questions'], ['Top 10', 'every day']], go: [DAILY_PATH, "Open today's quiz"] };
  }
  if (!part) return null;
  return (
    <section className="dq-w mx-auto max-w-7xl px-4 sm:px-6" aria-labelledby="daily-quiz">
      <div className="dq">
        <div className="dq-t">
          <span className="dq-i"><Icon name="flame" size={32} /></span>
          <div>
            <h2 id="daily-quiz"><Link href={DAILY_PATH}>Daily quiz</Link>{home && <em>{dayLabel(home.today_date, false)}</em>}</h2>
            <p>{part.line}</p>
          </div>
        </div>
        <dl>{part.facts.map(([v, k]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <div className="dq-b">
          <Link href={part.go[0]} className="btn dq-go">{part.go[1]}</Link>
          {home && <Link href={DAILY_PATH} className="btn dq-more">{part.more ?? 'All quizzes'}</Link>}
        </div>
      </div>
    </section>
  );
}

/** Room for the band while it loads, so the parts under it don't jump. */
export function HomeDailyWait() {
  return <div aria-hidden className="dq-w mx-auto max-w-7xl px-4 sm:px-6"><div className="dq-wait animate-pulse" /></div>;
}
