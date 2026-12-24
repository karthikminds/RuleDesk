import { cache, Suspense } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import HomeCards from '@/components/HomeCards';
import HomeQuestion from '@/components/HomeQuestion';
import HomeLists from '@/components/HomeLists';
import { ShortBox, VacancyCells } from '@/components/ListRow';
import RecentPapers, { type RecentRow, type RecentTab } from '@/components/RecentPapers';
import { CHAPTER_CODE_LIKE } from '@/lib/chapters';
import { EXAM_MODELS } from '@/lib/customTests';
import { navFlags } from '@/lib/navFlags';
import { createClient } from '@/lib/supabase/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { currentUser } from '@/lib/currentUser';
import { anonClient, publicCached } from '@/lib/publicCache';
import { type TopicSet } from '@/lib/topicTests';
import { postLabel, yearOfSlug } from '@/lib/paperList';
import { vacancyItems } from '@/lib/vacancyList';
import { advertHref, CURRENT_ISSUE, statusOf, todayIST, type Advert } from '@/lib/vacancies';

export const metadata = { alternates: { canonical: '/' } };

type Hit = {
  question_id: string; paper_code: string; paper_slug: string;
  question: string; correct_text: string | null; explanation: string | null;
  topic_name: string | null; rule_citation: string | null; locked: boolean;
};

// The sample question on the home page rotates through these rule topics, one a day.
const SAMPLE_TERMS = ['FR 56', 'casual leave', 'noting', 'GFR', 'RTI', 'CCS conduct', 'LTC'];

// Posts in "Papers by post": the search word, and a shorter name for the small tiles.
const POSTS: [string, string][] = [
  ['Superintendent', 'Superintendent'],
  ['Technician', 'Technician'],
  ['Junior Assistant', 'Jr. Assistant'],
  ['Assistant Registrar', 'Asst. Registrar'],
  ['Section Officer', 'Section Officer'],
  ['Technical Assistant', 'Tech. Assistant'],
  ['Junior Secretariat Assistant', 'Jr. Secretariat Asst.'],
  ['Stenographer', 'Stenographer'],
];

// Tabs over "Recently added papers", by organisation.
const IIT_NIT = /^(IIT|NIT|IIT \(ISM\)|SVNIT|MANIT)\b/;
const RECENT_ROWS = 6;
// Adverts in the Employment News panel.
const NEWS_ROWS = 5;
// Organisations listed in the panel before "Show all".
const ORG_ROWS = 6;

// Topic sets featured on the home page, by code.
const FEATURED_SETS = ['TW-02', 'TW-01', 'TW-03', 'TW-06', 'TW-09', 'TW-10'];

// Rows in each of the two lists on top of the page (phones show the first 6, see .hl in globals.css).
const LIST_ROWS = 8;

const n = (v: number | null | undefined) => (v ?? 0).toLocaleString('en-IN');

type TopicConfig = { questions: number; minutes: number };
type HomeData = {
  paperRows: unknown[]; orgs: unknown[]; latest: unknown[]; postCounts: number[];
  setRows: TopicSet[]; setCounts: [string, number][]; topicConfig: TopicConfig;
};
type NewPaper = {
  id: string; code: string; slug: string; title: string | null; post: string | null;
  org_id: string; organisations: { name?: string } | null;
};
type Qotd = { hit: Hit | null; options: [string, string][] };


/** Everything on the home page that is the same for every visitor. */
async function loadHome(db: SupabaseClient, strict: boolean): Promise<HomeData> {
  const pick = <T,>(r: { data: unknown; error: unknown }, empty: T): T => {
    if (r.error && strict) throw r.error;
    return r.error ? empty : (r.data as T | null) ?? empty;
  };
  const [paperRows, orgs, latest, setRows, counts, config] = await Promise.all([
    db.from('papers').select('code,org_id,paper_type,question_count').eq('status', 'published').range(0, 9999)
      .then((r) => pick<unknown[]>(r, [])),
    db.from('organisations').select('id,slug,name').order('name').then((r) => pick<unknown[]>(r, [])),
    db.from('papers')
      .select('id,code,slug,title,post,org_id,paper_type,question_count,duration_min,organisations(name,slug)')
      .eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE)
      .order('created_at', { ascending: false }).order('code').range(0, 999)
      .then((r) => pick<unknown[]>(r, [])),
    db.from('topic_sets').select('code,slug,title,description,sort_order').order('sort_order')
      .then((r) => pick<TopicSet[]>(r, [])),
    db.rpc('topic_set_counts').then((r) => pick<{ code: string; questions: number }[]>(r, [])),
    db.rpc('topic_test_config').then((r) => pick<unknown>(r, null)),
  ]);
  return shapeHome(paperRows, orgs, latest, setRows, counts, config);
}

