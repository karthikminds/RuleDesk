import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { PAPER_TYPE_LABEL, FOCUS_LABEL, type Paper } from '@/lib/types';
import { isOpenAccess } from '@/lib/trial';

export const metadata = { title: 'Papers library' };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function PapersPage({
  searchParams,
}: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q = one(sp.q)?.trim() ?? '';
  const org = one(sp.org) ?? '';
  const type = one(sp.type) ?? '';
  const focus = one(sp.focus) ?? '';
  const year = one(sp.year) ?? '';

  const supabase = await createClient();

  const { data: orgs } = await supabase
    .from('organisations').select('slug,name').order('name');

  let query = supabase
    .from('papers')
    .select('id,code,slug,title,post,exam_year,exam_date_text,paper_type,focus,access,question_count,has_answer_key,organisations(slug,name,ministry,category)')
    .order('exam_year', { ascending: false })
    .limit(200);

  if (type) query = query.eq('paper_type', type);
  if (focus) query = query.eq('focus', focus);
  if (year) query = query.eq('exam_year', Number(year));
  if (q) query = query.or(`title.ilike.%${q}%,post.ilike.%${q}%,code.ilike.%${q}%`);

  const [{ data, error }, openAccess] = await Promise.all([query, isOpenAccess(supabase)]);
  let papers = (data ?? []) as unknown as Paper[];
  if (org) papers = papers.filter((p) => p.organisations?.slug === org);

  const years = [...new Set(papers.map((p) => p.exam_year))].sort((a, b) => b - a);

  const chip = (label: string, key: string) => {
    const next = new URLSearchParams(
      Object.entries({ q, org, type, focus, year }).filter(([k, v]) => v && k !== key) as [string, string][],
    );
    return (
      <Link
        key={key + label}
        href={`/papers?${next.toString()}`}
        className="inline-flex items-center gap-1 rounded-full bg-brand text-white px-3 py-1 text-sm"
      >
        {label} <span aria-hidden>×</span>
      </Link>
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-2xl font-bold">Papers library</h1>

      <form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
        <label className="block lg:col-span-2">
          <span className="text-sm font-semibold">Search</span>
          <input
            name="q" defaultValue={q} type="search"
            placeholder="Post, title or paper code"
            className="mt-1 w-full rounded-xl border border-line px-3 py-2 bg-surface"
          />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Organisation</span>
          <select name="org" defaultValue={org} className="mt-1 w-full rounded-xl border border-line px-3 py-2 bg-surface">
            <option value="">All</option>
            {(orgs ?? []).map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Paper type</span>
          <select name="type" defaultValue={type} className="mt-1 w-full rounded-xl border border-line px-3 py-2 bg-surface">
            <option value="">All</option>
            <option value="objective">Objective</option>
            <option value="descriptive">Descriptive</option>
            <option value="skill_test">Skill test</option>
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Focus</span>
          <select name="focus" defaultValue={focus} className="mt-1 w-full rounded-xl border border-line px-3 py-2 bg-surface">
            <option value="">All</option>
            <option value="office">Office and clerical</option>
            <option value="technical">Technical and domain</option>
          </select>
        </label>
        <div className="flex gap-2 lg:col-span-5">
          <button className="rounded-xl bg-brand text-white font-semibold px-5 py-2">Apply filters</button>
          <Link href="/papers" className="rounded-xl border border-line px-5 py-2">Clear all</Link>
        </div>
      </form>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {q && chip(`“${q}”`, 'q')}
        {org && chip(orgs?.find((o) => o.slug === org)?.name ?? org, 'org')}
        {type && chip(PAPER_TYPE_LABEL[type as keyof typeof PAPER_TYPE_LABEL] ?? type, 'type')}
        {focus && chip(FOCUS_LABEL[focus as keyof typeof FOCUS_LABEL] ?? focus, 'focus')}
        {year && chip(year, 'year')}
        <span className="text-sm text-muted">{papers.length} papers</span>
      </div>

      {years.length > 1 && !year && (
        <div className="mt-3 flex flex-wrap gap-2">
          {years.map((y) => (
            <Link
              key={y}
              href={`/papers?${new URLSearchParams({ ...(q && { q }), ...(org && { org }), ...(type && { type }), ...(focus && { focus }), year: String(y) }).toString()}`}
              className="rounded-full border border-line bg-surface px-3 py-1 text-sm hover:border-brand"
            >
              {y}
            </Link>
          ))}
        </div>
      )}

      {error && (
        <p className="mt-6 text-bad text-sm">Could not load papers: {error.message}</p>
      )}

      <ul className="mt-5 space-y-3">
        {papers.map((p) => (
          <li key={p.id}>
            <Link
              href={`/paper/${p.slug}`}
              className="flex flex-wrap gap-4 items-center bg-surface border border-line rounded-2xl p-4 hover:border-brand transition-colors"
            >
              <div className="min-w-[220px] flex-1">
                <span className="font-semibold block">{p.title}</span>
                <span className="text-sm text-muted block">
                  {p.organisations?.name} · {p.post} · {p.exam_date_text ?? p.exam_year}
                </span>
                <span className="text-sm text-muted block">
                  {p.paper_type === 'objective'
                    ? `${p.question_count} question${p.question_count === 1 ? '' : 's'}`
                    : `${PAPER_TYPE_LABEL[p.paper_type]} paper`}
                  {p.has_answer_key && ' · answer key available'}
                </span>
              </div>
              <div className="flex items-center gap-2 ml-auto">
                {!openAccess && p.access === 'free_sample' && (
                  <span className="rounded-md bg-ok text-white px-2 py-0.5 text-xs font-bold">Free</span>
                )}
                {!openAccess && p.access === 'premium' && (
                  <span className="rounded-md bg-warn/15 text-warn px-2 py-0.5 text-xs font-bold">Pass only</span>
                )}
                <span className="rounded-xl bg-brand text-white font-semibold px-4 py-2 text-sm">Open</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      {!error && papers.length === 0 && (
        <p className="mt-8 text-muted">
          No published papers match these filters.{' '}
          <Link href="/papers" className="text-brand font-semibold">Clear all filters</Link>
        </p>
      )}
    </div>
  );
}
