import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { navFlags } from '@/lib/navFlags';

export const metadata = { title: 'Concepts', alternates: { canonical: '/concepts' } };

// Starting points shown before anything is typed.
const SUGGESTIONS = ['FR 56', 'GFR 2017', 'Article 21A', 'Noting', 'CCS leave', 'LTC', 'RTI', 'Casual leave'];

type Hit = {
  question_id: string; paper_code: string; paper_slug: string;
  question: string; correct_text: string | null; explanation: string | null;
  topic_name: string | null; rule_citation: string | null;
  similar_example: string | null; locked: boolean;
};

type Chapter = {
  code: string; slug: string; title: string; question_count: number;
  topic_code: string | null; topic_name: string | null; topic_sort: number;
};

/** "RuleDesk Chapter Practice - Chapter 5: CCS (Leave) Rules" -> ["5", "CCS (Leave) Rules"]. */
function chapterLabel(title: string): [string, string] {
  const m = title.match(/Chapter\s+(\d+)\s*:\s*(.+)$/);
  return m ? [m[1], m[2].trim()] : ['', title];
}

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

  // Chapter practice, grouped by the concept most of each chapter's questions belong to.
  const { data: chapterRows } = await supabase.rpc('concept_chapters');
  const groups: { name: string; chapters: Chapter[]; questions: number }[] = [];
  for (const c of (chapterRows ?? []) as Chapter[]) {
    const name = c.topic_name ?? 'Other';
    let g = groups.find((x) => x.name === name);
    if (!g) { g = { name, chapters: [], questions: 0 }; groups.push(g); }
    g.chapters.push(c);
    g.questions += c.question_count ?? 0;
  }
  const chapterCount = groups.reduce((s, g) => s + g.chapters.length, 0);
  const fmt = (v: number) => v.toLocaleString('en-IN');

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl sm:text-3xl">Concepts</h1>
      <p className="text-muted mt-1">
        Practise chapter by chapter under each concept, or search every loaded question by concept, rule or wording.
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

      {!q && chapterCount > 0 && (
        <section className="mt-8" aria-labelledby="chapters">
          <h2 id="chapters" className="text-xl">Practise chapter by chapter</h2>
          <p className="text-sm text-muted mt-1">
            {fmt(chapterCount)} chapters, grouped by concept. Open a chapter to start its practice test.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {groups.map((g) => (
              <div key={g.name} className="card p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-semibold">{g.name}</h3>
                  <span className="text-xs text-muted whitespace-nowrap">{fmt(g.questions)} questions</span>
                </div>
                <ul className="mt-2 divide-y divide-line">
                  {g.chapters.map((c) => {
                    const [no, name] = chapterLabel(c.title);
                    return (
                      <li key={c.code}>
                        <Link href={`/paper/${c.slug}`} className="flex items-center gap-3 py-2 text-sm hover:text-brand">
                          {no && <span className="chip !text-xs shrink-0">Ch {no}</span>}
                          <span className="flex-1">{name}</span>
                          <span className="text-xs text-muted whitespace-nowrap">{fmt(c.question_count ?? 0)} Qs →</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {q && chapterCount > 0 && (
        <p className="mt-4 text-sm">
          <Link href="/concepts" className="text-brand font-semibold">← All chapters by concept</Link>
        </p>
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