/** Turns the raw rows into what the page shows (shared by both ways of reading them). */
function shapeHome(
  paperRows: unknown[], orgs: unknown[], latest: unknown[], setRows: TopicSet[],
  counts: { code: string; questions: number }[], config: unknown,
): HomeData {
  const row = (Array.isArray(config) ? config[0] : config) as Partial<TopicConfig> | null;
  // "Papers by post" counts come from the list already fetched (every
  // published paper), matching the post or title in any case, as the
  // database's ilike did. One request instead of eight.
  const listed = latest as { post: string | null; title: string | null }[];
  const postCounts = POSTS.map(([p]) => {
    const word = p.toLowerCase();
    return listed.filter((r) => (r.post ?? '').toLowerCase().includes(word)
      || (r.title ?? '').toLowerCase().includes(word)).length;
  });
  return {
    paperRows, orgs, latest, postCounts, setRows,
    setCounts: counts.map((c) => [c.code, Number(c.questions)] as [string, number]),
    topicConfig: {
      questions: Number(row?.questions ?? 25) || 25,
      minutes: Number(row?.minutes ?? 25) || 25,
    },
  };
}

function optionList(o: Record<string, string | null> | null): [string, string][] {
  if (!o) return [];
  return (['A', 'B', 'C', 'D'] as const)
    .map((l) => [l, o[`option_${l.toLowerCase()}`] ?? ''] as [string, string])
    .filter(([, t]) => t.trim() !== '');
}

/**
 * The whole public part of the home page, and today's sample question, in ONE
 * database call (home_data, db/20261220_home_data.sql) instead of eight calls
 * in three rounds. It reads as the signed-out visitor would, so it returns
 * exactly what the separate reads returned.
 */
async function loadHomeAll(db: SupabaseClient, term: string): Promise<{ home: HomeData; qotd: Qotd }> {
  const { data, error } = await db.rpc('home_data', { p_term: term });
  if (error || !data || typeof data !== 'object') throw error ?? new Error('home data not read');
  const d = data as {
    paperRows: unknown[]; orgs: unknown[]; latest: unknown[]; setRows: TopicSet[];
    setCounts: { code: string; questions: number }[]; config: unknown;
    hit: Hit | null; options: Record<string, string | null> | null;
  };
  return {
    home: shapeHome(d.paperRows ?? [], d.orgs ?? [], d.latest ?? [], d.setRows ?? [], d.setCounts ?? [], d.config),
    qotd: { hit: d.hit ?? null, options: d.hit ? optionList(d.options) : [] },
  };
}

/** Today's sample question and its options. */
async function loadQotd(db: SupabaseClient, term: string, strict: boolean): Promise<Qotd> {
  const sample = await db.rpc('search_concepts', { p_query: term, p_limit: 5 });
  if (sample.error && strict) throw sample.error;
  const hit = ((sample.data ?? []) as Hit[]).find((h) => h.rule_citation && !h.locked && h.correct_text) ?? null;
  let options: [string, string][] = [];
  if (hit) {
    const opt = await db.rpc('question_options', { p_question: hit.question_id });
    if (opt.error && strict) throw opt.error;
    const o = (Array.isArray(opt.data) ? opt.data[0] : opt.data) as Record<string, string | null> | null;
    options = optionList(o);
  }
  return { hit, options };
}

/**
 * The home page. Its first view (the vacancy list, what RuleDesk is and the
 * search box) needs nothing from the database, so it is sent at once; the
 * parts that do (papers, counts, the question of the day) follow as soon as
 * their data is in. Before, the whole page waited for the data, so a slow
 * database held back even the heading.
 */
