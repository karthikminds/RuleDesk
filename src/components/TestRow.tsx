import Link from 'next/link';
import { pct, shortDate } from '@/lib/study';
import { minutes, scoreTone, type MyTest } from '@/lib/myTests';

/** One finished test on one line; it opens the student's own answers. */
export default function TestRow({ t, full = false }: { t: MyTest; full?: boolean }) {
  const p = pct(t.score, t.total);
  const mode = t.practice ? 'Practice' : 'Exam';
  const day = shortDate(t.at);
  return (
    <li className="st-li">
      <Link href={`/attempts/${t.kind}/${t.id}`} prefetch={false} className="nl-row" title={`${t.title}, ${t.from}`}>
        <span className="nl-sn">{t.box}</span>
        <span className="nl-ln">
          <b>{t.title}</b>
          <span><span className="max-[699px]:hidden">{t.from}</span><span className="min-[700px]:hidden">{mode}, {day}</span></span>
        </span>
        {full && <span className="st-mode">{mode}</span>}
        {full && <span className="st-time">{minutes(t.seconds)}</span>}
        <span className="st-score">{t.score}/{t.total}</span>
        <span className={`st-pct ${scoreTone(p)}`}>{p}%</span>
        <span className="st-day">{day}</span>
      </Link>
    </li>
  );
}
