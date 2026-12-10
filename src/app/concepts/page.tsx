import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { navFlags } from '@/lib/navFlags';

export const metadata = { title: 'Concept search', alternates: { canonical: '/concepts' } };

// Starting points shown before anything is typed.
const SUGGESTIONS = ['FR 56', 'GFR 2017', 'Article 21A', 'Noting', 'CCS leave', 'LTC', 'RTI', 'Casual leave'];

type Hit = {
  question_id: string; paper_code: string; paper_slug: string;
  question: string; correct_text: string | null; explanation: string | null;
  topic_name: string | null; rule_citation: string | null;
  similar_example: string | null; locked: boolean;
};

export default async function ConceptsPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const raw = sp.q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';

  const supabase = await createClient();
  let hits: Hit[] = [];
  let error: string | null = null;

  if (q) {
    const { data, error: e } = await supabase.rpc('search_concepts', { p_query: q, p_limit: 30 });
    if (e) error = e.message;
    hits = (data ?? []) as Hit[];
  }
  const discuss = hits.length > 0 && (await navFlags()).discussions;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl sm:text-3xl">Concept search</h1>
      <p className="text-muted mt-1">
        Search every loaded question by concept, rule or wording.
      </p>

      <form className="mt-4 flex gap-2">
        <input
          name="q" type="search" defaultValue={q}
          placeholder="Try noting, Article 21A, FR 56 or time and work"
          className="flex-1 rounded-lg border border-line px-4 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
        />
        <button className="btn btn-primary">Search</button>
      </form>

      {!q && (
        <div className="mt-5">
          <p className="text-sm text-muted">Try one of these:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <Link key={s} href={`/concepts?q=${encodeURIComponent(s)}`} className="chip !text-sm">{s}</Link>
            ))}
          </div>
        </div>
      )}

      {error && <p className="mt-6 text-sm text-bad">{error}</p>}

      {q && !error && (
        <p className="mt-5 text-sm text-muted">
          {hits.length} {hits.length === 1 ? 'match' : 'matches'} for “{q}”
        </p>
      )}

      <div className="mt-4 space-y-3">
        {hits.map((h) => (
          <article key={h.question_id} className="card p-5">
            {h.topic_name && (
              <span className="chip !text-xs">{h.topic_name}</span>
            )}
            <h2 className="font-semibold mt-2">{h.question}</h2>
            {h.correct_text && (
              <p className="mt-2 text-sm">
                Answer: <strong className="text-ok">{h.correct_text}</strong>
              </p>
            )}
            {h.explanation && <p className="mt-1 text-sm text-muted">{h.explanation}</p>}

            {h.locked ? (
              <p className="mt-3 text-sm text-muted">
                Rule position and a similar example are part of RuleDesk Pass.{' '}
                <Link href="/pass" className="text-brand font-semibold">See plans</Link>
              </p>
            ) : (
              <div className="mt-3 text-sm space-y-1">
                {h.rule_citation && <p><strong>Rule position:</strong> {h.rule_citation}</p>}
                {h.similar_example && <p><strong>Similar example:</strong> {h.similar_example}</p>}
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold">
              <Link href={`/paper/${h.paper_slug}`} className="text-brand">
                From paper {h.paper_code} →
              </Link>
              {discuss && (
                <Link href={`/discuss?q=${h.question_id}`} className="text-brand">Discuss this question</Link>
              )}
            </div>
          </article>
        ))}
      </div>

      {q && !error && hits.length === 0 && (
        <p className="mt-6 text-muted">
          Nothing matched. Try a shorter phrase, such as “noting” or “FR”.
        </p>
      )}
    </div>
  );
}
