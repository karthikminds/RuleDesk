import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import StudentNav from '@/components/StudentNav';
import { topicTestsVisible } from '@/lib/topicTests';
import { pct, revisionHref, shortDate } from '@/lib/study';

export const metadata = { title: 'My progress' };

type TopicRow = {
  code: string; name: string; group: string | null;
  answered: number; correct: number; skipped: number;
  recent_answered: number; recent_correct: number;
  earlier_answered: number; earlier_correct: number;
  last_at: string; set_slug: string | null;
};
type Progress = {
  topics: TopicRow[];
  weeks: { week: string; answered: number; correct: number }[];
  days: { day: string; answered: number }[];
  totals: { answered: number; correct: number; skipped: number; questions_seen: number };
};

type Search = Record<string, string | string[] | undefined>;

const level = (p: number, n: number) =>
  n < 3 ? { label: 'Too few to judge', cls: 'tag-muted', bar: 'bg-muted' }
  : p >= 75 ? { label: 'Strong', cls: 'tag-ok', bar: 'bg-ok' }
  : p >= 50 ? { label: 'Getting there', cls: 'tag-brand', bar: 'bg-brand' }
  : { label: 'Needs work', cls: 'tag-bad', bar: 'bg-bad' };

export default async function ProgressPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const sort = sp.sort === 'weak' ? 'weak' : sp.sort === 'recent' ? 'recent' : 'most';
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/progress');

  const [{ data }, topicTests] = await Promise.all([supabase.rpc('my_progress'), topicTestsVisible(supabase)]);
  const p = (data ?? { topics: [], weeks: [], days: [], totals: { answered: 0, correct: 0, skipped: 0, questions_seen: 0 } }) as Progress;
  const t = p.totals;

  const topics = [...p.topics].filter((r) => r.answered > 0 || r.skipped > 0);
  if (sort === 'weak') topics.sort((a, b) => pct(a.correct, a.answered) - pct(b.correct, b.answered) || b.answered - a.answered);
  if (sort === 'recent') topics.sort((a, b) => b.last_at.localeCompare(a.last_at));

  const maxWeek = Math.max(1, ...p.weeks.map((w) => w.answered));
  const maxDay = Math.max(1, ...p.days.map((d) => d.answered));
  const activeDays = p.days.filter((d) => d.answered > 0).length;
  // Twelve columns of seven days, oldest first.
  const columns = Array.from({ length: Math.ceil(p.days.length / 7) }, (_, i) => p.days.slice(i * 7, i * 7 + 7));
  const shade = (n: number) =>
    n === 0 ? 'bg-line' : n / maxDay < 0.34 ? 'bg-brand/30' : n / maxDay < 0.67 ? 'bg-brand/60' : 'bg-brand';

  return (
    <>
      <StudentNav />
      <div className="mx-auto max-w-5xl px-4 py-7">
        <h1 className="text-2xl sm:text-3xl">My progress</h1>
        <p className="mt-1 text-muted text-sm">Built from every test and revision you have finished.</p>

        {t.answered + t.skipped === 0 ? (
          <div className="mt-6 card p-6 text-center">
            <p className="text-muted">Nothing to show yet. Finish a practice test and your progress by topic appears here.</p>
            <Link href="/papers" className="btn btn-primary mt-4">Browse papers</Link>
          </div>
        ) : (
          <>
            <dl className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ['Questions answered', t.answered],
                ['Right answers', t.correct],
                ['Accuracy', `${pct(t.correct, t.answered)}%`],
                ['Days practised (12 weeks)', activeDays],
              ].map(([k, v]) => (
                <div key={k as string} className="card p-4">
                  <dd className="font-display text-2xl font-bold tabular-nums">{v}</dd>
                  <dt className="text-xs text-muted">{k}</dt>
                </div>
              ))}
            </dl>

            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              <section className="card p-5">
                <h2 className="text-base">Questions per week</h2>
                <div className="mt-4 flex h-32 items-end gap-1.5" role="img"
                  aria-label={`Questions answered in each of the last 12 weeks: ${p.weeks.map((w) => w.answered).join(', ')}`}>
                  {p.weeks.map((w) => {
                    const acc = pct(w.correct, w.answered);
                    return (
                      <div key={w.week} className="flex-1 flex flex-col items-center justify-end gap-1 h-full"
                        title={`Week of ${shortDate(w.week)}: ${w.answered} answered, ${acc}% right`}>
                        {w.answered > 0 && <span className="text-[0.65rem] tabular-nums text-muted">{w.answered}</span>}
                        <span className="w-full rounded-t bg-brand-line relative overflow-hidden"
                          style={{ height: `${w.answered ? Math.max(4, (w.answered / maxWeek) * 96) : 2}px` }}>
                          <span className="absolute inset-x-0 bottom-0 bg-brand" style={{ height: `${acc}%` }} />
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-1 flex justify-between text-[0.65rem] text-muted">
                  <span>{p.weeks[0] && shortDate(p.weeks[0].week)}</span><span>This week</span>
                </div>
                <p className="mt-2 text-xs text-muted">
                  <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-brand" />Right
                  <span className="ml-3 mr-1 inline-block h-2 w-2 rounded-sm bg-brand-line" />Wrong
                </p>
              </section>

              <section className="card p-5">
                <h2 className="text-base">Practice calendar</h2>
                <div className="mt-4 flex gap-1 overflow-x-auto" role="img"
                  aria-label={`You practised on ${activeDays} of the last 84 days`}>
                  {columns.map((col, i) => (
                    <div key={i} className="flex flex-col gap-1">
                      {col.map((d) => (
                        <span key={d.day} title={`${shortDate(d.day)}: ${d.answered} answered`}
                          className={`h-4 w-4 rounded-sm ${shade(d.answered)}`} />
                      ))}
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">Last 12 weeks. Darker means more questions that day.</p>
              </section>
            </div>

            <section className="mt-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 className="text-lg">By topic</h2>
                <div className="flex gap-2 text-sm">
                  {[['most', 'Most practised'], ['weak', 'Weakest first'], ['recent', 'Recent']].map(([k, label]) => (
                    <Link key={k} href={k === 'most' ? '/progress' : `/progress?sort=${k}`} className={`chip ${sort === k ? 'on' : ''}`}>{label}</Link>
                  ))}
                </div>
              </div>
              <ul className="mt-3 space-y-2">
                {topics.map((r) => {
                  const acc = pct(r.correct, r.answered);
                  const lv = level(acc, r.answered);
                  const recent = r.recent_answered >= 3 ? pct(r.recent_correct, r.recent_answered) : null;
                  const earlier = r.earlier_answered >= 3 ? pct(r.earlier_correct, r.earlier_answered) : null;
                  const delta = recent != null && earlier != null ? recent - earlier : null;
                  return (
                    <li key={r.code} className="card p-4">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-semibold">{r.name}</span>
                        {r.group && <span className="text-xs text-muted">{r.group}</span>}
                        <span className={`tag ${lv.cls}`}>{lv.label}</span>
                        {delta != null && delta !== 0 && (
                          <span className={`text-xs font-semibold ${delta > 0 ? 'text-ok' : 'text-bad'}`}>
                            {delta > 0 ? '▲' : '▼'} {Math.abs(delta)} points in the last 2 weeks
                          </span>
                        )}
                        <span className="ml-auto text-sm tabular-nums"><strong>{acc}%</strong> <span className="text-muted">({r.correct}/{r.answered})</span></span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
                        <span className={`block h-full ${lv.bar}`} style={{ width: `${r.answered ? Math.max(2, acc) : 0}%` }} />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                        <span>{r.skipped} skipped</span>
                        <span>Last practised {shortDate(r.last_at)}</span>
                        <span className="ml-auto flex gap-3">
                          <Link href={revisionHref('weak', { topic: r.code })} className="font-semibold text-brand">Practise</Link>
                          <Link href={`/mistakes?topic=${encodeURIComponent(r.code)}`} className="font-semibold text-brand">Mistakes</Link>
                          {topicTests && r.set_slug && <Link href={`/topic-tests/${r.set_slug}`} className="font-semibold text-brand">Topic test</Link>}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-xs text-muted">
                Accuracy counts the questions you answered. Skipped questions are shown apart. Questions without a topic tag are left out.
              </p>
            </section>
          </>
        )}
      </div>
    </>
  );
}
