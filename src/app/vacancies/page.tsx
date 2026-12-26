import { logSearch } from '@/lib/searchLog';
import Link from 'next/link';
import FilterForm from '@/components/FilterForm';
import Pager from '@/components/Pager';
import Select from '@/components/Select';
import ShareButtons from '@/components/ShareButtons';
import { RememberList } from '@/components/BackToList';
import VacancyRows from '@/components/VacancyRows';
import { hasWords } from '@/lib/searchWords';
import { ALL_ADVERTS, ISSUES, todayIST } from '@/lib/vacancies';
import { GROUPS } from '@/lib/vacancyGroups';
import { BUCKETS, vacancyItems, type Bucket, type VacancyItem } from '@/lib/vacancyList';
<<<<<<< HEAD
import { ALL_INDIA, PLACE_CHOICES, inPlace, placeText } from '@/lib/vacancyPlace';
=======
import { ALL_INDIA, PLACE_CHOICES, inPlace } from '@/lib/vacancyPlace';
>>>>>>> vacancy-page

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
  // Links shared before Dec 24 2026 used ?show=soon. Older ?show=steno and ?steno=1 links open the whole list.
  const lastRaw = one(sp.last) || (one(sp.show) === 'soon' ? '7' : '');
  const last = Object.hasOwn(LAST, lastRaw) ? lastRaw : '';
  const groupRaw = one(sp.group);
  const group = GROUPS.some((g) => g.key === groupRaw) ? groupRaw : '';
<<<<<<< HEAD
  const steno = one(sp.steno) === '1' || show === 'steno' ? '1' : '';
=======
>>>>>>> vacancy-page
  const place = PLACE_CHOICES.find((p) => p.key === one(sp.state));
  const state = place?.key ?? '';
  /** The chosen state, when it is one: its own posts come first, then the All India posts. */
  const home = place && place.code && place.code !== ALL_INDIA ? place : null;

  const all = vacancyItems(todayIST());
  const found = all.filter((v) => (last ? LAST[last].test(v) : isOpen(v))
<<<<<<< HEAD
    && (!group || v.group === group) && (!steno || v.steno)
=======
    && (!group || v.group === group)
>>>>>>> vacancy-page
    && hasWords(v.text, q));
  const own = place ? found.filter((v) => inPlace(v.states, place.code)) : found;
  const wide = home ? found.filter((v) => inPlace(v.states, ALL_INDIA) && !own.includes(v)) : [];
  const unplaced = home ? found.filter((v) => !v.states.length).length : 0;
  const list = [...own, ...wide];

  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(Number(one(sp.page))) || 1), pages);
  const rows = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
<<<<<<< HEAD
  if (q && page === 1 && !last && !group && !steno && !state) logSearch('vacancies', q, list.length);
=======
  if (q && page === 1 && !last && !group && !state) logSearch('vacancies', q, list.length);
>>>>>>> vacancy-page

  const kind = last === 'closed' ? 'closed' : 'open';
  const notices = (n: number) => (n === 1 ? 'notice' : 'notices');
  const sections = home
    ? [
      {
        title: `Posts in ${home.label}`,
        empty: own.length || page > 1 ? '' : `No ${kind} notice here now. All India posts are below.`,
<<<<<<< HEAD
        rows: rows.filter((v) => own.includes(v)).map((v) => ({ ...v, place: placeText(v.states, true, home.code) })),
=======
        rows: rows.filter((v) => own.includes(v)),
>>>>>>> vacancy-page
      },
      { title: 'All India posts', note: 'posting can be in any state', empty: '', rows: rows.filter((v) => wide.includes(v)) },
    ].filter((s) => s.rows.length > 0 || s.empty)
    : (Object.keys(BUCKETS) as Bucket[])
      .map((b) => ({ title: BUCKETS[b], rows: rows.filter((v) => v.bucket === b) }))
      .filter((s) => s.rows.length > 0);

  const open = all.filter(isOpen);
  const count = (test: (v: VacancyItem) => boolean, from = all) => from.filter(test).length;
<<<<<<< HEAD
  const filtered = Boolean(q || state || last || group || steno);
  const href = (p: number, at = state) => {
    const s = new URLSearchParams(
      Object.entries({ q, state: at, last, group, steno, page: p > 1 ? String(p) : '' }).filter(([, v]) => v),
=======
  const filtered = Boolean(q || state || last || group);
  const href = (p: number, at = state) => {
    const s = new URLSearchParams(
      Object.entries({ q, state: at, last, group, page: p > 1 ? String(p) : '' }).filter(([, v]) => v),
>>>>>>> vacancy-page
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
<<<<<<< HEAD
            values={{ q, state, last, group, steno }}>
=======
            values={{ q, state, last, group }}>
>>>>>>> vacancy-page
            <Select name="state" label="All states" value={state}
              options={PLACE_CHOICES.map((p) => [p.key, `${p.label} (${count((v) => inPlace(v.states, p.code), open)})`])} />
            <Select name="last" label="Any last date" value={last}
              options={Object.entries(LAST).map(([k, o]) => [k, `${o.label} (${count(o.test)})`])} />
            <Select name="group" label="All recruiters" value={group}
              options={GROUPS.map((g) => [g, count((v) => v.group === g.key, open)] as const)
                .filter(([, c]) => c > 0).map(([g, c]) => [g.key, `${g.title} (${c})`])} />
          </FilterForm>
        </div>
      </div>

      <div id="list" className="mx-auto max-w-7xl px-3.5 sm:px-6">
        <RememberList href={href(page)} />
        <div className="li">
          {home ? (
            <span><b>{own.length}</b> {kind} {notices(own.length)} in {home.label}, and <b>{wide.length}</b> All India</span>
          ) : (
            <span>
              <b>{list.length}</b> {kind} {place?.code ? 'All India' : 'vacancy'} {notices(list.length)}
              {place && !place.code && ' with no place given'}
            </span>
          )}
          {filtered
            ? <Link href="/vacancies" scroll={false} className="shrink-0 font-semibold text-brand hover:underline">Clear filters</Link>
            : <span>Closing soonest first</span>}
        </div>

        {list.length === 0 ? (
          <div className="card p-8 text-center text-sm text-muted">
            <p className="text-base font-semibold text-ink">No vacancy matches this</p>
            <p>Try another word, or clear the filters.</p>
          </div>
        ) : (
          <VacancyRows groups={sections} />
        )}
        {unplaced > 0 && list.length > 0 && page === pages && (
          <p className="pt-3 text-[0.8125rem] text-muted">
            {unplaced} more {notices(unplaced)} {unplaced === 1 ? 'does' : 'do'} not say where the job is.{' '}
            <Link href={href(1, 'not-given')} className="font-semibold text-brand hover:underline">
              Show {unplaced === 1 ? 'it' : 'them'}
            </Link>
          </p>
        )}
        <Pager page={page} pages={pages} href={(p) => href(p)} />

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
