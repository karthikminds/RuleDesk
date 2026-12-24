import { logSearch } from '@/lib/searchLog';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { PAPER_TYPE_LABEL, FOCUS_LABEL, type Paper } from '@/lib/types';
import type { SupabaseClient } from '@supabase/supabase-js';
import { currentUser } from '@/lib/currentUser';
import { navFlags } from '@/lib/navFlags';
import { anonClient, publicCached } from '@/lib/publicCache';
import AutoSubmitSelect from '@/components/AutoSubmit';
import Icon from '@/components/Icon';
import PaperCard from '@/components/PaperCard';
import { CHAPTER_CODE_LIKE } from '@/lib/chapters';

export const metadata = { title: 'Papers library', alternates: { canonical: '/papers' } };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const PAGE_SIZE = 50;
/** Paper series, picked by code prefix. */
const SERIES: Record<string, { label: string; prefix: string }> = {
  cgl26: { label: 'SSC CGL 2026 Tier 1 (new series)', prefix: 'RD-CGL26-' },
};

type Org = { id: string; slug: string; name: string };
type IndexData = {
  orgs: Org[];
  yearRows: { org_id: string; exam_year: number; question_count: number; paper_type: string }[];
  counts: number[];
};

async function loadIndex(db: SupabaseClient, strict: boolean): Promise<IndexData> {
  const [orgs, rows] = await Promise.all([
    db.from('organisations').select('id,slug,name').order('name').then((r) => {
      if (r.error && strict) throw r.error;
      return (r.data ?? []) as Org[];
    }),
    db.from('papers').select('code,org_id,exam_year,question_count,paper_type,focus').eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE).range(0, 9999)
      .then((r) => {
        if (r.error && strict) throw r.error;
        return (r.data ?? []) as (IndexData['yearRows'][number] & { code: string; focus: string | null })[];
      }),
  ]);
  // The filter counts come from the same list (one request instead of seven).
  const by = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const counts = [
    by((r) => r.paper_type === 'objective'),
    by((r) => r.paper_type === 'descriptive'),
    by((r) => r.paper_type === 'skill_test'),
    by((r) => r.focus === 'office'),
    by((r) => r.focus === 'technical'),
    by((r) => r.focus === 'general'),
    by((r) => r.code.startsWith(SERIES.cgl26.prefix)),
  ];
  const yearRows = rows.map(({ org_id, exam_year, question_count, paper_type }) => ({ org_id, exam_year, question_count, paper_type }));
  return { orgs, yearRows, counts };
}