export default function Home() {
  const today = todayIST();
  const open = vacancyItems(today).filter((v) => v.bucket !== 'closed');
  // The ones with a fixed last date, closing soonest first.
  const closing = open.filter((v) => v.left !== null).slice(0, LIST_ROWS);
  return (
    <>
      <HomeLists
        vacancies={closing.map((v) => (
          <Link key={v.key} href={v.href} className="nl-row" title={`${v.org}: ${v.post}`}><VacancyCells v={v} /></Link>
        ))}
        vacancyTotal={open.length}
        papers={<Suspense fallback={<PaperRowsPlaceholder />}><NewPapers /></Suspense>}
        paperTotal={<Suspense fallback={null}><PaperTotal /></Suspense>}
      />

      {/* Soft blue hero band: what RuleDesk is, search, and the question of the day. */}
      <section className="bg-brand-soft border-y border-line py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 flex flex-col gap-4">
            <HeroIntro />
            <Suspense fallback={<div aria-hidden className="h-[1.375rem]" />}><PopularPosts /></Suspense>
          </div>
          <Suspense fallback={
            <aside className="lg:col-span-5" aria-hidden>
              <div className="h-[26rem] rounded-lg border border-line bg-surface animate-pulse" />
            </aside>
          }>
            <QotdAside />
          </Suspense>
        </div>
      </section>

      <Suspense fallback={
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
          <div role="status" aria-live="polite" className="sr-only">Loading…</div>
          <div aria-hidden className="h-96 rounded-lg border border-line bg-surface animate-pulse" />
        </div>
      }>
        <HomeBody />
      </Suspense>
    </>
  );
}

/** The newest paper of each organisation. */
async function NewPapers() {
  const { newPapers } = await homeModel();
  return newPapers.map((p) => {
    const org = p.organisations?.name ?? '';
    const post = postLabel(p.post || p.title || p.code);
    return (
      <Link key={p.id} href={`/paper/${p.slug}`} className="nl-row" title={`${org}: ${post}`}>
        <ShortBox org={org} />
        <span className="nl-ln"><b>{post}</b><span>{org}</span></span>
        <span className="nl-wh">{yearOfSlug(p.slug)}</span>
      </Link>
    );
  });
}

async function PaperTotal() {
  return n((await homeModel()).paperCount);
}

/** Empty rows while the papers load, so nothing below them jumps. */
function PaperRowsPlaceholder() {
  return (
    <div aria-hidden className="animate-pulse">
      {Array.from({ length: LIST_ROWS }, (_, i) => (
        <div key={i} className="nl-row"><span className="nl-sn" /><span className="h-3 flex-1 rounded bg-muted-soft" /></div>
      ))}
    </div>
  );
}

async function PopularPosts() {
  const { posts } = await homeModel();
  if (posts.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted">Popular:</span>
      {posts.slice(0, 5).map((p) => (
        <Link key={p.name} href={`/papers?q=${encodeURIComponent(p.name)}`}
          className="rounded-sm border border-line bg-surface px-2.5 py-0.5 text-xs font-medium text-ink hover:border-brand">
          {p.name}
        </Link>
      ))}
    </div>
  );
}

async function QotdAside() {
  const { qotd } = await homeModel();
  return qotd ? <aside className="lg:col-span-5">{qotd}</aside> : null;
}

/** What RuleDesk is and the search box: the same text in the first view and the full page. */
function HeroIntro() {
  return (
    <>
      <h1 className="text-[1.875rem] leading-9 sm:text-[2.5rem] sm:leading-[3rem] tracking-[-0.02em] text-ink">
        Reference question papers for central government jobs, with the rule behind every answer
      </h1>
      <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted">
        {['Practise', 'Check the rule', 'Improve', 'Get selected'].map((s, i, a) => (
          <span key={s} className="inline-flex items-center gap-2">
            <span className={i === 0 ? 'text-brand' : ''}>{s}</span>
            {i < a.length - 1 && <span aria-hidden>▸</span>}
          </span>
        ))}
      </p>
      <p className="max-w-2xl text-sm text-muted">
        Papers from ministries, PSUs, IITs, NITs, CSIR labs and universities. Take them as timed tests
        and see the FR, GFR, CCS or CSMOP provision each answer rests on.
      </p>

      <form action="/papers" className="flex max-w-xl flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <span className="relative flex-1">
          <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            name="q" type="search" placeholder="Junior Assistant, IIT Roorkee, RD-204…"
            aria-label="Search papers"
            className="w-full rounded-md border border-line bg-surface py-2.5 pl-9 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-brand focus:ring-1 focus:ring-brand"
          />
        </span>
        <button className="btn btn-primary shrink-0">Search papers</button>
      </form>
    </>
  );
}

