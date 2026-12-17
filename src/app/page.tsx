import Link from 'next/link';
import Icon, { type IconName } from '@/components/Icon';
import PaperCard from '@/components/PaperCard';
import HomeCards from '@/components/HomeCards';
import HomeQuestion from '@/components/HomeQuestion';
import HomeTickers, { type TickerPaper } from '@/components/HomeTickers';
import { CHAPTER_CODE_LIKE } from '@/lib/chapters';
import { EXAM_MODELS } from '@/lib/customTests';
import { navFlags } from '@/lib/navFlags';
import { createClient } from '@/lib/supabase/server';
import { isOpenAccess } from '@/lib/trial';
import { topicSetCounts, topicSettings, topicTestsVisible, type TopicSet } from '@/lib/topicTests';
import type { Paper } from '@/lib/types';
import { CURRENT_ISSUE, statusOf, todayIST } from '@/lib/vacancies';

export const metadata = { alternates: { canonical: '/' } };

type Hit = {
  question_id: string; paper_code: string; paper_slug: string;
  question: string; correct_text: string | null; explanation: string | null;
  topic_name: string | null; rule_citation: string | null; locked: boolean;
};

// The sample question on the home page rotates through these rule topics, one a day.
const SAMPLE_TERMS = ['FR 56', 'casual leave', 'noting', 'GFR', 'RTI', 'CCS conduct', 'LTC'];

// Posts shown as tiles, with the colours of their initials tile.
const POSTS: [string, string][] = [
  ['Superintendent', 'bg-brand-soft text-brand'],
  ['Technician', 'bg-ok-soft text-ok'],
  ['Junior Assistant', 'bg-warn-soft text-warn'],
  ['Assistant Registrar', 'bg-review-soft text-review'],
  ['Section Officer', 'bg-bad-soft text-bad'],
  ['Technical Assistant', 'bg-teal-soft text-teal'],
  ['Junior Secretariat Assistant', 'bg-brand-soft text-brand'],
  ['Stenographer', 'bg-ok-soft text-ok'],
];

// Topic sets featured on the home page, by code.
const FEATURED_SETS = ['TW-02', 'TW-01', 'TW-03', 'TW-06', 'TW-09', 'TW-10'];

// Cards in each moving row on top of the page.
const TICKER_CARDS = 20;

const n = (v: number | null | undefined) => (v ?? 0).toLocaleString('en-IN');
const initials = (s: string) => s.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('');

