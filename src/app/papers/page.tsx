import { logSearch } from '@/lib/searchLog';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { PAPER_TYPE_LABEL, FOCUS_LABEL } from '@/lib/types';
import { currentUser } from '@/lib/currentUser';
import { navFlags } from '@/lib/navFlags';
import { anonClient, publicCached } from '@/lib/publicCache';
import { groupPapers, loadPapers, searchPapers, type PaperItem } from '@/lib/paperList';
import FilterForm from '@/components/FilterForm';
import Pager from '@/components/Pager';
import PaperGrid from '@/components/PaperGrid';
import PaperRow from '@/components/PaperRow';
import Select from '@/components/Select';

export const metadata = { title: 'Papers library', alternates: { canonical: '/papers' } };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
/** Entries to a page, three columns of 15; all shifts of one exam are one entry. */
const PAGE_SIZE = 45;
/** Paper series, picked by code prefix (links shared before Dec 24 2026). */
const SERIES: Record<string, string> = { cgl26: 'RD-CGL26-' };

const fmt = (v: number) => v.toLocaleString('en-IN');

/** The values of one field with how many papers have each, as drop-down choices. */
function choices(papers: PaperItem[], value: (p: PaperItem) => string, label: (v: string, p: PaperItem) => string) {
  const m = new Map<string, { label: string; n: number }>();
  for (const p of papers) {
    const v = value(p);
    const e = m.get(v);
    if (e) e.n += 1;
    else m.set(v, { label: label(v, p), n: 1 });
  }
  return [...m].map(([v, e]) => [v, `${e.label} (${fmt(e.n)})`] as [string, string]);
}

export default async function PapersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q = one(sp.q).trim().slice(0, 80);
  const org = one(sp.org);
  const type = one(sp.type);
  const focus = one(sp.focus);
  const year = one(sp.year);
  const seriesKey = one(sp.series);
  const series = Object.hasOwn(SERIES, seriesKey) ? seriesKey : '';

  // The list is the same for every visitor, so it comes from a copy kept for a
  // minute (see publicCache); searches and filters then need no database.
  const [papers, flags, user] = await Promise.all([
    publicCached('papers-list', () => loadPapers(anonClient()))
      .catch(async () => loadPapers(await createClient())).catch(() => null),
    navFlags(),
    currentUser(),
  ]);
  const openAccess = flags.openAccess;
  const all = papers ?? [];

  const list = searchPapers(all.filter((p) => (!org || p.orgSlug === org) && (!type || p.type === type)
    && (!focus || p.focus === focus) && (!year || String(p.year) === year)
    && (!series || p.code.startsWith(SERIES[series]))), q);
  const entries = groupPapers(list);
  const pages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(Number(one(sp.page))) || 1), pages);
  const shown = entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  // A plain search (from the home page or this page's box), first page only, so
  // moving between pages or filters doesn't count it again.
  if (q && papers && page === 1 && !org && !type && !focus && !year && !series) logSearch('papers', q, list.length);

  const years = all.map((p) => p.year);
  const orgs = choices(all, (p) => p.orgSlug, (_, p) => p.org)
    .sort((a, b) => a[1].localeCompare(b[1], 'en', { sensitivity: 'base' }));
  const filtered = Boolean(q || org || type || focus || year || series);
  const href = (n: number) => {
    const s = new URLSearchParams(
      Object.entries({ q, org, year, type, focus, series, page: n > 1 ? String(n) : '' }).filter(([, v]) => v),
    ).toString();
    return `/papers${s ? `?${s}` : ''}#list`;
  };

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 pt-3.5 pb-3 sm:pt-[1.125rem] sm:pb-4">
          <h1 className="text-[1.4375rem] sm:text-[1.75rem] leading-tight">Reference question papers</h1>
          {all.length > 0 && (
            <p className="mt-1 text-sm text-muted">
              {fmt(all.length)} papers from {fmt(orgs.length)} organisations, {Math.min(...years)} to {Math.max(...years)}.
            </p>
          )}
          <FilterForm action="/papers" className="fl-p" placeholder="Post, organisation or RD code"
            values={{ q, org, year, type, focus, series }}>
            <Select name="org" label="All organisations" value={org} options={orgs} />
            <Select name="year" label="All years" value={year}
              options={choices(all, (p) => String(p.year), (v) => v).sort((a, b) => b[0].localeCompare(a[0]))} />
            <Select name="type" label="All paper types" value={type}
              options={choices(all, (p) => p.type, (_, p) => PAPER_TYPE_LABEL[p.type])} />
            <Select name="focus" label="All post types" value={focus}
              options={choices(all, (p) => p.focus, (_, p) => FOCUS_LABEL[p.focus])} />
            {series && <input type="hidden" name="series" value={series} />}
          </FilterForm>
        </div>
      </div>

      <div id="list" className="mx-auto max-w-7xl px-3.5 sm:px-6">
        <div className="li">
          <span>
            <b>{fmt(list.length)}</b> {list.length === 1 ? 'paper' : 'papers'}
            {!filtered && <span className="max-sm:hidden">, all organisations mixed</span>}
          </span>
          {filtered
            ? <Link href="/papers" scroll={false} className="font-semibold text-brand hover:underline">Clear filters</Link>
            : openAccess && <span className="tag tag-ok">All free</span>}
        </div>

        {!papers ? (
          <p className="card p-8 text-center text-sm text-bad">Could not load the papers. Please try again in a minute.</p>
        ) : entries.length === 0 ? (
          <div className="card p-8 text-center text-sm text-muted">
            <p className="text-base font-semibold text-ink">No paper matches this</p>
            <p>Try another word, or clear the filters.</p>
          </div>
        ) : (
          <PaperGrid key={href(page)} count={shown.length}>
            {shown.map((g) => (
              <div key={g.papers[0].code}><PaperRow group={g} openAccess={openAccess} /></div>
            ))}
          </PaperGrid>
        )}
        <Pager page={page} pages={pages} href={href} />

        <p className="flex flex-wrap justify-center gap-x-6 gap-y-1 pb-2 text-sm text-muted">
          {!user && (
            <span><Link href="/signup" className="font-semibold text-brand hover:underline">Sign up free</Link> to keep your results</span>
          )}
          <span>Chapter-wise practice is on <Link href="/concepts" className="font-semibold text-brand hover:underline">Concepts</Link></span>
          <span>
            Have a paper we don&rsquo;t? <Link href="/contribute" className="font-semibold text-brand hover:underline">Upload it</Link>
            {openAccess ? '' : ' for a week of full access'}
          </span>
        </p>
      </div>
    </>
  );
}
