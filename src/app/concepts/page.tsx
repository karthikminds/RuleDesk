import { logSearch } from '@/lib/searchLog';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { navFlags } from '@/lib/navFlags';
import TopicTabs from '@/components/TopicTabs';
import TopicTestSections from '@/components/TopicTestSections';
import { chapterLabel, type Chapter, type ChapterGroup } from '@/lib/chapters';
import type { SupabaseClient } from '@supabase/supabase-js';
import { currentUser } from '@/lib/currentUser';
import { anonClient, publicCached } from '@/lib/publicCache';
import { questionText } from '@/lib/questionText';
import {
  type TopicSet,
} from '@/lib/topicTests';

export const metadata = { title: 'Topics & concepts', alternates: { canonical: '/concepts' } };

// Starting points shown before anything is typed.
const SUGGESTIONS = ['FR 56', 'GFR 2017', 'Article 21A', 'Noting', 'CCS leave', 'LTC', 'RTI', 'Casual leave'];

type Hit = {
  question_id: string; paper_code: string; paper_slug: string;
  question: string; correct_text: string | null; explanation: string | null;
  topic_name: string | null; rule_citation: string | null;
  similar_example: string | null; locked: boolean;
};


type ConceptsData = {
  chapters: Chapter[]; sets: TopicSet[]; counts: [string, number][];
  live: boolean; questions: number; minutes: number;
};

