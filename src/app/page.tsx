import { cache, Suspense } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import HomeDaily, { HomeDailyWait } from '@/components/HomeDaily';
import HomeLists from '@/components/HomeLists';
import HomeOrgs, { type OrgBox } from '@/components/HomeOrgs';
import HomePart from '@/components/HomePart';
import HomeQuestion from '@/components/HomeQuestion';
import { ShortBox, VacancyCells } from '@/components/ListRow';
import { allRows } from '@/lib/allRows';
import { CHAPTER_CODE_LIKE } from '@/lib/chapters';
import { EXAM_MODELS } from '@/lib/customTests';
import { navFlags } from '@/lib/navFlags';
import { createClient } from '@/lib/supabase/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { currentUser } from '@/lib/currentUser';
import { anonClient, publicCached } from '@/lib/publicCache';
import { type TopicSet } from '@/lib/topicTests';
import { postLabel, yearOfSlug } from '@/lib/paperList';
import { optionText, questionText } from '@/lib/questionText';
import { searchList, searchText } from '@/lib/searchWords';
import { shortName } from '@/lib/shortName';
import { vacancyItems } from '@/lib/vacancyList';
import { todayIST } from '@/lib/vacancies';

export const metadata = { alternates: { canonical: '/' } };

type Hit = {
  question_id: string; paper_code: string; paper_slug: string;
  question: string; correct_text: string | null; explanation: string | null;
  topic_name: string | null; rule_citation: string | null; locked: boolean;
};

// The sample question on the home page rotates through these rule topics, one a day.
const SAMPLE_TERMS = ['FR 56', 'casual leave', 'noting', 'GFR', 'RTI', 'CCS conduct', 'LTC'];

// Posts in "Papers by post": the search word, and a shorter name where the full one is long.
const POSTS: [string, string?][] = [
  ['Superintendent'],
  ['Technician'],
  ['Junior Assistant'],
  ['Assistant Registrar'],
  ['Section Officer'],
  ['Technical Assistant'],
  ['Junior Secretariat Assistant', 'Jr. Secretariat Asst.'],
  ['Stenographer'],
];

// Boxes in "Papers by organisation". Institutes of one family (all IITs) share a box.
const ORG_BOXES = 12;
// Where the counts are equal, these come first.
const ORG_FIRST = ['CBSE', 'RRB'];

// Topic tests on the home page, by code, with a short name for the card.
const FEATURED_SETS: [string, string][] = [
  ['TW-02', 'CCS, leave, pension'],
  ['TW-01', 'GFR, procurement'],
  ['TW-03', 'RTI, office procedure'],
  ['TW-06', 'Maths, aptitude'],
  ['TW-09', 'General English'],
  ['TW-10', 'Computer, MS Office'],
  ['TW-07', 'Reasoning'],
  ['TW-08', 'General knowledge'],
];

// Rows in each of the two lists on top of the page (phones show the first 6, see .hl in globals.css).
const LIST_ROWS = 8;

const n = (v: number | null | undefined) => (v ?? 0).toLocaleString('en-IN');

type HomeData = {
  paperRows: unknown[]; orgs: unknown[]; latest: unknown[]; postCounts: number[];
  setRows: TopicSet[]; setCounts: [string, number][];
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
  const [paperRows, orgs, latest, setRows, counts] = await Promise.all([
    allRows((from, to) => db.from('papers').select('code,org_id,paper_type,question_count').eq('status', 'published')
      .order('code').range(from, to)).then((r) => pick<unknown[]>(r, [])),
    db.from('organisations').select('id,slug,name').order('name').then((r) => pick<unknown[]>(r, [])),
    allRows((from, to) => db.from('papers')
      .select('id,code,slug,title,post,org_id,paper_type,question_count,duration_min,organisations(name,slug)')
      .eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE)
      .order('created_at', { ascending: false }).order('code').range(from, to))
      .then((r) => pick<unknown[]>(r, [])),
    db.from('topic_sets').select('code,slug,title,description,sort_order').order('sort_order')
      .then((r) => pick<TopicSet[]>(r, [])),
    db.rpc('topic_set_counts').then((r) => pick<{ code: string; questions: number }[]>(r, [])),
  ]);
  return shapeHome(paperRows, orgs, latest, setRows, counts);
}