export default async function PapersPage({
  searchParams,
}: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q = one(sp.q)?.trim() ?? '';
  const org = one(sp.org) ?? '';
  const type = one(sp.type) ?? '';
  const focus = one(sp.focus) ?? '';
  const year = one(sp.year) ?? '';
  const seriesKey = one(sp.series) ?? '';
  const series = SERIES[seriesKey] ? seriesKey : '';
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const supabase = await createClient();

  // The lists and counts above the results are the same for every visitor,
  // so they come from a copy kept for a minute (see publicCache).
  const [index, flags, user] = await Promise.all([
    publicCached('papers-index', () => loadIndex(anonClient(), true)).catch(() => loadIndex(supabase, false)),
    navFlags(),
    currentUser(),
  ]);
  const { orgs, yearRows } = index;
  const openAccess = flags.openAccess;
  const [nObjective, nDescriptive, nSkill, nOffice, nTechnical, nGeneral, nCgl26] = index.counts;
  const allRows = (yearRows ?? []) as { org_id: string; exam_year: number; question_count: number; paper_type: string }[];
  // Only organisations with at least one paper a visitor can see, so the count matches the home page.
  const withPapers = new Set(allRows.map((r) => r.org_id));
  const orgList = (orgs ?? []).filter((o) => withPapers.has(o.id));
  const orgRow = (orgs ?? []).find((o) => o.slug === org);
  const allYears = [...new Set(allRows.map((r) => r.exam_year))].sort((a, b) => b - a);
  const libraryQuestions = allRows
    .filter((r) => r.paper_type === 'objective')
    .reduce((s, r) => s + (r.question_count ?? 0), 0);

  // Every filter runs in the database, so the count and the pages are exact.
  // mix_order mixes the organisations, so one long series (SSC CGL shifts)
  // doesn't fill the first pages. The database keeps it up to date by itself
  // (db/20261224_papers_mix_order.sql); the app's Papers tab uses the same order.
  let query = supabase
    .from('papers')
    .select(
      'id,code,slug,title,post,exam_year,exam_date_text,paper_type,focus,access,question_count,duration_min,has_answer_key,organisations(slug,name,ministry,category)',
      { count: 'exact' },
    )
    .eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE)
    .order('mix_order', { ascending: true, nullsFirst: false })
    .order('code', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (type) query = query.eq('paper_type', type);
  if (focus) query = query.eq('focus', focus);
  if (year) query = query.eq('exam_year', Number(year));
  if (series) query = query.like('code', `${SERIES[series].prefix}%`);
  if (org) query = query.eq('org_id', orgRow?.id ?? '00000000-0000-0000-0000-000000000000');
  // Commas and brackets would break the filter syntax, so they are dropped.
  const term = q.replace(/[,()%*\\]/g, ' ').trim();
  if (term) query = query.or(`title.ilike.%${term}%,post.ilike.%${term}%,code.ilike.%${term}%`);

  const { data, error, count } = await query;
  const papers = (data ?? []) as unknown as Paper[];
  const total = count ?? papers.length;
  // A plain search (from the home page or this page's box), first page only, so
  // moving between pages or filters doesn't count it again.
  if (term && !error && page === 1 && !org && !type && !focus && !year && !series) logSearch('papers', q, total);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const params = { q, org, type, focus, year, series };
  const href = (over: Record<string, string>) => {
    const merged: Record<string, string> = { ...params, ...over };
    const s = new URLSearchParams(Object.entries(merged).filter(([, v]) => v)).toString();
    return `/papers${s ? `?${s}` : ''}`;
  };

  const active: [string, string][] = [];
  if (q) active.push([`“${q}”`, 'q']);
  if (org) active.push([orgRow?.name ?? org, 'org']);
  if (type) active.push([PAPER_TYPE_LABEL[type as keyof typeof PAPER_TYPE_LABEL] ?? type, 'type']);
  if (focus) active.push([FOCUS_LABEL[focus as keyof typeof FOCUS_LABEL] ?? focus, 'focus']);
  if (year) active.push([year, 'year']);
  if (series) active.push([SERIES[series].label, 'series']);

  const fmt = (v: number | null | undefined) => (v ?? 0).toLocaleString('en-IN');
  const option = (key: 'type' | 'focus', value: string, label: string, count: number | null) => {
    const on = params[key] === value;
    return (
      <Link
        key={value}
        href={href({ [key]: on ? '' : value, page: '' })}
        aria-current={on ? 'true' : undefined}
        className="flex items-center gap-2.5 py-1.5 text-sm text-ink-2 hover:text-brand"
      >
        <span aria-hidden className={`grid place-items-center size-4 rounded border-[1.5px] ${on ? 'bg-brand border-brand text-white' : 'border-line-strong'}`}>
          {on && <Icon name="check" size={11} />}
        </span>
        {label}
        <span className="ml-auto text-xs text-muted">{fmt(count)}</span>
      </Link>
    );
  };
  const yearTab = (value: string, label: string) => {
    const on = year === value;
    return (
      <Link
        key={label}
        href={href({ year: value, page: '' })}
        className={`px-3 py-1.5 rounded-md text-sm whitespace-nowrap ${on ? 'bg-brand-soft text-brand font-semibold' : 'text-ink-2 hover:text-brand'}`}
      >
        {label}
      </Link>
    );
  };

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-7xl px-4 pt-5 pb-6">
          <nav className="text-sm text-muted flex gap-2" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-brand">Home</Link><span aria-hidden>›</span>
            <span className="text-brand">Question papers</span>
          </nav>
          <h1 className="mt-3 text-2xl sm:text-3xl">Reference question papers</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-2">
            <strong>{fmt(allRows.length)} papers</strong>
            <span aria-hidden className="h-4 w-px bg-line-strong" />
            <span>{fmt(libraryQuestions)} questions</span>
            <span aria-hidden className="h-4 w-px bg-line-strong" />
            <span>{fmt(orgList.length)} organisations</span>
            {openAccess && <span className="tag tag-ok">All free</span>}
          </p>
          <p className="mt-2 text-sm text-muted">
            Chapter-wise practice is on the{' '}
            <Link href="/concepts" className="text-brand font-semibold hover:underline">Concepts</Link> page.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 pt-6 grid gap-5 lg:grid-cols-[15rem_1fr] xl:grid-cols-[15rem_1fr_16rem] items-start">
        <aside className="space-y-4">
          <form className="card p-4 lg:hidden">
            <label className="block text-sm font-semibold" htmlFor="q-m">Search</label>
            <div className="mt-2 flex gap-2">
              <input id="q-m" name="q" defaultValue={q} type="search" placeholder="Post, institute or code"
                className="flex-1 min-w-0 rounded-lg border border-line px-3 py-2 bg-surface" />
              {org && <input type="hidden" name="org" value={org} />}
              {type && <input type="hidden" name="type" value={type} />}
              {focus && <input type="hidden" name="focus" value={focus} />}
              {year && <input type="hidden" name="year" value={year} />}
              {series && <input type="hidden" name="series" value={series} />}
              <button className="btn btn-primary">Go</button>
            </div>
          </form>
          <details className="card p-4 lg:!block group" open>
            <summary className="lg:hidden cursor-pointer text-sm font-semibold list-none flex justify-between">
              Filters <span className="text-muted group-open:rotate-180">⌄</span>
            </summary>
            <div className="mt-3 lg:mt-0 space-y-5">
              <div>
                <p className="text-sm font-semibold mb-1">Paper type</p>
                {option('type', 'objective', 'Objective', nObjective)}
                {option('type', 'descriptive', 'Descriptive', nDescriptive)}
                {option('type', 'skill_test', 'Skill test', nSkill)}
              </div>
              {(nCgl26 ?? 0) > 0 && (
                <div>
                  <p className="text-sm font-semibold mb-1">Series</p>
                  <Link
                    href={href({ series: series === 'cgl26' ? '' : 'cgl26', page: '' })}
                    aria-current={series === 'cgl26' ? 'true' : undefined}
                    className="flex items-center gap-2.5 py-1.5 text-sm text-ink-2 hover:text-brand"
                  >
                    <span aria-hidden className={`grid place-items-center size-4 rounded border-[1.5px] ${series === 'cgl26' ? 'bg-brand border-brand text-white' : 'border-line-strong'}`}>
                      {series === 'cgl26' && <Icon name="check" size={11} />}
                    </span>
                    {SERIES.cgl26.label}
                    <span className="ml-auto text-xs text-muted">{fmt(nCgl26)}</span>
                  </Link>
                </div>
              )}
              <div>
                <p className="text-sm font-semibold mb-1">Post category</p>
                {option('focus', 'office', 'Office and clerical', nOffice)}
                {option('focus', 'technical', 'Technical and domain', nTechnical)}
                {option('focus', 'general', 'General (all posts)', nGeneral)}
              </div>
              <form>
                <label className="block text-sm font-semibold" htmlFor="org-f">Organisation</label>
                <AutoSubmitSelect id="org-f" name="org" defaultValue={org}
                  className="mt-2 w-full rounded-lg border border-line px-2.5 py-2 bg-surface text-sm">
                  <option value="">All organisations</option>
                  {orgList.map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}
                </AutoSubmitSelect>
                {q && <input type="hidden" name="q" value={q} />}
                {type && <input type="hidden" name="type" value={type} />}
                {focus && <input type="hidden" name="focus" value={focus} />}
                {year && <input type="hidden" name="year" value={year} />}
                {series && <input type="hidden" name="series" value={series} />}
                <noscript><button className="btn btn-ghost btn-sm mt-2">Apply</button></noscript>
              </form>
            </div>
          </details>
        </aside>

        <div className="min-w-0">
          <div className="card p-1 flex gap-1 overflow-x-auto">
            {yearTab('', 'All years')}
            {allYears.map((y) => yearTab(String(y), String(y)))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">
              {total === 0 ? 'No papers' : <>Showing <strong className="text-ink">{fmt((page - 1) * PAGE_SIZE + 1)}–{fmt(Math.min(page * PAGE_SIZE, total))}</strong> of {fmt(total)}</>}
            </span>
            {active.map(([label, key]) => (
              <Link
                key={key}
                href={href({ [key]: '', page: '' })}
                className="chip !py-0.5 !text-[0.8rem] hover:!border-bad hover:!text-bad"
                aria-label={`Remove filter ${label}`}
              >
                {label} <span aria-hidden>×</span>
              </Link>
            ))}
            {active.length > 1 && (
              <Link href="/papers" className="text-brand font-semibold hover:underline">Clear all</Link>
            )}
          </div>

          {error && (
            <p className="mt-4 text-bad text-sm">Could not load papers: {error.message}</p>
          )}

          {papers.length > 0 && (
            <div className="mt-3 space-y-2.5">
              {papers.map((p) => <PaperCard key={p.id} p={p} openAccess={openAccess} />)}
            </div>
          )}

          {pages > 1 && (
            <nav className="mt-5 flex items-center justify-between text-sm" aria-label="Pages">
              {page > 1
                ? <Link href={href({ page: String(page - 1) })} className="btn btn-ghost btn-sm">← Previous</Link>
                : <span />}
              <span className="text-muted">Page {page} of {pages}</span>
              {page < pages
                ? <Link href={href({ page: String(page + 1) })} className="btn btn-ghost btn-sm">Next →</Link>
                : <span />}
            </nav>
          )}

          {!error && papers.length === 0 && (
            <div className="mt-4 card border-dashed p-8 text-center">
              <p className="font-semibold">No papers match these filters.</p>
              <p className="mt-1 text-sm text-muted">
                Try a shorter search, or{' '}
                <Link href="/papers" className="text-brand font-semibold">clear all filters</Link>.
                {' '}Have this paper? <Link href="/contribute" className="text-brand font-semibold">Upload it</Link>{openAccess ? ' to help other candidates.' : ' for a week of free access.'}
              </p>
            </div>
          )}
        </div>

        <aside className="hidden xl:block space-y-4">
          {!user ? (
            <div className="card p-5 text-center">
              <h2 className="text-base">Practise these papers free</h2>
              <p className="mt-1.5 text-sm text-muted">A free account lets you take timed tests and keep your results.</p>
              <Link href="/signup" className="btn btn-success w-full mt-4">Sign up free</Link>
              <p className="mt-3 text-sm text-muted">Have an account? <Link href="/login" className="text-brand font-semibold">Log in</Link></p>
            </div>
          ) : (
            <div className="card p-5">
              <h2 className="text-base">Your practice</h2>
              <p className="mt-1.5 text-sm text-muted">See your scores and review past tests.</p>
              <Link href="/attempts" className="btn btn-outline w-full mt-4">My attempts</Link>
            </div>
          )}
          <div className="card p-5">
            <h2 className="text-base">Have a paper we don&rsquo;t?</h2>
            <p className="mt-1.5 text-sm text-muted">
              {openAccess
                ? 'Upload it and help other candidates prepare.'
                : <>Upload it and get a week of full access once it&rsquo;s checked.</>}
            </p>
            <Link href="/contribute" className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">Upload a paper →</Link>
          </div>
        </aside>
      </div>
    </>
  );
}
