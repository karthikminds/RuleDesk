import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import PausedTests from '@/components/PausedTests';

export const metadata = { title: 'My attempts' };

type Row = {
  id: string; started_at: string; submitted_at: string | null;
  score: number | null; total: number | null; attempted: number | null;
  seconds_taken: number | null;
  papers: { slug: string; title: string } | null;
  topic_sets: { slug: string; title: string } | null;
  custom_title: string | null;
  mode: string | null;
};

export default async function AttemptsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/attempts');

  const { data } = await supabase
    .from('attempts')
    .select('id,started_at,submitted_at,score,total,attempted,seconds_taken,custom_title,mode,papers(slug,title),topic_sets(slug,title)')
    .order('started_at', { ascending: false })
    .limit(100);

  const rows = (data ?? []) as unknown as Row[];
  const done = rows.filter((r) => r.submitted_at);

  const mins = (s: number | null) =>
    s == null ? '—' : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl sm:text-3xl">My attempts</h1>

      <PausedTests className="mt-5" />

      {done.length === 0 ? (
        <div className="mt-5 card p-6">
          <p className="text-muted">
            You have not finished a practice test yet.
          </p>
          <Link href="/papers" className="btn btn-primary mt-4">
            Browse papers
          </Link>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {done.map((r) => {
            const accuracy = r.attempted ? Math.round(((r.score ?? 0) / r.attempted) * 100) : 0;
            return (
              <li key={r.id} className="card p-5">
                <div className="flex flex-wrap gap-3 items-baseline">
                  <span className="font-semibold">{r.papers?.title ?? (r.topic_sets ? `Topic-wise: ${r.topic_sets.title}` : r.custom_title ? `Mock: ${r.custom_title}` : 'Paper')}</span>
                  {r.mode === 'practice' && <span className="tag tag-muted">Practice mode</span>}
                  <span className="text-sm text-muted">
                    {new Date(r.submitted_at!).toLocaleDateString('en-IN', {
                      day: 'numeric', month: 'short', year: 'numeric',
                    })}
                  </span>
                </div>
                <p className="mt-1 text-sm">
                  <strong>{r.score} / {r.total}</strong>
                  <span className="text-muted"> · {accuracy}% accuracy · {mins(r.seconds_taken)}</span>
                </p>
                {r.papers?.slug && (
                  <Link href={`/paper/${r.papers.slug}`} className="inline-block mt-2 text-sm text-brand font-semibold">
                    Open the paper →
                  </Link>
                )}
                {r.custom_title && (
                  <Link href="/custom-test" className="inline-block mt-2 text-sm text-brand font-semibold">
                    Build another mock test →
                  </Link>
                )}
                {r.topic_sets?.slug && (
                  <Link href={`/topic-tests/${r.topic_sets.slug}`} className="inline-block mt-2 text-sm text-brand font-semibold">
                    Take another test on this topic →
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
