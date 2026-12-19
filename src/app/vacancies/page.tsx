import Link from 'next/link';
import { StatusTag } from '@/components/VacancyBits';
import ShareButtons from '@/components/ShareButtons';
import {
  CURRENT_ISSUE, ISSUES, advertHref, findIssue, issueHref, statusOf, todayIST, type Advert,
} from '@/lib/vacancies';

export const metadata = {
  title: 'Employment vacancies',
  description:
    `Central government job vacancies from ${CURRENT_ISSUE.title}: post, vacancies, eligibility, age limit, last date and the official website, in tables.`,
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
}: { searchParams: Promise<{ show?: string; issue?: string }> }) {
  const sp = await searchParams;
  const show: Show = sp.show === 'steno' || sp.show === 'soon' ? sp.show : 'all';
  const today = todayIST();
  const issue = findIssue(sp.issue) ?? CURRENT_ISSUE;
  const isCurrent = issue === CURRENT_ISSUE;
  const base = issueHref(issue);
  const withShow = (key: Show) =>
    key === 'all' ? base : `${base}${base.includes('?') ? '&' : '?'}show=${key}`;
  const all = issue.adverts;

  const closingSoon = (a: Advert) => ['today', 'soon'].includes(statusOf(a, today).status);
  const soonCount = all.filter(closingSoon).length;
  const stenoCount = all.filter((a) => a.star).length;
  const list = all.filter((a) => (show === 'steno' ? a.star : show === 'soon' ? closingSoon(a) : true));

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-6xl px-4 pt-5 pb-6">
          <nav className="text-sm text-muted flex gap-2" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-brand">Home</Link><span aria-hidden>›</span>
            <span className="text-brand">Employment vacancies</span>
          </nav>
          <h1 className="mt-3 text-2xl sm:text-3xl">Employment vacancies</h1>
          <p className="text-muted mt-2 max-w-2xl">
            Every recruitment advertisement in {issue.title} ({issue.volume}), with the post,
            vacancies, eligibility, age limit, last date and official website. Always read the
            official notification before you apply.
          </p>
          <div className="mt-3">
            <ShareButtons
              title="Employment vacancies"
              text={`All ${all.length} job vacancies from ${issue.title}, with last dates and full details, on RuleDesk:`}
              path={base}
            />
          </div>

          {ISSUES.length > 1 && (
            <nav className="mt-4 flex flex-wrap items-center gap-2" aria-label="Employment News issues">
              <span className="text-sm text-muted">Issue:</span>
              {ISSUES.map((i) => (
                <Link key={i.key} href={issueHref(i)} scroll={false}
                  aria-current={i === issue ? 'page' : undefined}
                  className={`chip ${i === issue ? 'on' : ''}`}>
                  {i.title.replace(/^Employment News,\s*/, '')}{i === CURRENT_ISSUE ? ' (latest)' : ''}
                </Link>
              ))}
            </nav>
          )}
          {!isCurrent && (
            <p className="mt-3 text-sm text-ink-2">
              This is an earlier issue. <Link href="/vacancies" className="font-semibold text-brand hover:underline">See the latest issue</Link>.
            </p>
          )}

          <div className="mt-4 grid max-w-xl grid-cols-3 gap-2">
            <div className="card px-3 py-2.5">
              <p className="text-xl font-bold text-ink">{all.length}</p>
              <p className="text-xs text-muted">Advertisements</p>
            </div>
            <div className="card px-3 py-2.5">
              <p className="text-xl font-bold text-ink">{stenoCount}</p>
              <p className="text-xs text-muted">Steno & clerical</p>
            </div>
            <div className="card px-3 py-2.5">
              <p className="text-xl font-bold text-ink">{soonCount}</p>
              <p className="text-xs text-muted">Closing in 7 days</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-6">
        <section id="list" className="scroll-mt-24">
          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <Link key={f.key} href={withShow(f.key)}
                scroll={false} className={`chip ${show === f.key ? 'on' : ''}`}>
                {f.label}
              </Link>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">
            Showing {list.length} of {all.length}. Tap a name to open its full details.
          </p>

          {list.length === 0 ? (
            <div className="card mt-3 p-6 text-center text-sm text-muted">
              Nothing in this list right now.
            </div>
          ) : (
            <div className="card mt-3 overflow-x-auto">
              <table className="w-full min-w-[28rem] border-collapse text-sm">
                <thead>
                  <tr className="bg-bg text-left text-xs uppercase tracking-wide text-muted">
                    <th scope="col" className="w-11 px-3 py-2.5 font-semibold">#</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Organisation and post</th>
                    <th scope="col" className="hidden w-24 px-3 py-2.5 font-semibold sm:table-cell">Vacancies</th>
                    <th scope="col" className="w-36 px-3 py-2.5 font-semibold sm:w-48">Last date</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((a) => {
                    const { status, days } = statusOf(a, today);
                    return (
                      <tr key={a.n} id={`ad-${a.n}`}
                        className={`border-t border-line align-top ${status === 'closed' ? 'opacity-60' : ''}`}>
                        <td className="px-3 py-2.5 text-muted">
                          {a.n}
                        </td>
                        <td className="px-3 py-2.5">
                          <Link href={advertHref(a)} className="font-semibold text-ink hover:text-brand">{a.org}</Link>
                          <p className="mt-0.5 text-ink-2">{a.post}</p>
                          <p className="mt-0.5 text-xs text-muted sm:hidden">Vacancies: {a.vac}</p>
                          <Link href={advertHref(a)} className="mt-1 inline-block text-xs font-semibold text-brand hover:underline">
                            Full details →
                          </Link>
                        </td>
                        <td className="hidden px-3 py-2.5 text-ink-2 sm:table-cell">{a.vac}</td>
                        <td className="px-3 py-2.5">
                          <p className="text-ink-2">{a.last}</p>
                          <div className="mt-1"><StatusTag status={status} days={days} /></div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="mt-6 text-xs text-muted">
          Source: {issue.title} ({issue.volume}). RuleDesk lists these openings for information
          only and is not the recruiting body. The official notification decides eligibility,
          dates and how to apply. A website opens as a link only where the advertisement gives a
          secure (https) address; other addresses are shown as text.
        </p>
      </div>
    </>
  );
}
