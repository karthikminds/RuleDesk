import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Concept search' };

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

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold">Concept search</h1>
      <p className="text-muted mt-1">
        Search every loaded question by concept, rule or wording.
      </p>

      <form className="mt-4 flex gap-2">
        <input
          name="q" type="search" defaultValue={q}
          placeholder="Try noting, Article 21A, FR 56 or time and work"
          className="flex-1 rounded-xl border border-line px-4 py-2.5 bg-surface"
        />
        <button className="rounded-xl bg-brand text-white font-semibold px-5">Search</button>
      </form>

      {error && <p className="mt-6 text-sm text-bad">{error}</p>}

      {q && !error && (
        <p className="mt-5 text-sm text-muted">
          {hits.length} {hits.length === 1 ? 'match' : 'matches'} for “{q}”
        </p>
      )}

      <div className="mt-4 space-y-3">
        {hits.map((h) => (
          <article key={h.question_id} className="bg-surface border border-line rounded-2xl p-5">
            {h.topic_name && (
              <span className="rounded-full border border-line px-3 py-1 text-xs">{h.topic_name}</span>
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

            <Link href={`/paper/${h.paper_slug}`} className="inline-block mt-3 text-sm text-brand font-semibold">
              From paper {h.paper_code} →
            </Link>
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

// Reads the session cookie and live data, so it renders per request.
export const instant = false;
