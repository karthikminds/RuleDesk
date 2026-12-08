import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { PAPER_TYPE_LABEL, FOCUS_LABEL, type Paper } from '@/lib/types';
import { isOpenAccess } from '@/lib/trial';
import AutoSubmitSelect from '@/components/AutoSubmit';

export const metadata = { title: 'Papers library' };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const PAGE_SIZE = 50;

export default async function PapersPage({
  searchParams,
}: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q = one(sp.q)?.trim() ?? '';
  const org = one(sp.org) ?? '';
  const type = one(sp.type) ?? '';
  const focus = one(sp.focus) ?? '';
  const year = one(sp.year) ?? '';
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const supabase = await createClient();

  const [{ data: orgs }, { data: yearRows }, openAccess] = await Promise.all([
    supabase.from('organisations').select('id,slug,name').order('name'),
    supabase.from('papers').select('exam_year'),
    isOpenAccess(supabase),
  ]);
  const orgRow = (orgs ?? []).find((o) => o.slug === org);
  const allYears = [...new Set(((yearRows ?? []) as { exam_year: number }[]).map((r) => r.exam_year))]
    .sort((a, b) => b - a);

  // Every filter runs in the database, so the count and the pages are exact.
  let query = supabase
    .from('papers')
    .select(
      'id,code,slug,title,post,exam_year,exam_date_text,paper_type,focus,access,question_count,has_answer_key,organisations(slug,name,ministry,category)',
      { count: 'exact' },
    )
    .order('exam_year', { ascending: false })
    .order('code', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (type) query = query.eq('paper_type', type);
  if (focus) query = query.eq('focus', focus);
  if (year) query = query.eq('exam_year', Number(year));
  if (org) query = query.eq('org_id', orgRow?.id ?? '00000000-0000-0000-0000-000000000000');
  // Commas and brackets would break the filter syntax, so they are dropped.
  const term = q.replace(/[,()%*\\]/g, ' ').trim();
  if (term) query = query.or(`title.ilike.%${term}%,post.ilike.%${term}%,code.ilike.%${term}%`);

  const { data, error, count } = await query;
  const papers = (data ?? []) as unknown as Paper[];
  const total = count ?? papers.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const params = { q, org, type, focus, year };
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

  const field = 'mt-1 w-full rounded-md border border-line px-3 py-2 bg-surface';

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <p className="eyebrow">Library</p>
      <h1 className="mt-2 text-3xl sm:text-4xl">Question papers</h1>

      <form className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1.4fr_1fr_1fr_auto] items-end">
        <label className="block">
          <span className="text-sm font-medium">Search</span>
          <input
            name="q" defaultValue={q} type="search"
            placeholder="Post, institute or paper code"
            className={field}
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Organisation</span>
          <AutoSubmitSelect name="org" defaultValue={org} className={field}>
            <option value="">All organisations</option>
            {(orgs ?? []).map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}
          </AutoSubmitSelect>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Paper type</span>
          <AutoSubmitSelect name="type" defaultValue={type} className={field}>
            <option value="">All types</option>
            <option value="objective">Objective</option>
            <option value="descriptive">Descriptive</option>
            <option value="skill_test">Skill test</option>
          </AutoSubmitSelect>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Posts</span>
          <AutoSubmitSelect name="focus" defaultValue={focus} className={field}>
            <option value="">All posts</option>
            <option value="office">Office and clerical</option>
            <option value="technical">Technical and domain</option>
          </AutoSubmitSelect>
        </label>
        {year && <input type="hidden" name="year" value={year} />}
        <button className="btn btn-primary h-[42px]">Search</button>
      </form>

      <div className="mt-6 flex flex-wrap items-center gap-x-1 gap-y-2 border-b border-line text-sm">
        <Link
          href={href({ year: '', page: '' })}
          className={`px-3 py-2 border-b-2 -mb-px ${!year ? 'border-ink font-semibold' : 'border-transparent text-muted hover:text-ink'}`}
        >
          All years
        </Link>
        {allYears.map((y) => (
          <Link
            key={y}
            href={href({ year: String(y), page: '' })}
            className={`px-3 py-2 border-b-2 -mb-px font-mono ${String(y) === year ? 'border-ink font-semibold' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {y}
          </Link>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">
          <span className="font-mono text-ink">{total.toLocaleString('en-IN')}</span> paper{total === 1 ? '' : 's'}
          {pages > 1 && <> · page {page} of {pages}</>}
        </span>
        {active.map(([label, key]) => (
          <Link
            key={key}
            href={href({ [key]: '', page: '' })}
            className="inline-flex items-center gap-1.5 rounded border border-line bg-surface px-2 py-0.5 hover:border-bad"
            aria-label={`Remove filter ${label}`}
          >
            {label} <span aria-hidden className="text-muted">×</span>
          </Link>
        ))}
        {active.length > 1 && (
          <Link href="/papers" className="text-brand font-semibold hover:underline">Clear all</Link>
        )}
      </div>

      {error && (
        <p className="mt-6 text-bad text-sm">Could not load papers: {error.message}</p>
      )}

      {papers.length > 0 && (
        <div className="mt-4 bg-surface border border-line rounded-md">
          <div className="hidden md:grid grid-cols-[5rem_1fr_9rem_7rem] gap-4 px-4 py-2.5 border-b border-line eyebrow">
            <span>Code</span><span>Post and organisation</span><span>Exam date</span><span className="text-right">Paper</span>
          </div>
          <ul className="divide-y divide-line">
            {papers.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/paper/${p.slug}`}
                  className="group grid grid-cols-[1fr_auto] md:grid-cols-[5rem_1fr_9rem_7rem] gap-x-4 gap-y-0.5 px-4 py-3 hover:bg-bg"
                >
                  <span className="hidden md:block font-mono text-xs text-muted pt-1">{p.code}</span>
                  <span className="min-w-0">
                    <span className="block font-medium group-hover:text-brand">{p.post}</span>
                    <span className="block text-sm text-muted truncate">
                      {p.organisations?.name}
                      <span className="md:hidden"> · {p.exam_date_text ?? p.exam_year}</span>
                    </span>
                  </span>
                  <span className="hidden md:block text-sm text-muted pt-0.5">{p.exam_date_text ?? p.exam_year}</span>
                  <span className="text-sm text-right pt-0.5 whitespace-nowrap">
                    {p.paper_type === 'objective'
                      ? (p.question_count > 0
                          ? <span className="font-mono">{p.question_count} Qs</span>
                          : <span className="text-muted">Coming soon</span>)
                      : <span className="text-muted">{PAPER_TYPE_LABEL[p.paper_type]}</span>}
                    {!openAccess && p.access === 'free_sample' && (
                      <span className="block text-xs font-semibold text-ok">Free</span>
                    )}
                    {!openAccess && p.access === 'premium' && (
                      <span className="block text-xs font-semibold text-warn">Pass only</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {pages > 1 && (
        <nav className="mt-6 flex items-center justify-between text-sm" aria-label="Pages">
          {page > 1
            ? <Link href={href({ page: String(page - 1) })} className="btn btn-ghost">← Newer</Link>
            : <span />}
          <span className="text-muted font-mono">{page} / {pages}</span>
          {page < pages
            ? <Link href={href({ page: String(page + 1) })} className="btn btn-ghost">Older →</Link>
            : <span />}
        </nav>
      )}

      {!error && papers.length === 0 && (
        <div className="mt-8 border border-dashed border-line rounded-md p-8 text-center">
          <p className="font-medium">No papers match these filters.</p>
          <p className="mt-1 text-sm text-muted">
            Try a shorter search, or{' '}
            <Link href="/papers" className="text-brand font-semibold">clear all filters</Link>.
            {' '}Have this paper? <Link href="/contribute" className="text-brand font-semibold">Upload it</Link> for a week of free access.
          </p>
        </div>
      )}
    </div>
  );
}