export default async function Home() {
  const supabase = await createClient();
  const day = Math.floor(Date.now() / 86_400_000);
  const term = SAMPLE_TERMS[day % SAMPLE_TERMS.length];

  const head = { count: 'exact' as const, head: true };
  const postFilter = (p: string) => `post.ilike.%${p}%,title.ilike.%${p}%`;

  const [
    { data: paperRows }, { data: orgs }, { data: latest }, { data: sample },
    openAccess, topicsVisible, postCounts, { data: tickerRows },
  ] = await Promise.all([
    supabase.from('papers').select('code,org_id,paper_type,question_count').eq('status', 'published').range(0, 9999),
    supabase.from('organisations').select('id,slug,name').order('name'),
    supabase.from('papers')
      .select('id,code,slug,title,post,exam_year,exam_date_text,paper_type,access,question_count,duration_min,has_answer_key,organisations(name)')
      .eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE)
      .order('created_at', { ascending: false }).limit(5),
    supabase.rpc('search_concepts', { p_query: term, p_limit: 5 }),
    isOpenAccess(supabase),
    topicTestsVisible(supabase),
    Promise.all(POSTS.map(([p]) => supabase.from('papers').select('id', head).eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE).or(postFilter(p)))),
    supabase.from('papers')
      .select('id,code,slug,title,post,question_count,org_id,organisations(name)')
      .eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE)
      .order('created_at', { ascending: false }).order('code').range(0, 999),
  ]);

  // Moving vacancy cards: adverts still open, the ones closing soonest first.
  const today = todayIST();
  const tickerAdverts = CURRENT_ISSUE.adverts
    .filter((a) => statusOf(a, today).status !== 'closed')
    .sort((x, y) => (x.close ?? '9999').localeCompare(y.close ?? '9999') || x.n - y.n)
    .slice(0, TICKER_CARDS);
  // Moving paper cards: the newest paper of each organisation, so the row isn't one series.
  const seenOrgs = new Set<string>();
  const tickerPapers = ((tickerRows ?? []) as unknown as (TickerPaper & { org_id: string })[])
    .filter((p) => !seenOrgs.has(p.org_id) && Boolean(seenOrgs.add(p.org_id)))
    .slice(0, TICKER_CARDS);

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
    .slice(0, 8);

  const posts = POSTS
    .map(([name, tone], i) => ({ name, tone, count: postCounts[i]?.count ?? 0 }))
    .filter((p) => p.count > 0);

  let sets: (TopicSet & { questions: number })[] = [];
  let setTotal = 0;
  let topicMinutes = 25;
  let topicQuestions = 25;
  if (topicsVisible) {
    const [{ data: setRows }, counts, settings] = await Promise.all([
      supabase.from('topic_sets').select('code,slug,title,description,sort_order').order('sort_order'),
      topicSetCounts(supabase),
      topicSettings(supabase),
    ]);
    const all = (setRows ?? []) as TopicSet[];
    setTotal = all.length;
    topicMinutes = settings.minutes;
    topicQuestions = settings.questions;
    sets = FEATURED_SETS
      .map((c) => all.find((s) => s.code === c))
      .filter((s): s is TopicSet => Boolean(s))
      .map((s) => ({ ...s, questions: counts.get(s.code) ?? 0 }))
      .filter((s) => s.questions > 0);
  }

  const [{ data: { user } }, flags] = await Promise.all([supabase.auth.getUser(), navFlags()]);
  const signedIn = Boolean(user);
  const customVisible = flags.customTests;
  // Signed-out visitors can't read the board, so they get no count.
  const plansFrom = !flags.plans ? null
    : ((await supabase.from('plans').select('price_paise').eq('is_active', true).gt('price_paise', 0)
        .order('price_paise').limit(1)).data?.[0]?.price_paise ?? null);
  const discussionCount = !flags.discussions ? null : !signedIn ? 0
    : (await supabase.from('discussion_threads').select('id', { count: 'exact', head: true }).eq('status', 'visible')).count ?? 0;

  const hit = ((sample ?? []) as Hit[]).find((h) => h.rule_citation && !h.locked && h.correct_text);
  let hitOptions: [string, string][] = [];
  if (hit) {
    const { data: opt } = await supabase.rpc('question_options', { p_question: hit.question_id });
    const o = (Array.isArray(opt) ? opt[0] : opt) as Record<string, string | null> | null;
    if (o) {
      hitOptions = (['A', 'B', 'C', 'D'] as const)
        .map((l) => [l, o[`option_${l.toLowerCase()}`] ?? ''] as [string, string])
        .filter(([, t]) => t.trim() !== '');
    }
  }
  // Some papers print the letter inside the option ("b) ..."); the card shows its own letters.
  const optText = (l: string, t: string) => t.replace(new RegExp(`^\\s*\\(?${l}\\s*[).:]\\s*`, 'i'), '');
  const recent = (latest ?? []) as unknown as Paper[];


  const qotd = hit ? (
            <figure className="card !rounded-2xl overflow-hidden shadow-[0_12px_30px_rgba(33,85,214,.12)]">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <span className="tag tag-brand">Question of the day</span>
                <Link href={`/paper/${hit.paper_slug}`} className="code hover:text-brand">{hit.paper_code}</Link>
              </div>
              <div className="p-4">
                <p className="font-semibold leading-snug">{hit.question}</p>
                <HomeQuestion
                  options={hitOptions.map(([l, t]) => [l, optText(l, t)] as [string, string])}
                  answer={hitOptions.find(([, t]) => t === hit.correct_text)?.[0] ?? ''}
                  answerText={hit.correct_text ?? ''}
                  rule={hit.rule_citation ?? ''}
                />
                <figcaption className="mt-3 flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted">One of {n(questionCount)} questions</span>
                  <Link href={`/concepts?q=${encodeURIComponent(term)}`} className="text-brand font-semibold hover:underline">
                    More on {term} →
                  </Link>
                </figcaption>
              </div>
            </figure>
  ) : null;

  return (
    <>
      <HomeTickers adverts={tickerAdverts} issueTitle={CURRENT_ISSUE.title} total={CURRENT_ISSUE.adverts.length}
        papers={tickerPapers} today={today} />
      <section className="mx-auto max-w-7xl px-4 pt-6">
        <div className="rounded-2xl border border-brand-line bg-gradient-to-b from-brand-soft to-hero-end px-5 py-8 sm:px-10 sm:py-11 grid gap-8 lg:grid-cols-[1.1fr_0.9fr] items-center">
          <div>
            <h1 className="text-[1.7rem] sm:text-[2.35rem] leading-[1.18]">
              Reference question papers for central government jobs, with the rule behind every answer
            </h1>
            <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-ink-2">
              {['Practise', 'Check the rule', 'Improve', 'Get selected'].map((s, i, a) => (
                <span key={s} className="inline-flex items-center gap-2.5">
                  {s}
                  {i < a.length - 1 && <span aria-hidden className="text-ok text-xs">▶</span>}
                </span>
              ))}
            </p>
            <p className="mt-4 text-muted max-w-xl">
              Reference papers from ministries, PSUs, IITs, NITs, CSIR labs and universities. Take them as
              timed tests and see the FR, GFR, CCS or CSMOP provision each answer rests on.
            </p>

            <form action="/papers" className="mt-6 flex max-w-xl rounded-xl border border-brand-line bg-surface p-1.5 shadow-card focus-within:border-brand">
              <span className="pl-2.5 grid place-items-center text-muted"><Icon name="search" size={18} /></span>
              <input
                name="q" type="search" placeholder="Junior Assistant, IIT Roorkee, RD-204…"
                aria-label="Search papers"
                className="flex-1 min-w-0 px-2.5 py-2 bg-transparent outline-none"
              />
              <button className="btn btn-primary">Search<span className="hidden sm:inline"> papers</span></button>
            </form>

            {posts.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">Popular:</span>
                {posts.slice(0, 5).map((p) => (
                  <Link key={p.name} href={`/papers?q=${encodeURIComponent(p.name)}`} className="chip !text-[0.8rem] !py-1">
                    {p.name}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {qotd && <div className="hidden lg:block">{qotd}</div>}
        </div>

        <HomeCards d={{
            papers: paperCount, questions: questionCount, orgs: orgsWithPapers.length,
            topicSets: topicsVisible ? setTotal : null,
            examModels: customVisible ? EXAM_MODELS.length : null,
            discussions: discussionCount,
            plansFrom: plansFrom === null ? null : plansFrom / 100,
            signedIn, openAccess,
          }} />
        {qotd && <div className="mt-6 lg:hidden">{qotd}</div>}
      </section>

      {posts.length > 0 && (
        <Section title="Papers by post" note="Pick your post and practise every paper set for it." more={['/papers', 'All papers']}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {posts.map((p) => (
              <Link key={p.name} href={`/papers?q=${encodeURIComponent(p.name)}`}
                className="card flex items-center gap-3 p-3 sm:p-3.5 hover:border-brand transition-colors">
                <span className={`icon-tile font-display text-sm font-bold ${p.tone}`}>{initials(p.name)}</span>
                <span className="min-w-0">
                  <span className="block font-semibold text-sm sm:text-[0.95rem] leading-tight">{p.name}</span>
                  <span className="text-xs sm:text-sm text-muted">{p.count} paper{p.count === 1 ? '' : 's'}</span>
                </span>
              </Link>
            ))}
          </div>
        </Section>
      )}

      {sets.length > 0 && (
        <Section
          title="Topic-wise tests"
          note={`${topicQuestions} questions on one subject, drawn from every paper, against a ${topicMinutes}-minute clock.`}
          more={['/concepts#topic-tests', `All ${setTotal} topics`]}
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sets.map((s) => (
              <div key={s.code} className="card p-4 sm:p-5 flex flex-col gap-3">
                <span><span className="tag tag-ok">Free</span></span>
                <h3 className="text-base leading-snug">{s.title}</h3>
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-muted">
                  <span className="inline-flex items-center gap-1.5"><Icon name="questions" size={14} />{topicQuestions} Questions</span>
                  <span className="inline-flex items-center gap-1.5"><Icon name="clock" size={14} />{topicMinutes} Mins</span>
                  <span className="inline-flex items-center gap-1.5"><Icon name="layers" size={14} />{n(s.questions)} in the bank</span>
                </p>
                <div className="mt-auto pt-3 border-t border-line flex items-center justify-between">
                  <span className="code">{s.code}</span>
                  <Link href={`/topic-tests/${s.slug}`} className="btn btn-primary btn-sm">{signedIn ? 'Start now' : 'Log in to start'}</Link>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Recently added papers" note="New papers are checked against the official answer key before they go up." more={['/papers', 'See all']}>
        <div className="space-y-2.5">
          {recent.map((p) => <PaperCard key={p.id} p={p} openAccess={openAccess} />)}
        </div>
      </Section>

      {topOrgs.length > 0 && (
        <Section title="Papers by organisation">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {topOrgs.map((o) => {
              const c = byOrg.get(o.id)!;
              return (
                <Link key={o.slug} href={`/papers?org=${o.slug}`}
                  className="card flex items-center gap-3 p-3 sm:p-3.5 hover:border-brand transition-colors">
                  <span className="icon-tile bg-brand-soft text-brand"><Icon name="building" size={18} /></span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-sm sm:text-[0.95rem] leading-tight">{o.name}</span>
                    <span className="text-xs sm:text-sm text-muted">
                      {c.papers} paper{c.papers === 1 ? '' : 's'}{c.questions > 0 && <> · {n(c.questions)} Qs</>}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
          <details className="mt-4 group">
            <summary className="cursor-pointer text-sm font-semibold text-brand list-none">
              Show all {orgsWithPapers.length} organisations
            </summary>
            <ul className="mt-3 card p-4 columns-1 sm:columns-2 lg:columns-3 gap-8 text-sm">
              {orgsWithPapers.map((o) => (
                <li key={o.slug} className="break-inside-avoid py-1">
                  <Link href={`/papers?org=${o.slug}`} className="hover:text-brand">
                    {o.name} <span className="text-muted">({byOrg.get(o.id)!.papers})</span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </Section>
      )}

      <Section title="Why RuleDesk">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {([
            ['doc', 'Reference question papers', 'Reference papers from central recruitment, not made-up mocks.', 'bg-brand-soft text-brand'],
            ['book', 'The rule behind the answer', 'Answers cite the FR, GFR, CCS or CSMOP provision they rest on.', 'bg-ok-soft text-ok'],
            ['clock', 'Real exam conditions', 'Timed tests with a question palette, mark for review and a submit check.', 'bg-warn-soft text-warn'],
            ['chart', 'Know where you lost marks', 'Score, accuracy and a view of only the questions you got wrong.', 'bg-review-soft text-review'],
          ] as [IconName, string, string, string][]).map(([icon, t, d, tone]) => (
            <div key={t} className="card p-5">
              <span className={`icon-tile ${tone}`}><Icon name={icon} size={20} /></span>
              <h3 className="mt-3 text-base">{t}</h3>
              <p className="mt-1 text-sm text-muted">{d}</p>
            </div>
          ))}
        </div>
      </Section>

      <section className="mx-auto max-w-7xl px-4 pt-10">
        <div className="rounded-2xl bg-brand text-white px-6 py-7 sm:px-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <h2 className="text-xl sm:text-2xl">Have a question paper we don&rsquo;t?</h2>
            <p className="mt-1 text-white/85">
              {openAccess
                ? 'Upload it and help other candidates prepare.'
                : <>Upload it. Once it&rsquo;s checked, you get a week of full access.</>}
            </p>
          </div>
          <Link href="/contribute" className="btn bg-white text-brand hover:bg-brand-soft">
            <Icon name="upload" /> Upload a paper
          </Link>
        </div>
      </section>
    </>
  );
}

function Section({ title, note, more, children }: {
  title: string; note?: string; more?: [string, string]; children: React.ReactNode;
}) {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-10 sm:pt-12">
      <div className="flex items-end justify-between gap-4 mb-4">
        <div>
          <h2 className="text-xl sm:text-[1.45rem]">{title}</h2>
          {note && <p className="mt-1 text-sm text-muted">{note}</p>}
        </div>
        {more && (
          <Link href={more[0]} className="shrink-0 text-sm font-semibold text-brand hover:underline">
            {more[1]} →
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
