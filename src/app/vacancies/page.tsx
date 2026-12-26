import { logSearch } from '@/lib/searchLog';
import Link from 'next/link';
import FilterForm from '@/components/FilterForm';
import Pager from '@/components/Pager';
import Select from '@/components/Select';
import ShareButtons from '@/components/ShareButtons';
import VacancyBrowser from '@/components/VacancyBrowser';
import { hasWords } from '@/lib/searchWords';
import { ALL_ADVERTS, ISSUES, todayIST } from '@/lib/vacancies';
import { GROUPS } from '@/lib/vacancyGroups';
import { BUCKETS, vacancyItems, type Bucket, type VacancyItem } from '@/lib/vacancyList';

const shortTitle = (t: string) => t.replace(/^Employment News,\s*/, '');
/** 'a, b and c'. */
const listed = (names: string[]) => names.join(', ').replace(/, ([^,]*)$/, ' and $1');
const ISSUE_NAMES = listed(ISSUES.map((i) => shortTitle(i.title)));

export const metadata = {
  title: 'Employment vacancies',
  description:
    `Latest central government job vacancies from Employment News, ${ISSUE_NAMES}, closing soonest first, with posts, last dates and full details.`,
  alternates: { canonical: '/vacancies' },
};

// The status of each last date is worked out on each visit, so it never goes stale.
export const dynamic = 'force-dynamic';

const PAGE_SIZE = 9;

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/** The choices in "Any last date". */
const LAST: Record<string, { label: string; test: (v: VacancyItem) => boolean }> = {
  7: { label: 'Within 7 days', test: (v) => v.bucket === 'week' },
  30: { label: 'Within 30 days', test: (v) => v.left !== null && v.left >= 0 && v.left <= 30 },
  none: { label: 'No fixed date', test: (v) => v.bucket === 'days' || v.bucket === 'notice' },
  closed: { label: 'Closed', test: (v) => v.bucket === 'closed' },
};
const isOpen = (v: VacancyItem) => v.bucket !== 'closed';

export default async function VacanciesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q = one(sp.q).trim().slice(0, 80);
  // Links shared before Dec 24 2026 used ?show=soon and ?show=steno.
  const show = one(sp.show);
  const lastRaw = one(sp.last) || (show === 'soon' ? '7' : '');
  const last = Object.hasOwn(LAST, lastRaw) ? lastRaw : '';
  const groupRaw = one(sp.group);
  const group = GROUPS.some((g) => g.key === groupRaw) ? groupRaw : '';
  const steno = one(sp.steno) === '1' || show === 'steno' ? '1' : '';

  const all = vacancyItems(todayIST());
  const list = all.filter((v) => (last ? LAST[last].test(v) : isOpen(v))
    && (!group || v.group === group) && (!steno || v.steno)
    && hasWords(v.text, q));

  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(Number(one(sp.page))) || 1), pages);
  const rows = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  if (q && page === 1 && !last && !group && !steno) logSearch('vacancies', q, list.length);

  const sections = (Object.keys(BUCKETS) as Bucket[])
    .map((b) => ({ title: BUCKETS[b], rows: rows.filter((v) => v.bucket === b) }))
    .filter((s) => s.rows.length > 0);

  const open = all.filter(isOpen);
  const count = (test: (v: VacancyItem) => boolean, from = all) => from.filter(test).length;
  const filtered = Boolean(q || last || group || steno);
  const href = (p: number) => {
    const s = new URLSearchParams(
      Object.entries({ q, last, group, steno, page: p > 1 ? String(p) : '' }).filter(([, v]) => v),
    ).toString();
    return `/vacancies${s ? `?${s}` : ''}#list`;
  };

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6 pt-3.5 pb-3 sm:pt-[1.125rem] sm:pb-4">
          <h1 className="text-[1.4375rem] sm:text-[1.75rem] leading-tight">Latest government vacancies</h1>
          <p className="mt-1 text-sm text-muted">From Employment News, {ISSUE_NAMES}.</p>
          <FilterForm action="/vacancies" className="fl-v" placeholder="Search organisation or post"
            values={{ q, last, group, steno }}>
            <Select name="last" label="Any last date" value={last}
              options={Object.entries(LAST).map(([k, o]) => [k, `${o.label} (${count(o.test)})`])} />
            <Select name="group" label="All recruiters" value={group}
              options={GROUPS.map((g) => [g, count((v) => v.group === g.key, open)] as const)
                .filter(([, c]) => c > 0).map(([g, c]) => [g.key, `${g.title} (${c})`])} />
            <label className="fl-tick">
              <input type="checkbox" name="steno" value="1" defaultChecked={Boolean(steno)} />Steno &amp; clerical
            </label>
          </FilterForm>
        </div>
      </div>

      <div id="list" className="mx-auto max-w-7xl px-3.5 sm:px-6">
        <div className="li">
          <span>
            <b>{list.length}</b> {last === 'closed' ? 'closed' : 'open'} vacancy {list.length === 1 ? 'notice' : 'notices'}
          </span>
          {filtered
            ? <Link href="/vacancies" scroll={false} className="font-semibold text-brand hover:underline">Clear filters</Link>
            : <span>Closing soonest first</span>}
        </div>

        {list.length === 0 ? (
          <div className="card p-8 text-center text-sm text-muted">
            <p className="text-base font-semibold text-ink">No vacancy matches this</p>
            <p>Try another word, or clear the filters.</p>
          </div>
        ) : (
          <VacancyBrowser groups={sections} />
        )}
        <Pager page={page} pages={pages} href={href} />

        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 pb-2">
          <p className="max-w-3xl flex-1 basis-80 text-[0.8125rem] text-muted">
            Source: Employment News, {ISSUES.map((i) => `${shortTitle(i.title)} (${i.volume})`).join('; ')}.
            RuleDesk lists these openings for information only and is not the recruiting body. The
            official notification decides eligibility, dates and how to apply.
          </p>
          <ShareButtons
            title="Employment vacancies"
            text={`All ${ALL_ADVERTS.length} job vacancies from Employment News, ${ISSUE_NAMES}, with last dates and full details, on RuleDesk:`}
            path="/vacancies"
          />
        </div>
      </div>
    </>
  );
}
