import { logSearch } from '@/lib/searchLog';
import Link from 'next/link';
import { StatusTag } from '@/components/VacancyBits';
import ShareButtons from '@/components/ShareButtons';
import { ALL_ADVERTS, ISSUES, advertHref, issueOf, statusOf, todayIST, type Advert } from '@/lib/vacancies';
import { GROUPS, groupOf, postCount } from '@/lib/vacancyGroups';

const shortTitle = (t: string) => t.replace(/^Employment News,\s*/, '');
const ISSUE_NAMES = ISSUES.map((i) => shortTitle(i.title)).join(' and ');

export const metadata = {
  title: 'Employment vacancies',
  description:
    `Latest central government job vacancies from Employment News, ${ISSUE_NAMES}, grouped by recruiter, with posts, last dates and full details.`,
  alternates: { canonical: '/vacancies' },
};

// The status of each last date is worked out on each visit, so it never goes stale.
export const dynamic = 'force-dynamic';

type Show = 'all' | 'steno' | 'soon';
const FILTERS: { key: Show; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'steno', label: 'Steno & clerical' },
  { key: 'soon', label: 'Closing within 7 days' },
];

export default async function VacanciesPage({
  searchParams,
}: { searchParams: Promise<{ show?: string; q?: string }> }) {
  const sp = await searchParams;
  const show: Show = sp.show === 'steno' || sp.show === 'soon' ? sp.show : 'all';
  const q = (sp.q ?? '').trim().slice(0, 80);
  const ql = q.toLowerCase();
  const today = todayIST();

  const href = (key: Show) => {
    const p = new URLSearchParams();
    if (key !== 'all') p.set('show', key);
    if (q) p.set('q', q);
    const s = p.toString();
    return s ? `/vacancies?${s}` : '/vacancies';
  };
  const closingSoon = (a: Advert) => ['today', 'soon'].includes(statusOf(a, today).status);
  const list = ALL_ADVERTS.filter((a) =>
    (show === 'steno' ? a.star : show === 'soon' ? closingSoon(a) : true) &&
    (!ql || `${a.org} ${a.post}`.toLowerCase().includes(ql)));
  if (q && show === 'all') logSearch('vacancies', q, list.length);
  const groups = GROUPS.map((g) => ({ ...g, rows: list.filter((a) => groupOf(a) === g.key) }))
    .filter((g) => g.rows.length > 0);

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-6xl px-4 pt-5 pb-5">
          <nav className="text-sm text-muted flex gap-2" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-brand">Home</Link><span aria-hidden>›</span>
            <span className="text-brand">Employment vacancies</span>
          </nav>
          <h1 className="mt-3 text-2xl sm:text-3xl">Latest government vacancies</h1>
          <p className="text-muted mt-2 max-w-2xl">
            Every recruitment advertisement in Employment News, {ISSUE_NAMES}, grouped by type of
            recruiter. Open a row&apos;s details for qualification, age limit and the official notice.
          </p>
          <div className="mt-3">
            <ShareButtons
              title="Employment vacancies"
              text={`All ${ALL_ADVERTS.length} job vacancies from Employment News, ${ISSUE_NAMES}, with last dates and full details, on RuleDesk:`}
              path="/vacancies"
            />
          </div>

          <form action="/vacancies" method="get" role="search" className="mt-4 flex max-w-xl gap-2">
            {show !== 'all' && <input type="hidden" name="show" value={show} />}
            <input type="search" name="q" defaultValue={q} maxLength={80}
              placeholder="Search organisation or post" aria-label="Search vacancies"
              className="min-w-0 flex-1 rounded-lg border border-line-strong bg-input px-3 py-2 text-base text-ink" />
            <button type="submit" className="btn btn-primary shrink-0">Search</button>
          </form>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <Link key={f.key} href={href(f.key)} scroll={false}
                className={`chip ${show === f.key ? 'on' : ''}`}>
                {f.label}
              </Link>
            ))}
            {q && (
              <Link href={show === 'all' ? '/vacancies' : `/vacancies?show=${show}`} scroll={false}
                className="text-sm font-semibold text-brand hover:underline">
                Clear search
              </Link>
            )}
          </div>

          {groups.length > 0 && (
            <nav className="mt-4 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible" aria-label="Jump to a group">
              {groups.map((g) => (
                <a key={g.key} href={`#g-${g.key}`}
                  className="shrink-0 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink-2 hover:border-brand hover:text-brand">
                  {g.title}<b className="ml-1.5 text-brand">{g.rows.length}</b>
                </a>
              ))}
            </nav>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-4">
        <p className="text-sm text-muted">
          Showing {list.length} of {ALL_ADVERTS.length}{q ? ` for “${q}”` : ''}.
        </p>

        {groups.length === 0 ? (
          <div className="card mt-3 p-6 text-center text-sm text-muted">
            No vacancy matches this search.
          </div>
        ) : groups.map((g) => (
          <section key={g.key} id={`g-${g.key}`} className="mt-6 scroll-mt-24">
            <h2 className="flex items-baseline gap-2 text-xl">
              {g.title}
              <span className="text-sm font-normal text-muted">
                {g.rows.length} advertisement{g.rows.length > 1 ? 's' : ''}
              </span>
            </h2>
            <div className="card mt-2 overflow-x-auto">
              <table className="vtable w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted-soft text-left text-xs text-muted">
                    <th scope="col" className="px-3 py-2.5 font-semibold">Organisation</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Post</th>
                    <th scope="col" className="w-44 px-3 py-2.5 font-semibold">Last date</th>
                    <th scope="col" className="w-32 px-3 py-2.5 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((a) => {
                    const { status, days } = statusOf(a, today);
                    const count = postCount(a.vac);
                    return (
                      <tr key={`${issueOf(a).key}-${a.n}`}
                        className={`align-top ${status === 'closed' ? 'opacity-60' : ''}`}>
                        <td data-l="Organisation" className="border-t border-line px-3 py-2.5 font-semibold text-ink">{a.org}</td>
                        <td data-l="Post" className="border-t border-line px-3 py-2.5 text-ink-2">
                          {a.post}
                          {count && <span className="mt-0.5 block text-xs text-muted">{count}</span>}
                        </td>
                        <td data-l="Last date" className="border-t border-line px-3 py-2.5 text-ink-2">
                          {a.last}
                          <div className="mt-1"><StatusTag status={status} days={days} /></div>
                        </td>
                        <td data-l="Details" className="border-t border-line px-3 py-2.5">
                          <Link href={advertHref(a)} className="whitespace-nowrap font-semibold text-brand hover:underline">
                            View details →
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ))}

        <p className="mt-8 text-xs text-muted">
          Source: Employment News, {ISSUES.map((i) => `${shortTitle(i.title)} (${i.volume})`).join(' and ')}.
          RuleDesk lists these openings for information only and is not the recruiting body. The
          official notification decides eligibility, dates and how to apply.
        </p>
      </div>
    </>
  );
}