/**
 * Everything the data parts of the home page need, worked out once per request
 * (React cache): the heading, search and vacancy list are sent before this is
 * ready, and each part below fills in when it is.
 */
const homeModel = cache(async () => {
  const supabase = await createClient();
  const day = Math.floor(Date.now() / 86_400_000);
  const term = SAMPLE_TERMS[day % SAMPLE_TERMS.length];

  // Everything starts at once. Data that is the same for every visitor (and
  // today's sample question) comes in one database call, kept for a minute
  // (see publicCache); a first visit waits on one short round, not three. If
  // that fails, the separate live reads are used as before. The sample
  // question is the same for everyone only while open access is on (everyone
  // counts as premium then).
  const flagsP = navFlags();
  const userP = currentUser();
  const bundleP = publicCached(`home-all:${term}`, () => loadHomeAll(anonClient(), term));
  const homeP = bundleP.then((b) => b.home).catch(() => loadHome(supabase, false));
  const qotdP = Promise.all([flagsP, bundleP.catch(() => null)])
    .then(([f, b]) => (f.openAccess && b ? b.qotd : loadQotd(supabase, term, false)))
    .catch(() => loadQotd(supabase, term, false));
  // Signed-out visitors can't read the board, so they get no count.
  const plansP = flagsP.then(async (f) => (!f.plans ? null
    : ((await supabase.from('plans').select('price_paise').eq('is_active', true).gt('price_paise', 0)
        .order('price_paise').limit(1)).data?.[0]?.price_paise ?? null)));
  const discussionP = Promise.all([flagsP, userP]).then(async ([f, u]) => (!f.discussions ? null : !u ? 0
    : (await supabase.from('discussion_threads').select('id', { count: 'exact', head: true }).eq('status', 'visible')).count ?? 0));

  const [home, flags, user, qotdData, plansFrom, discussionCount] =
    await Promise.all([homeP, flagsP, userP, qotdP, plansP, discussionP]);
  const { paperRows, orgs, latest } = home;
  const openAccess = flags.openAccess;
  const topicsVisible = flags.topicTests;
  const postCounts = home.postCounts.map((count) => ({ count }));

  const today = todayIST();
  // New question papers: the newest paper of each organisation, so the list isn't one series.
  const seenOrgs = new Set<string>();
  const newPapers = ((latest ?? []) as unknown as NewPaper[])
    .filter((p) => !seenOrgs.has(p.org_id) && Boolean(seenOrgs.add(p.org_id)))
    .slice(0, LIST_ROWS);

  const allPaperRows = (paperRows ?? []) as { code: string; org_id: string; paper_type: string; question_count: number }[];
  // Chapter practice sits on the Concepts page: its questions count, its papers don't.
  const rows = allPaperRows.filter((r) => !r.code.startsWith(CHAPTER_CODE_LIKE.replace('%', '')));
  const paperCount = rows.length;
  const questionCount = allPaperRows
    .filter((r) => r.paper_type === 'objective')
    .reduce((s, r) => s + (r.question_count ?? 0), 0);

  const byOrg = new Map<string, { papers: number; questions: number }>();
  for (const r of rows) {
    const o = byOrg.get(r.org_id) ?? { papers: 0, questions: 0 };
    o.papers += 1;
    if (r.paper_type === 'objective') o.questions += r.question_count ?? 0;
    byOrg.set(r.org_id, o);
  }
  const orgList = (orgs ?? []) as { id: string; slug: string; name: string }[];
  const orgsWithPapers = orgList.filter((o) => byOrg.has(o.id));
  const topOrgs = [...orgsWithPapers]
    .sort((a, b) => (byOrg.get(b.id)!.papers - byOrg.get(a.id)!.papers) || a.name.localeCompare(b.name))
    .slice(0, ORG_ROWS);

  const posts = POSTS
    .map(([name, short], i) => ({ name, short, count: postCounts[i]?.count ?? 0 }))
    .filter((p) => p.count > 0);
  const postsByCount = [...posts].sort((a, b) => b.count - a.count);

  let sets: (TopicSet & { questions: number })[] = [];
  let setTotal = 0;
  let topicMinutes = 25;
  let topicQuestions = 25;
  if (topicsVisible) {
    const all = home.setRows;
    const counts = new Map(home.setCounts);
    setTotal = all.length;
    topicMinutes = home.topicConfig.minutes;
    topicQuestions = home.topicConfig.questions;
    sets = FEATURED_SETS
      .map((c) => all.find((s) => s.code === c))
      .filter((s): s is TopicSet => Boolean(s))
      // If the counts don't come back in time, still list the topics, without a count.
      .map((s) => ({ ...s, questions: counts.size ? counts.get(s.code) ?? 0 : -1 }))
      .filter((s) => s.questions !== 0);
  }

  const signedIn = Boolean(user);
  const customVisible = flags.customTests;
  const hit = qotdData.hit;
  const hitOptions = qotdData.options;
  // Some papers print the letter inside the option ("b) ..."); the card shows its own letters.
  const optText = (l: string, t: string) => t.replace(new RegExp(`^\\s*\\(?${l}\\s*[).:]\\s*`, 'i'), '');

  // Recently added papers, newest first: "All" shows the newest paper of each organisation,
  // so one long series doesn't fill the table; each other tab its own newest papers.
  type Latest = {
    id: string; code: string; slug: string; title: string | null; post: string | null; org_id: string;
    paper_type: string; question_count: number | null; duration_min: number | null;
    organisations: { name?: string; slug?: string } | null;
  };
  const latestRows = (latest ?? []) as unknown as Latest[];
  const toRow = (p: Latest): RecentRow => ({
    id: p.id, code: p.code, slug: p.slug, title: p.title || p.post || p.code,
    org: p.organisations?.name ?? '', questions: p.question_count ?? 0, minutes: p.duration_min, type: p.paper_type,
  });
  const seenRecent = new Set<string>();
  const groups: [string, string, (p: Latest) => boolean][] = [
    ['ssc', 'SSC', (p) => p.organisations?.slug === 'ssc'],
    ['iit', 'IITs & NITs', (p) => IIT_NIT.test(p.organisations?.name ?? '')],
    ['upsc', 'UPSC', (p) => p.organisations?.slug === 'upsc'],
  ];
  const recentTabs: RecentTab[] = [
    {
      key: 'all', label: 'All',
      rows: latestRows.filter((p) => !seenRecent.has(p.org_id) && Boolean(seenRecent.add(p.org_id))).slice(0, RECENT_ROWS).map(toRow),
    },
    ...groups.map(([key, label, test]) => ({ key, label, rows: latestRows.filter(test).slice(0, RECENT_ROWS).map(toRow) })),
  ].filter((t) => t.rows.length > 0);

  // Employment News panel: open adverts with a fixed last date, closing soonest first.
  const newsAdverts = CURRENT_ISSUE.adverts
    .filter((a) => a.close && statusOf(a, today).status !== 'closed')
    .sort((x, y) => x.close!.localeCompare(y.close!) || x.n - y.n)
    .slice(0, NEWS_ROWS);
  const issueDates = CURRENT_ISSUE.title.replace(/^Employment News,\s*/, '');


  const qotd = hit ? (
    <article className="rounded-lg border border-line bg-surface p-4 sm:p-6 flex flex-col gap-4">
      <header className="flex items-center justify-between gap-2">
        <span className="rounded-sm bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand">Question of the day</span>
        <Link href={`/paper/${hit.paper_slug}`} className="font-mono text-xs text-muted hover:text-brand">{hit.paper_code}</Link>
      </header>
      <h2 className="font-sans text-sm font-semibold leading-5 tracking-normal text-ink">{hit.question}</h2>
      <HomeQuestion
        options={hitOptions.map(([l, t]) => [l, optText(l, t)] as [string, string])}
        answer={hitOptions.find(([, t]) => t === hit.correct_text)?.[0] ?? ''}
        answerText={hit.correct_text ?? ''}
        rule={hit.rule_citation ?? ''}
      />
      <footer className="flex items-center justify-between gap-3 border-t border-line pt-2 text-xs">
        <span className="text-muted">One of {n(questionCount)} questions</span>
        <Link href={`/concepts?q=${encodeURIComponent(term)}`} className="font-medium text-brand hover:underline">
          More on {term} →
        </Link>
      </footer>
    </article>
  ) : null;

  return {
    newPapers, posts, qotd, paperCount, orgsWithPapers, topicsVisible, setTotal, customVisible,
    discussionCount, plansFrom, signedIn, recentTabs, sets, topicQuestions, topicMinutes,
    newsAdverts, issueDates, today, postsByCount, topOrgs, byOrg, openAccess,
  };
});