/** Turns the raw rows into what the page shows (shared by both ways of reading them). */
function shapeHome(
  paperRows: unknown[], orgs: unknown[], latest: unknown[], setRows: TopicSet[],
  counts: { code: string; questions: number }[],
): HomeData {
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
    setCounts: { code: string; questions: number }[];
    hit: Hit | null; options: Record<string, string | null> | null;
  };
  return {
    home: shapeHome(d.paperRows ?? [], d.orgs ?? [], d.latest ?? [], d.setRows ?? [], d.setCounts ?? []),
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
 * The home page (Karthik's order, Dec 25 2026): what RuleDesk is and the
 * search box, vacancies beside new papers, the Daily quiz, then one part after another. The
 * first view needs nothing from the database, so it is sent at once; the parts
 * that do (papers, counts, the question of the day) follow as soon as their
 * data is in.
 */
export default function Home() {
  const today = todayIST();
  const open = vacancyItems(today).filter((v) => v.bucket !== 'closed');
  // The ones with a fixed last date, closing soonest first.
  const closing = open.filter((v) => v.left !== null).slice(0, LIST_ROWS);
  return (
    <div className="hm">
      <section className="hm-top">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div>
            <h1>Reference question papers for central government jobs, with the rule behind every answer</h1>
            <p>
              Papers from ministries, PSUs, IITs, NITs, CSIR labs and universities. Take them as timed tests
              and see the FR, GFR, CCS or CSMOP provision each answer rests on.
            </p>
          </div>
          <div>
            <form action="/search" className="hm-find">
              <label>
                <Icon name="search" size={18} />
                <input name="q" type="search" placeholder="Junior Assistant, NIT, casual leave…" aria-label="Search RuleDesk" />
              </label>
              <button className="btn btn-primary">Search</button>
            </form>
            <Suspense fallback={<Numbers />}><LiveNumbers /></Suspense>
          </div>
        </div>
      </section>

      <HomeLists
        vacancies={closing.map((v) => (
          <Link key={v.key} href={v.href} className="nl-row" title={`${v.org}: ${v.post}`}><VacancyCells v={v} /></Link>
        ))}
        vacancyTotal={open.length}
        papers={<Suspense fallback={<PaperRowsPlaceholder />}><NewPapers /></Suspense>}
        paperTotal={<Suspense fallback={null}><PaperTotal /></Suspense>}
      />

      <Suspense fallback={<HomeDailyWait />}><HomeDaily /></Suspense>

      <Suspense fallback={
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div role="status" aria-live="polite" className="sr-only">Loading…</div>
          <div aria-hidden className="card h-[56rem] animate-pulse" />
        </div>
      }>
        <HomeBody />
      </Suspense>
    </div>
  );
}

/** How much there is, beside the search box (computers and tablets). Empty until the counts are in. */
function Numbers({ papers = '', orgs = '', questions = '' }: { papers?: string; orgs?: string; questions?: string }) {
  return (
    <dl className="hm-nums">
      {[['papers', papers], ['organisations', orgs], ['questions', questions]].map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  );
}

async function LiveNumbers() {
  const { paperCount, orgCount, questionCount } = await homeModel();
  return <Numbers papers={n(paperCount)} orgs={n(orgCount)} questions={n(questionCount)} />;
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
  const plansP = flagsP.then(async (f) => (!f.plans ? null
    : ((await supabase.from('plans').select('price_paise').eq('is_active', true).gt('price_paise', 0)
        .order('price_paise').limit(1)).data?.[0]?.price_paise ?? null)));
  const [home, flags, user, qotdData, plansFrom] = await Promise.all([homeP, flagsP, userP, qotdP, plansP]);
  const { paperRows, orgs, latest } = home;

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

  const byOrg = new Map<string, number>();
  for (const r of rows) byOrg.set(r.org_id, (byOrg.get(r.org_id) ?? 0) + 1);
  const allOrgs = ((orgs ?? []) as { id: string; slug: string; name: string }[])
    .filter((o) => byOrg.has(o.id))
    .map((o) => ({ slug: o.slug, name: o.name, count: byOrg.get(o.id)! }));
  // One box for each short name: all IITs together. The box of one institute opens its papers, a family's a search.
  const families = new Map<string, typeof allOrgs>();
  for (const o of allOrgs) families.set(shortName(o.name), [...(families.get(shortName(o.name)) ?? []), o]);
  // Its count is that of the search it opens, which also finds NITs under their own names (MANIT, SVNIT).
  const inSearch = (short: string) => searchList(allOrgs, (o) => searchText(o.name, shortName(o.name)), short).found;
  const orgBoxes: OrgBox[] = [...families].map(([short, own]) => [short, own.length > 1 ? inSearch(short) : own] as const).map(([short, list]) => ({
    short, count: list.reduce((t, o) => t + o.count, 0),
    full: list.length > 1 ? `${short}, ${list.length} institutes` : list[0].name,
    href: list.length > 1 ? `/papers?q=${encodeURIComponent(short)}` : `/papers?org=${list[0].slug}`,
  })).sort((a, b) => b.count - a.count || Number(ORG_FIRST.includes(b.short)) - Number(ORG_FIRST.includes(a.short))
    || a.short.localeCompare(b.short)).slice(0, ORG_BOXES);

  const posts = POSTS
    .map(([name, label], i) => ({ name, label: label ?? name, count: home.postCounts[i] ?? 0 }))
    .filter((p) => p.count > 0)
    .sort((a, b) => b.count - a.count);

  const counts = new Map(home.setCounts);
  const sets = !flags.topicTests ? [] : FEATURED_SETS
    .map(([code, label]) => ({ label, set: home.setRows.find((s) => s.code === code) }))
    .flatMap(({ label, set }) => (set ? [{ code: set.code, slug: set.slug, title: set.title, label, questions: counts.get(set.code) ?? 0 }] : []))
    // If the counts don't come back in time, still list the topics, without a count.
    .filter((s) => counts.size === 0 || s.questions > 0);

  return {
    newPapers, paperCount, questionCount, orgCount: allOrgs.length, allOrgs, orgBoxes, posts,
    sets, setTotal: home.setRows.length, term, hit: qotdData.hit, options: qotdData.options,
    customVisible: flags.customTests, discussVisible: flags.discussions, plansFrom, signedIn: Boolean(user),
  };
});

async function HomeBody() {
  const {
    orgBoxes, allOrgs, posts, sets, setTotal, term, hit, options,
    customVisible, discussVisible, plansFrom, signedIn,
  } = await homeModel();
  const more: ([string, string, string] | false)[] = [
    ['/concepts', 'Rules and chapters', 'Rule search, practice'],
    customVisible && ['/custom-test', 'Mock tests', `${EXAM_MODELS.length} exam patterns`],
    signedIn ? ['/dashboard', 'My study', 'Scores, mistakes, progress'] : ['/signup', 'My study', 'Free login, your mistakes'],
    discussVisible && ['/discuss', 'Discussion Desk', 'Ask about a question'],
    ['/pay-calculator', 'Pay calculator', '8th Pay Commission'],
    ['/contribute', 'Upload a paper', 'Share one we don’t have'],
    plansFrom !== null && ['/plans', 'Plans', `From ₹${n(plansFrom / 100)}`],
  ];
  const cells = more.filter((c): c is [string, string, string] => Boolean(c));
  return (
    <>
      {orgBoxes.length > 0 && <HomeOrgs boxes={orgBoxes} all={allOrgs} />}

      {posts.length > 0 && (
        <HomePart id="by-post" title="Papers by post" more={<Link href="/papers">See all</Link>}>
          <div className="hm-posts">
            {posts.map((p) => (
              <Link key={p.name} href={`/papers?q=${encodeURIComponent(p.name)}`} title={p.name}>{p.label}<b>{p.count}</b></Link>
            ))}
          </div>
        </HomePart>
      )}

      {sets.length > 0 && (
        <HomePart id="topic-tests" title="Topic tests" more={<Link href="/concepts#topic-tests">See all {setTotal}</Link>}>
          <div className="hm-topics">
            {sets.map((s) => (
              <Link key={s.code} href={`/topic-tests/${s.slug}`} title={s.title}>
                {s.questions > 0 && <span><b>{n(s.questions)}</b> questions</span>}
                <strong>{s.label}</strong>
              </Link>
            ))}
          </div>
        </HomePart>
      )}

      {hit && (
        <HomePart id="qotd" title="Question of the day" tint
          more={<Link href={`/search?q=${encodeURIComponent(term)}&in=questions`}>More on {term}</Link>}>
          <h3 className="whitespace-pre-line">{questionText(hit.question)}</h3>
          <HomeQuestion
            options={options.map(([l, t]) => [l, optionText(l, t)] as [string, string])}
            answer={options.find(([, t]) => t === hit.correct_text)?.[0] ?? ''}
            answerText={hit.correct_text ?? ''}
            rule={hit.rule_citation ?? ''}
          />
        </HomePart>
      )}

      <HomePart id="more" title="More on RuleDesk">
        <nav className="card hm-more" aria-labelledby="more" data-n={cells.length}>
          {cells.map(([href, title, line]) => (
            <Link key={href} href={href}><b>{title}</b><span>{line}</span></Link>
          ))}
        </nav>
      </HomePart>
    </>
  );
}