async function loadConcepts(db: SupabaseClient, strict: boolean): Promise<ConceptsData> {
  const check = <T,>(r: { data: unknown; error: unknown }, empty: T): T => {
    if (r.error && strict) throw r.error;
    return r.error ? empty : (r.data as T | null) ?? empty;
  };
  const [chapters, sets, counts, config] = await Promise.all([
    db.rpc('concept_chapters').then((r) => check<Chapter[]>(r, [])),
    db.from('topic_sets').select('code,slug,title,description,sort_order,topic_codes').order('sort_order')
      .then((r) => check<TopicSet[]>(r, [])),
    db.rpc('topic_set_counts').then((r) => check<{ code: string; questions: number }[]>(r, [])),
    db.rpc('topic_test_config').then((r) => check<unknown>(r, null)),
  ]);
  const row = (Array.isArray(config) ? config[0] : config) as { live?: boolean; questions?: number; minutes?: number } | null;
  return {
    chapters, sets,
    counts: counts.map((c) => [c.code, Number(c.questions)] as [string, number]),
    live: Boolean(row?.live),
    questions: Number(row?.questions ?? 25) || 25,
    minutes: Number(row?.minutes ?? 25) || 25,
  };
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

  // Everything starts at once. Chapters and topic sets are the same for every
  // visitor, so they come from a copy kept for a minute (see publicCache).
  const [search, flags, data, user] = await Promise.all([
    q ? supabase.rpc('search_concepts', { p_query: q, p_limit: 30 }) : null,
    navFlags(),
    publicCached('concepts', () => loadConcepts(anonClient(), true)).catch(() => loadConcepts(supabase, false)),
    currentUser(),
  ]);
  if (search) {
    if (search.error) {
      console.error('concept search:', search.error.message);
      error = 'The search did not finish. Please try again, or use fewer words.';
    }
    hits = (search.data ?? []) as Hit[];
    if (!search.error) logSearch('concepts', q, hits.length);
  }
  const discuss = hits.length > 0 && flags.discussions;

  // Chapter practice, grouped by the concept most of each chapter's questions belong to.
  const groups: ChapterGroup[] = [];
  for (const c of data.chapters) {
    const name = c.topic_name ?? 'Other';
    let g = groups.find((x) => x.name === name);
    if (!g) { g = { name, topic_code: c.topic_code, chapters: [], questions: 0 }; groups.push(g); }
    g.chapters.push(c);
    g.questions += c.question_count ?? 0;
  }
  const fmt = (v: number) => v.toLocaleString('en-IN');

  // Topic-wise tests, shown here only while their switch lets this visitor see them.
  const topicsVisible = !q && flags.topicTests;
  let topic: null | {
    sets: TopicSet[]; counts: Map<string, number>; live: boolean;
    questions: number; minutes: number; signedIn: boolean;
  } = null;
  if (topicsVisible) {
    topic = {
      sets: data.sets, counts: new Map(data.counts), live: data.live,
      questions: data.questions, minutes: data.minutes, signedIn: Boolean(user),
    };
  }

  // Each concept's chapters sit inside the topic test that covers that concept, so a subject
  // shows once. Concepts no topic test covers keep a section of their own below.
  const setChapters: Record<string, ChapterGroup[]> = {};
  const leftover: ChapterGroup[] = [];
  for (const g of groups) {
    const set = topic?.sets.find((s) => g.topic_code && (s.topic_codes ?? []).includes(g.topic_code));
    if (set) (setChapters[set.code] ??= []).push(g);
    else leftover.push(g);
  }
  const chapterCount = leftover.reduce((s, g) => s + g.chapters.length, 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      {topic && !topic.live && (
        <p className="mb-4 rounded-lg border border-brand-line bg-surface px-4 py-3 text-sm">
          Preview: only admins can see the topic-wise tests. They show for everyone once
          <code className="mx-1">topic_tests_live</code> is set to true.
        </p>
      )}
      {flags.mostAsked && <TopicTabs on="tests" />}
      <h1 className="text-2xl sm:text-3xl">Topics &amp; concepts</h1>
      <p className="text-muted mt-1 max-w-3xl">
        Topic-wise tests, chapter-by-chapter practice and concept search, all in one place.
      </p>

      <form className="mt-4 flex gap-2">
        <input
          name="q" type="search" defaultValue={q}
          placeholder="Try noting, Article 21A, FR 56 or time and work"
          className="flex-1 min-w-0 rounded-full border border-line px-4 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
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
          {(topic || chapterCount > 0) && (
            <nav className="mt-4 flex flex-wrap gap-2" aria-label="On this page">
              {topic && <a href="#rules" className="chip">Rules and administration</a>}
              {topic && <a href="#general" className="chip">General papers</a>}
              {topic && <a href="#technical" className="chip">Technical and domain</a>}
              {chapterCount > 0 && <a href="#chapters" className="chip">{topic ? 'More chapters' : 'Chapter practice'}</a>}
            </nav>
          )}
        </div>
      )}

      {topic && (
        <section id="topic-tests" className="mt-8 scroll-mt-24" aria-labelledby="topic-tests-h">
          <h2 id="topic-tests-h" className="text-xl">Topic tests and chapters</h2>
          <p className="text-sm text-muted mt-1 max-w-3xl">
            Each topic test draws {topic.questions} random questions on one subject from published papers.
            Choose Practice mode to see each answer as you go, or Exam mode for {topic.minutes} minutes on the clock.
            Where a topic has chapters, they are listed on its card for chapter-by-chapter practice, with the
            questions on that chapter that came in real exams.
          </p>
          <TopicTestSections
            sets={topic.sets} counts={topic.counts} chapters={setChapters}
            questions={topic.questions} minutes={topic.minutes} signedIn={topic.signedIn}
          />
        </section>
      )}

      {!q && chapterCount > 0 && (
        <section id="chapters" className="mt-10 scroll-mt-24" aria-labelledby="chapters-h">
          <h2 id="chapters-h" className="text-xl">{topic ? 'More chapters' : 'Practise chapter by chapter'}</h2>
          <p className="text-sm text-muted mt-1">
            {fmt(chapterCount)} chapters, grouped by concept. Open a chapter to start its practice test.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 items-start">
            {leftover.map((g) => (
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

      {q && (
        <p className="mt-4 text-sm">
          <Link href="/concepts" className="text-brand font-semibold">← Topic tests and chapters</Link>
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
            <h2 className="font-semibold mt-2 whitespace-pre-line">{questionText(h.question)}</h2>
            {h.correct_text && (
              <p className="mt-2 text-sm">
                Answer: <strong className="text-ok">{h.correct_text}</strong>
              </p>
            )}
            {h.explanation && <p className="mt-1 text-sm text-muted whitespace-pre-line">{h.explanation}</p>}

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
