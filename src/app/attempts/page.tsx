import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'My attempts' };

type Row = {
  id: string; started_at: string; submitted_at: string | null;
  score: number | null; total: number | null; attempted: number | null;
  seconds_taken: number | null;
  papers: { slug: string; title: string } | null;
  topic_sets: { slug: string; title: string } | null;
};

export default async function AttemptsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/attempts');

  const { data } = await supabase
    .from('attempts')
    .select('id,started_at,submitted_at,score,total,attempted,seconds_taken,papers(slug,title),topic_sets(slug,title)')
    .order('started_at', { ascending: false })
    .limit(100);

  const rows = (data ?? []) as unknown as Row[];
  const done = rows.filter((r) => r.submitted_at);

  const mins = (s: number | null) =>
    s == null ? '—' : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold">My attempts</h1>

      {done.length === 0 ? (
        <div className="mt-5 bg-surface border border-line rounded-2xl p-6">
          <p className="text-muted">
            You have not finished a practice test yet.
          </p>
          <Link href="/papers" className="inline-block mt-4 rounded-xl bg-brand text-white font-semibold px-5 py-2.5">
            Browse papers
          </Link>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {done.map((r) => {
            const accuracy = r.attempted ? Math.round(((r.score ?? 0) / r.attempted) * 100) : 0;
            return (
              <li key={r.id} className="bg-surface border border-line rounded-2xl p-5">
                <div className="flex flex-wrap gap-3 items-baseline">
                  <span className="font-semibold">{r.papers?.title ?? (r.topic_sets ? `Topic-wise: ${r.topic_sets.title}` : 'Paper')}</span>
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
