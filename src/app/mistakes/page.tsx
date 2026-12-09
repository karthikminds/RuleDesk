import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { navFlags } from '@/lib/navFlags';
import AutoSubmitSelect from '@/components/AutoSubmit';
import SaveQuestionButton from '@/components/SaveQuestionButton';
import StudentNav from '@/components/StudentNav';
import { revisionHref, shortDate, type StudyQuestion } from '@/lib/study';
import LearnedButton from './LearnedButton';

export const metadata = { title: 'Mistake notebook' };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const PAGE_SIZE = 20;
const LETTERS = ['A', 'B', 'C', 'D'] as const;

type Filters = {
  counts: { wrong: number; skipped: number; learned: number; saved: number };
  topics: { code: string; name: string; n: number }[];
  papers: { id: string; title: string; code: string; n: number }[];
};

const TABS = [
  { key: 'wrong', view: 'open', kind: 'wrong', label: 'To revise', count: 'wrong' },
  { key: 'skipped', view: 'open', kind: 'skipped', label: 'Skipped', count: 'skipped' },
  { key: 'learned', view: 'learned', kind: 'all', label: 'Learned', count: 'learned' },
  { key: 'saved', view: 'saved', kind: 'all', label: 'Saved', count: 'saved' },
] as const;

export default async function MistakesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const tabKey = one(sp.view) ?? 'wrong';
  const tab = TABS.find((t) => t.key === tabKey) ?? TABS[0];
  const topic = one(sp.topic) || null;
  const paper = one(sp.paper) || null;
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/mistakes');
  const discuss = (await navFlags()).discussions;

  const validPaper = paper && /^[0-9a-f-]{36}$/i.test(paper) ? paper : null;
  const [{ data: rows }, { data: f }] = await Promise.all([
    supabase.rpc('my_questions', {
      p_view: tab.view, p_kind: tab.kind, p_topic: topic, p_paper: validPaper,
      p_limit: PAGE_SIZE, p_offset: (page - 1) * PAGE_SIZE,
    }),
    supabase.rpc('my_question_filters', { p_view: tab.view, p_kind: tab.kind }),
  ]);

  const items = (rows ?? []) as StudyQuestion[];
  const filters = (f ?? { counts: { wrong: 0, skipped: 0, learned: 0, saved: 0 }, topics: [], papers: [] }) as Filters;
  const total = items[0]?.total_count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (over: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const merged = { view: tab.key, topic, paper: validPaper, page: 1, ...over };
    for (const [k, v] of Object.entries(merged)) {
      if (v != null && v !== '' && !(k === 'page' && v === 1) && !(k === 'view' && v === 'wrong')) p.set(k, String(v));
    }
    const s = p.toString();
    return s ? `/mistakes?${s}` : '/mistakes';
  };

  const reviseMode = tab.key === 'saved' ? 'saved' : 'mistakes';
  const canRevise = (tab.key === 'wrong' || tab.key === 'skipped' || tab.key === 'saved') && total > 0;

  return (
    <>
      <StudentNav />
      <div className="mx-auto max-w-4xl px-4 py-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl">Mistake notebook</h1>
            <p className="mt-1 text-muted text-sm max-w-xl">
              Every question you got wrong or skipped, with the right answer and the rule behind it.
              Get it right in a revision test, or mark it learned, and it moves out.
            </p>
          </div>
          {canRevise && (
            <Link href={revisionHref(reviseMode, { topic, count: Math.min(20, Math.max(5, total)) })} className="btn btn-primary">
              Revise {topic ? 'this topic' : 'these'} now
            </Link>
          )}
        </div>

        <div className="mt-5 flex gap-2 overflow-x-auto" role="tablist">
          {TABS.map((t) => (
            <Link key={t.key} href={href({ view: t.key, topic: null, paper: null })} role="tab"
              aria-selected={t.key === tab.key}
              className={`chip ${t.key === tab.key ? 'on' : ''}`}>
              {t.label}<span className="tabular-nums opacity-80">{filters.counts[t.count]}</span>
            </Link>
          ))}
        </div>

        {(filters.topics.length > 1 || filters.papers.length > 1 || topic || validPaper) && (
          <form action="/mistakes" className="mt-4 grid gap-2 sm:grid-cols-2 text-sm">
            {tab.key !== 'wrong' && <input type="hidden" name="view" value={tab.key} />}
            <label className="block">
              <span className="sr-only">Topic</span>
              <AutoSubmitSelect name="topic" defaultValue={topic ?? ''}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2">
                <option value="">All topics</option>
                {filters.topics.map((t) => <option key={t.code} value={t.code}>{t.name} ({t.n})</option>)}
              </AutoSubmitSelect>
            </label>
            <label className="block">
              <span className="sr-only">Paper</span>
              <AutoSubmitSelect name="paper" defaultValue={validPaper ?? ''}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2">
                <option value="">All papers</option>
                {filters.papers.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.title} ({p.n})</option>)}
              </AutoSubmitSelect>
            </label>
            <noscript><button className="btn btn-outline btn-sm">Apply</button></noscript>
          </form>
        )}

        {items.length === 0 ? (
          <div className="mt-6 card p-6 text-center">
            <p className="text-muted">
              {tab.key === 'wrong' && (filters.counts.learned > 0 ? 'Nothing left to revise here. Every mistake is cleared.' : 'No mistakes yet. Take a practice test and any question you get wrong lands here.')}
              {tab.key === 'skipped' && 'No skipped questions.'}
              {tab.key === 'learned' && 'Questions you clear or mark as learned show up here.'}
              {tab.key === 'saved' && 'Save any question from your test results or this notebook to keep it here with your own note.'}
            </p>
            <Link href="/papers" className="btn btn-primary mt-4">Browse papers</Link>
          </div>
        ) : (
          <>
            <p className="mt-5 text-sm text-muted">{total} {total === 1 ? 'question' : 'questions'}</p>
            <ol className="mt-2 space-y-3">
              {items.map((q) => {
                const opts = LETTERS
                  .map((l) => [l, { A: q.option_a, B: q.option_b, C: q.option_c, D: q.option_d }[l]] as const)
                  .filter(([, t]) => Boolean(t));
                const wrongNow = q.chosen && q.chosen !== q.correct;
                return (
                  <li key={q.question_id} className="card p-4 sm:p-5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {q.topic_name && <span className="tag tag-brand">{q.topic_name}</span>}
                      {tab.key !== 'saved' && tab.key !== 'learned' && (q.chosen ? <span className="tag tag-bad">Wrong</span> : <span className="tag tag-muted">Skipped</span>)}
                      {tab.key === 'learned' && <span className="tag tag-ok">{q.learned ? 'Marked learned' : 'Got it right later'}</span>}
                      {q.times_wrong > 1 && <span className="tag tag-warn">Wrong {q.times_wrong} times</span>}
                      <span className="ml-auto text-muted">Last seen {shortDate(q.last_answered)}</span>
                    </div>
                    <h2 className="mt-2 font-sans text-[0.95rem] font-medium leading-relaxed">{q.question}</h2>
                    <div className="mt-3 space-y-2 text-sm">
                      {opts.length > 0 ? opts.map(([l, t]) => (
                        <div key={l} className={`opt ${l === q.correct ? 'ok' : (l === q.chosen && wrongNow) ? 'bad' : ''}`}>
                          <span className="opt-l" aria-hidden>{l}</span>
                          <span className="flex-1">{t}</span>
                          {l === q.correct && <span className="text-xs font-semibold text-ok">Correct</span>}
                          {l === q.chosen && wrongNow && <span className="text-xs font-semibold text-bad">Your last answer</span>}
                        </div>
                      )) : <p>Correct: <strong>{q.correct}</strong></p>}
                    </div>
                    {q.explanation && <p className="mt-3 text-sm text-ink-2">{q.explanation}</p>}
                    {q.locked ? (
                      <p className="mt-3 rounded-lg border border-dashed border-brand-line bg-brand-soft px-3 py-2 text-sm text-ink-2">
                        Rule position is part of RuleDesk Pass. <Link href="/pass" className="text-brand font-semibold">See plans</Link>
                      </p>
                    ) : (q.rule_citation || q.rule_notes) && (
                      <div className="rulebox mt-3 text-sm space-y-1.5">
                        {q.rule_citation && <p><span className="font-semibold">Rule position:</span> {q.rule_citation}</p>}
                        {q.rule_notes && (
                          <ul className="list-disc pl-5 text-ink-2 space-y-0.5">
                            {q.rule_notes.split('\n').map((n) => n.replace(/^[*•]\s*/, '').trim()).filter(Boolean)
                              .map((n, i) => <li key={i}>{n}</li>)}
                          </ul>
                        )}
                      </div>
                    )}
                    <p className="mt-3 text-xs text-muted">
                      <span className="code">{q.paper_code}</span> Q{q.q_no} ·{' '}
                      <Link href={`/paper/${q.paper_slug}`} className="text-brand">{q.paper_title}</Link>
                      {discuss && (
                        <>
                          {' · '}
                          <Link href={`/discuss?q=${q.question_id}`} className="text-brand font-semibold">Discuss</Link>
                        </>
                      )}
                    </p>
                    <div className="mt-3 border-t border-line pt-3 flex flex-wrap items-start gap-2">
                      {tab.key !== 'saved' && (
                        <LearnedButton questionId={q.question_id} learned={tab.key === 'learned' && q.learned} />
                      )}
                      <div className="flex-1 min-w-[14rem]">
                        <SaveQuestionButton questionId={q.question_id} initialSaved={q.saved} initialNote={q.note} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {pages > 1 && (
              <nav className="mt-5 flex items-center justify-between text-sm" aria-label="Pages">
                {page > 1 ? <Link href={href({ page: page - 1 })} className="btn btn-outline btn-sm">Previous</Link> : <span />}
                <span className="text-muted">Page {page} of {pages}</span>
                {page < pages ? <Link href={href({ page: page + 1 })} className="btn btn-outline btn-sm">Next</Link> : <span />}
              </nav>
            )}
          </>
        )}
      </div>
    </>
  );
}
