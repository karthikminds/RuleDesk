import Link from 'next/link';
import FilterForm from '@/components/FilterForm';
import Pager from '@/components/Pager';
import PaperGrid from '@/components/PaperGrid';
import PaperRow from '@/components/PaperRow';
import { QuestionHits, WrittenHits } from '@/components/SearchHits';
import VacancyRows from '@/components/VacancyRows';
import { conceptsData } from '@/lib/conceptsData';
import { navFlags } from '@/lib/navFlags';
import { groupPapers, loadPapers, searchPapersMore, type PaperItem } from '@/lib/paperList';
import { anonClient, publicCached } from '@/lib/publicCache';
import { findQuestions, findWritten } from '@/lib/questionSearch';
import { logSearch } from '@/lib/searchLog';
import { searchAny, searchWords } from '@/lib/searchWords';
import { createClient } from '@/lib/supabase/server';
import { findTests, type TestItem } from '@/lib/testSearch';
import { todayIST } from '@/lib/vacancies';
import { BUCKETS, vacancyItems, type Bucket, type VacancyItem } from '@/lib/vacancyList';

// Results are not for search engines; the papers and vacancies they lead to are.
export const metadata = { title: 'Search', robots: { index: false, follow: true }, alternates: { canonical: '/search' } };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

const SUGGESTIONS = ['NIT', 'Stenographer', 'Junior Assistant', 'Disability', 'Casual leave', 'GFR', 'Pension', 'RTI'];

type Kind = 'papers' | 'vacancies' | 'tests' | 'questions' | 'written';
const KINDS: [Kind, string][] = [
  ['questions', 'Questions'], ['papers', 'Question papers'], ['vacancies', 'Vacancies'],
  ['tests', 'Tests and chapters'], ['written', 'Written questions'],
];
/** Entries to a page of one kind, and how many of each the first view shows. */
const PAGE: Record<Kind, number> = { questions: 20, papers: 45, vacancies: 20, tests: 60, written: 20 };
const FIRST: Record<Kind, number> = { questions: 6, papers: 9, vacancies: 5, tests: 6, written: 4 };

const fmt = (n: number) => n.toLocaleString('en-IN');

function Vacancies({ list }: { list: VacancyItem[] }) {
  const groups = (Object.keys(BUCKETS) as Bucket[])
    .map((b) => ({ title: BUCKETS[b], rows: list.filter((v) => v.bucket === b) }))
    .filter((g) => g.rows.length > 0);
  return <VacancyRows groups={groups} />;
}

function Tests({ list }: { list: TestItem[] }) {
  return (
    <div className="fs-tests">
      {list.map((t) => (
        <Link key={t.key} href={t.href} prefetch={false} className="card">
          <span className="min-w-0 flex-1"><b>{t.title}</b><small>{t.sub}</small></span>
          <span className="tag tag-brand">{t.kind}</span>
        </Link>
      ))}
    </div>
  );
}

/**
 * The one search of the whole site (Karthik, Jan 1 2027): a word, an
 * organisation or a post brings every question, paper, vacancy and test that
 * has it. Questions are found in the database (search_questions); the other
 * lists are the ones their own pages already keep.
 */