async function HomeBody() {
  const {
    paperCount, orgsWithPapers, topicsVisible, setTotal, customVisible, discussionCount, plansFrom,
    signedIn, recentTabs, sets, topicQuestions, topicMinutes, newsAdverts, issueDates, today,
    postsByCount, topOrgs, byOrg, openAccess,
  } = await homeModel();
  return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 flex flex-col gap-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: everything on RuleDesk, the newest papers, topic-wise tests. */}
          <div className="lg:col-span-8 flex flex-col gap-8 min-w-0">
            <HomeCards d={{
              papers: paperCount, orgs: orgsWithPapers.length,
              topicSets: topicsVisible ? setTotal : null,
              examModels: customVisible ? EXAM_MODELS.length : null,
              discussions: discussionCount,
              plansFrom: plansFrom === null ? null : plansFrom / 100,
              vacancies: CURRENT_ISSUE.adverts.length,
              signedIn,
            }} />

            <RecentPapers tabs={recentTabs} />

            {sets.length > 0 && (
              <section className="flex flex-col gap-4" aria-labelledby="topic-tests">
                <div className="flex items-center justify-between gap-4">
                  <h2 id="topic-tests" className="text-[1.375rem] leading-7">
                    Topic-wise tests <span className="text-muted font-normal text-base">({topicQuestions} Qs · {topicMinutes} Mins)</span>
                  </h2>
                  <Link href="/concepts#topic-tests" className="shrink-0 text-xs font-medium text-brand hover:underline">All {setTotal} topics →</Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {sets.map((s) => (
                    <Link key={s.code} href={`/topic-tests/${s.slug}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface p-4 hover:border-brand transition-colors">
                      <span className="flex flex-col min-w-0">
                        <span className="text-[0.8125rem] font-semibold text-ink">{s.title}</span>
                        <span className="text-xs text-muted tabular-nums">
                          {s.questions > 0 ? `${n(s.questions)} in bank · ` : ''}Free{signedIn ? '' : ' · Log in to start'}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-xs text-brand">{s.code} →</span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right: Employment News, papers by post, papers by organisation. */}
          <aside className="lg:col-span-4 flex flex-col gap-6">
            {newsAdverts.length > 0 && (
              <Panel title="Employment News" sub={issueDates} more={['/vacancies', `All ${CURRENT_ISSUE.adverts.length}`]}>
                <div className="divide-y divide-line">
                  {newsAdverts.map((a) => <NewsRow key={a.n} a={a} today={today} />)}
                </div>
              </Panel>
            )}

            {postsByCount.length > 0 && (
              <Panel title="Papers by post" more={['/papers', 'All']}>
                <div className="grid grid-cols-2 gap-2 p-4">
                  {postsByCount.map((p) => (
                    <Link key={p.name} href={`/papers?q=${encodeURIComponent(p.name)}`} title={p.name}
                      className="flex items-center justify-between gap-2 rounded-sm border border-line bg-bg px-2 py-1.5 hover:border-brand">
                      <span className="truncate text-xs text-ink">{p.short}</span>
                      <span className="font-mono text-xs text-muted tabular-nums">{p.count}</span>
                    </Link>
                  ))}
                </div>
              </Panel>
            )}

            {topOrgs.length > 0 && (
              <Panel title="Papers by organisation" more={['/papers', `All ${orgsWithPapers.length}`]}>
                <div className="divide-y divide-line">
                  {topOrgs.map((o) => {
                    const c = byOrg.get(o.id)!;
                    return (
                      <Link key={o.slug} href={`/papers?org=${o.slug}`}
                        className="flex items-center justify-between gap-3 px-6 py-2 text-xs hover:bg-bg">
                        <span className="text-ink">{o.name}</span>
                        <span className="text-muted tabular-nums whitespace-nowrap">
                          {c.papers} paper{c.papers === 1 ? '' : 's'}{c.questions > 0 && <> · {n(c.questions)} Qs</>}
                        </span>
                      </Link>
                    );
                  })}
                </div>
                {orgsWithPapers.length > topOrgs.length && (
                  <details className="border-t border-line">
                    <summary className="cursor-pointer list-none px-6 py-2.5 text-xs font-medium text-brand hover:underline">
                      Show all {orgsWithPapers.length} organisations
                    </summary>
                    <ul className="max-h-80 overflow-y-auto border-t border-line px-6 py-2 text-xs">
                      {orgsWithPapers.map((o) => (
                        <li key={o.slug} className="py-1">
                          <Link href={`/papers?org=${o.slug}`} className="hover:text-brand">
                            {o.name} <span className="text-muted">({byOrg.get(o.id)!.papers})</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </Panel>
            )}
          </aside>
        </div>

        <section className="border-t border-line pt-8 flex flex-col gap-4" aria-labelledby="why">
          <h2 id="why" className="text-[1.375rem] leading-7">Why RuleDesk</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Reference question papers', 'Reference papers from central recruitment, not made-up mocks.'],
              ['The rule behind the answer', 'Answers cite the FR, GFR, CCS or CSMOP provision they rest on.'],
              ['Real exam conditions', 'Timed tests with a question palette, mark for review and a submit check.'],
              ['Know where you lost marks', 'Score, accuracy and a view of only the questions you got wrong.'],
            ].map(([t, d]) => (
              <div key={t} className="rounded-lg border border-line bg-surface p-4 flex flex-col gap-1">
                <h3 className="font-sans text-[0.8125rem] font-semibold tracking-normal text-ink">{t}</h3>
                <p className="text-xs text-muted">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg bg-masthead text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-[1.375rem] leading-7 text-white">Have a question paper we don&rsquo;t?</h2>
            <p className="text-sm text-masthead-muted">
              {openAccess
                ? 'Upload it and help other candidates prepare.'
                : <>Upload it. Once it&rsquo;s checked, you get a week of full access.</>}
            </p>
          </div>
          <Link href="/contribute" className="btn shrink-0 bg-white text-[#132957] hover:bg-[#eff6ff]">
            <Icon name="upload" /> Upload a paper
          </Link>
        </section>
      </div>
  );
}

/** A box in the home page's right column, with a grey title bar. */
function Panel({ title, sub, more, children }: {
  title: string; sub?: string; more?: [string, string]; children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-line bg-surface overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-muted-soft px-6 py-3">
        <div>
          <h2 className="font-sans text-sm font-semibold tracking-normal text-ink">{title}</h2>
          {sub && <p className="text-xs text-muted">{sub}</p>}
        </div>
        {more && <Link href={more[0]} className="shrink-0 text-xs font-medium text-brand hover:underline">{more[1]} →</Link>}
      </header>
      {children}
    </section>
  );
}

/** One advert in the Employment News panel, with how long is left to apply. */
function NewsRow({ a, today }: { a: Advert; today: string }) {
  const { status, days } = statusOf(a, today);
  const [label, tone] = status === 'today' ? ['Today', 'bg-bad-soft text-bad']
    : days === 1 ? ['Tomorrow', 'bg-brand-soft text-brand']
    : [`${days} days`, status === 'soon' ? 'bg-warn-soft text-warn' : 'bg-muted-soft text-muted'];
  const vac = /^\d+$/.test(a.vac.trim()) ? Number(a.vac) : null;
  return (
    <Link href={advertHref(a)} className="flex items-center justify-between gap-2 p-4 hover:bg-bg">
      <span className="flex min-w-0 flex-col">
        <span className="line-clamp-2 text-[0.8125rem] font-semibold leading-snug text-ink">{a.org}</span>
        <span className="flex min-w-0 gap-1 text-xs text-muted">
          <span className="truncate">{a.post}</span>
          {vac !== null && <span className="shrink-0">· {vac} post{vac === 1 ? '' : 's'}</span>}
        </span>
      </span>
      <span className={`shrink-0 rounded-sm px-1.5 py-0.5 text-xs font-medium ${tone}`} title={`Last date: ${a.last}`}>{label}</span>
    </Link>
  );
}
