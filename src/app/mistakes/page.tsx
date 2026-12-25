import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { navFlags } from '@/lib/navFlags';
import AutoSubmitSelect from '@/components/AutoSubmit';
import Pager from '@/components/Pager';
import QuestionList, { type ListQuestion } from '@/components/QuestionList';
import StudentNav from '@/components/StudentNav';
import { publishedPapers } from '@/lib/papersBySlug';
import { postLabel } from '@/lib/paperList';
import { shortName } from '@/lib/shortName';
import { revisionHref, ruleNotes, shortDate, type StudyQuestion } from '@/lib/study';

export const metadata = { title: 'Mistakes' };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const PAGE_SIZE = 20;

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
  const [{ data: rows, error }, { data: f }, { bySlug, byCode }] = await Promise.all([
    supabase.rpc('my_questions', {
      p_view: tab.view, p_kind: tab.kind, p_topic: topic, p_paper: validPaper,
      p_limit: PAGE_SIZE, p_offset: (page - 1) * PAGE_SIZE,
    }),
    supabase.rpc('my_question_filters', { p_view: tab.view, p_kind: tab.kind }),
    publishedPapers(),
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

  // The last question of a page may just have been learned.
  if (!error && items.length === 0 && page > 1) redirect(href({}));

  const reviseMode = tab.key === 'saved' ? 'saved' : 'mistakes';
  const canRevise = (tab.key === 'wrong' || tab.key === 'skipped' || tab.key === 'saved') && total > 0;
  const filtered = Boolean(topic || validPaper);

  const paperName = (code: string, title: string) => {
    const p = byCode.get(code);
    return p ? `${shortName(p.org)}: ${postLabel(p.post)} ${p.year}` : code === 'RD-HOLD' ? 'Being corrected' : title;
  };
  const list: ListQuestion[] = items.map((q) => {
    const p = bySlug.get(q.paper_slug);
    const held = q.paper_code === 'RD-HOLD';
    const chapter = /^RD-MCQ-CH/.test(q.paper_code);
    const topicName = q.topic_name ?? '';
    const times = q.times_wrong > 1 ? `wrong ${q.times_wrong} times` : '';
    const state = tab.key === 'learned' ? (q.learned ? 'marked learned' : 'got it right later') : times;
    const meta = [topicName, state, `last seen ${shortDate(q.last_answered)}`].filter(Boolean).join(', ');
    return {
      id: q.question_id, box: p ? shortName(p.org) : chapter ? 'Chapter' : held ? 'Held' : 'Paper',
      sub: topicName, subPhone: tab.key === 'wrong' && times ? [`${times[0].toUpperCase()}${times.slice(1)}`, topicName].filter(Boolean).join(', ') : topicName,
      end: shortDate(q.last_answered), endTone: '',
      question: q.question, options: [q.option_a, q.option_b, q.option_c, q.option_d], chosen: q.chosen, correct: q.correct,
      explanation: q.explanation, rule: q.rule_citation, notes: ruleNotes(q.rule_notes), similar: null, locked: q.locked,
      meta: meta[0].toUpperCase() + meta.slice(1),
      source: held ? { label: 'This question is being corrected', href: null }
        : { label: `${p ? `${p.org}: ${postLabel(p.post)} ${p.year}` : q.paper_title}, Q${q.q_no}`, href: `/paper/${q.paper_slug}` },
      learned: tab.key === 'saved' ? null : tab.key === 'learned' && q.learned,
      saved: q.saved, note: q.note,
    };
  });

  const revise = canRevise && (
    <Link href={revisionHref(reviseMode, { topic, count: Math.min(20, Math.max(5, total)) })} className="btn btn-primary">
      {topic ? 'Revise this topic' : validPaper ? 'Revise now' : `Revise ${Math.min(20, total)} now`}
    </Link>
  );

  return (
    <>
      <StudentNav />
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-3.5 sm:px-6 pt-3.5 pb-3 sm:pt-4 sm:pb-3.5">
          <div className="min-w-0">
            <h1 className="text-[1.375rem] sm:text-[1.625rem] leading-tight">Mistakes</h1>
            <p className="mt-0.5 text-sm text-muted">
              Press a question to see the answer and the rule.
              <span className="max-sm:hidden"> Get it right in a revision test, or mark it learned, and it moves out.</span>
            </p>
          </div>
          <div className="shrink-0 max-sm:hidden">{revise}</div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-3.5 sm:px-6 pb-7">
        <div className="st-tools">
          <div className="st-chips" role="tablist">
            {TABS.map((t) => (
              <Link key={t.key} href={href({ view: t.key, topic: null, paper: null })} role="tab" scroll={false}
                aria-selected={t.key === tab.key} className={`chip ${t.key === tab.key ? 'on' : ''}`}>
                {t.label}<span className="tabular-nums opacity-80">{filters.counts[t.count]}</span>
              </Link>
            ))}
          </div>
          {(filters.topics.length > 1 || filters.papers.length > 1 || filtered) && (
            <form action="/mistakes" className="fl st-filters">
              {tab.key !== 'wrong' && <input type="hidden" name="view" value={tab.key} />}
              <span className="fl-select">
                <AutoSubmitSelect name="topic" defaultValue={topic ?? ''} aria-label="Topic" data-on={topic ? '' : undefined}>
                  <option value="">All topics</option>
                  {filters.topics.map((t) => <option key={t.code} value={t.code}>{t.name} ({t.n})</option>)}
                </AutoSubmitSelect>
              </span>
              <span className="fl-select">
                <AutoSubmitSelect name="paper" defaultValue={validPaper ?? ''} aria-label="Paper" data-on={validPaper ? '' : undefined}>
                  <option value="">All papers</option>
                  {filters.papers.map((p) => <option key={p.id} value={p.id}>{paperName(p.code, p.title)} ({p.n})</option>)}
                </AutoSubmitSelect>
              </span>
              <noscript><button className="btn btn-outline btn-sm">Apply</button></noscript>
            </form>
          )}
          {revise && <div className="grid w-full sm:hidden">{revise}</div>}
        </div>

        {error ? (
          <p className="card p-8 text-center text-sm text-bad">Could not load your questions. Please refresh the page.</p>
        ) : list.length === 0 ? (
          <div className="card p-8 text-center text-sm text-muted">
            <p className="text-base font-semibold text-ink">{filtered ? 'No question matches this' : {
              wrong: filters.counts.learned > 0 ? 'Nothing left to revise' : 'No mistakes yet',
              skipped: 'No skipped questions', learned: 'Nothing learned yet', saved: 'No saved questions',
            }[tab.key]}</p>
            <p>{filtered ? 'Try another topic or paper.' : {
              wrong: filters.counts.learned > 0 ? 'Every mistake is cleared.' : 'Questions you get wrong in any test come here.',
              skipped: 'Questions you leave out in a test come here.',
              learned: 'Questions you clear or mark as learned come here.',
              saved: 'Press Save on any question to keep it here with your own note.',
            }[tab.key]}</p>
            {filtered
              ? <Link href={href({ topic: null, paper: null })} className="btn btn-outline mt-4">Clear filters</Link>
              : <Link href="/papers" className="btn btn-primary mt-4">Browse papers</Link>}
          </div>
        ) : (
          <QuestionList key={href({ page })} questions={list} discuss={discuss}>
            <Pager page={page} pages={pages} href={(n) => href({ page: n })} />
          </QuestionList>
        )}
      </div>
    </>
  );
}