export default async function SearchPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const typed = one(sp.q).replace(/\s+/g, ' ').trim().slice(0, 80);
  const q = searchWords(typed).length ? typed : ''; // only marks ("?") are no search
  const kind = KINDS.find(([k]) => k === one(sp.in))?.[0] ?? null;
  const all = one(sp.all) === '1';
  const page = Math.min(Math.max(1, Math.floor(Number(one(sp.page))) || 1), 10_000);

  const top = (children?: React.ReactNode) => (
    <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
      <div className="mx-auto max-w-7xl px-3.5 sm:px-6 pt-3.5 pb-3 sm:pt-[1.125rem] sm:pb-4">
        <h1 className="text-[1.4375rem] sm:text-[1.75rem] leading-tight">Search RuleDesk</h1>
        <FilterForm action="/search" className="fl-s" focus={!q} values={{ q }}
          placeholder="A word, an organisation or a post" />
        {children}
      </div>
    </div>
  );

  if (!q) {
    return (
      <>
        {top()}
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 py-5">
          <p className="text-sm text-muted">
            One search finds the questions, question papers, vacancies and tests that have your words. Try one of these:
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => <Link key={s} href={`/search?q=${encodeURIComponent(s)}`} className="chip !text-sm">{s}</Link>)}
          </div>
        </div>
      </>
    );
  }

  const db = await createClient();
  /** Rows to read of a kind: a few of each at first, one page of the chosen kind, none of the others (only their count). */
  const rows = (k: Kind) => (kind === null ? FIRST[k] : kind === k ? PAGE[k] : 0);
  const skip = (k: Kind) => (kind === k ? (page - 1) * PAGE[k] : 0);
  const [questions, written, papers, concepts, flags] = await Promise.all([
    findQuestions(db, q, rows('questions'), skip('questions')),
    findWritten(db, q, rows('written'), skip('written')),
    publicCached('papers-list', () => loadPapers(anonClient())).catch(() => loadPapers(db)).catch(() => null as PaperItem[] | null),
    conceptsData(db).catch(() => null),
    navFlags(),
  ]);
  const { found, more } = searchPapersMore(papers ?? [], q);
  const paperHits = all ? [...found, ...more] : found;
  const entries = groupPapers(paperHits);
  const jobs = searchAny(vacancyItems(todayIST()), (v) => v.text, q);
  const tests = concepts ? findTests(concepts, q, { topics: flags.topicTests, mocks: flags.customTests }) : [];

  const total: Record<Kind, number> = {
    questions: questions?.total ?? 0, papers: paperHits.length, vacancies: jobs.length, tests: tests.length, written: written?.total ?? 0,
  };
  const sum = Object.values(total).reduce((a, b) => a + b, 0);
  const failed = !questions || !written || !papers || !concepts;
  if (page === 1 && !kind && !failed) logSearch('search', q, sum);

  const href = (k: Kind | null, p = 1, every = all && k === 'papers') => `/search?${new URLSearchParams(
    Object.entries({ q, in: k ?? '', all: every ? '1' : '', page: p > 1 ? String(p) : '' }).filter(([, v]) => v),
  )}`;
  const pager = (k: Kind, count: number) => (
    <Pager page={page} pages={Math.ceil(count / PAGE[k])} href={(p) => href(k, p)} />
  );
  const cut = <T,>(k: Kind, list: T[]) => (kind === k ? list.slice(skip(k), skip(k) + PAGE[k]) : list.slice(0, FIRST[k]));

  // A name of an organisation or a post brings its papers first; any other word, its questions.
  const order: Kind[] = total.papers > 0
    ? ['papers', 'vacancies', 'tests', 'questions', 'written']
    : ['questions', 'vacancies', 'tests', 'written', 'papers'];
  const shown = order.filter((k) => (kind ? k === kind : total[k] > 0));
  const name = (k: Kind) => KINDS.find(([x]) => x === k)![1];

  const body: Record<Kind, () => React.ReactNode> = {
    questions: () => questions && (
      <QuestionHits hits={questions.rows} q={q} loose={questions.loose} discuss={flags.discussions} />
    ),
    written: () => written && <WrittenHits hits={written.rows} q={q} loose={written.loose} />,
    papers: () => (
      <PaperGrid key={href('papers', page)} count={cut('papers', entries).length}>
        {cut('papers', entries).map((g) => <div key={g.papers[0].code}><PaperRow group={g} openAccess={flags.openAccess} /></div>)}
      </PaperGrid>
    ),
    vacancies: () => <Vacancies list={cut('vacancies', jobs)} />,
    tests: () => <Tests list={cut('tests', tests)} />,
  };
  const pagesOf: Record<Kind, number> = { ...total, papers: entries.length };

  return (
    <>
      {top(sum > 0 && (
        <nav className="fs-kinds" aria-label="Kinds of results">
          <Link href={href(null)} aria-current={kind ? undefined : 'page'} className={`chip ${kind ? '' : 'on'}`}>All</Link>
          {KINDS.filter(([k]) => total[k] > 0 || k === kind).map(([k, label]) => (
            <Link key={k} href={href(k)} aria-current={kind === k ? 'page' : undefined} className={`chip ${kind === k ? 'on' : ''}`}>
              {label} <b>{fmt(total[k])}</b>
            </Link>
          ))}
        </nav>
      ))}

      <div className="mx-auto max-w-7xl px-3.5 sm:px-6 pb-4">
        {failed && (
          <p role="alert" className="card mt-4 p-4 text-sm text-bad">
            Part of the search did not finish. Please try again in a minute.
          </p>
        )}
        {questions?.loose && (kind === null || kind === 'questions') && (
          <p className="pt-4 text-sm text-muted">No question has the whole word “{q}”. These have words that begin with it.</p>
        )}
        {!failed && sum === 0 && (
          <div className="card mt-5 p-8 text-center text-sm text-muted">
            <p className="text-base font-semibold text-ink">Nothing found for “{q}”</p>
            <p className="mt-1">Check the spelling, or try fewer words.</p>
          </div>
        )}
        {kind && sum > 0 && total[kind] === 0 && (
          <div className="card mt-5 p-8 text-center text-sm text-muted">
            <p className="text-base font-semibold text-ink">Nothing of this kind for “{q}”</p>
            <p className="mt-1"><Link href={href(null)} className="font-semibold text-brand hover:underline">See everything found</Link></p>
          </div>
        )}

        {shown.filter((k) => total[k] > 0).map((k) => (
          <section key={k} className="fs-part" aria-labelledby={`f-${k}`}>
            <div className="fs-head">
              <h2 id={`f-${k}`}>{name(k)} <b>{fmt(total[k])}</b></h2>
              {!kind && pagesOf[k] > FIRST[k] && <Link href={href(k)}>See all {fmt(total[k])}</Link>}
            </div>
            {body[k]()}
            {k === 'papers' && more.length > 0 && (kind ? page === Math.max(1, Math.ceil(entries.length / PAGE.papers)) : true) && (
              <p className="pt-2 text-sm text-muted">
                {all ? <>All papers with these words, together or not. <Link href={href('papers', 1, false)} className="font-semibold text-brand hover:underline">Only “{q}”</Link></>
                  : <Link href={href('papers', 1, true)} className="font-semibold text-brand hover:underline">{fmt(more.length)} more {more.length === 1 ? 'paper has' : 'papers have'} these words, but not together</Link>}
              </p>
            )}
            {kind && pager(k, pagesOf[k])}
          </section>
        ))}
      </div>
    </>
  );
}
