import Link from 'next/link';
import {
  CURRENT_ISSUE, linkText, safeLink, statusOf, todayIST,
  type Advert, type Status,
} from '@/lib/vacancies';

export const metadata = {
  title: 'Employment vacancies',
  description:
    'Central government job vacancies from Employment News, 12–18 December 2026: post, vacancies, eligibility, age limit, last date and the official website, in tables.',
  alternates: { canonical: '/vacancies' },
};

// The status of each last date is worked out on each visit, so it never goes stale.
export const dynamic = 'force-dynamic';

type Show = 'all' | 'steno' | 'soon';
const FILTERS: { key: Show; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'steno', label: '⭐ Steno & clerical' },
  { key: 'soon', label: 'Closing within 7 days' },
];

function StatusTag({ status, days }: { status: Status; days: number | null }) {
  switch (status) {
    case 'closed': return <span className="tag tag-muted">Closed</span>;
    case 'today': return <span className="tag tag-bad">Closes today</span>;
    case 'soon':
      return <span className="tag tag-warn">{days === 1 ? 'Closes tomorrow' : `${days} days left`}</span>;
    case 'open': return <span className="tag tag-ok">Open</span>;
    default: return <span className="tag tag-brand">See last date</span>;
  }
}

function Website({ site }: { site: string }) {
  const link = safeLink(site);
  if (!link) return <span className="break-words">{site}</span>;
  return (
    <a href={link} target="_blank" rel="noopener noreferrer nofollow"
      className="break-all font-medium text-brand hover:underline">
      {linkText(site)}
    </a>
  );
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <tr className="border-t border-line first:border-t-0">
      <th scope="row"
        className="w-[34%] bg-bg px-3 py-2.5 text-left align-top text-xs font-semibold text-muted sm:w-44 sm:text-sm">
        {label}
      </th>
      <td className="px-3 py-2.5 align-top text-sm text-ink-2 break-words">{children}</td>
    </tr>
  );
}

function AdvertDetail({ a, today }: { a: Advert; today: string }) {
  const { status, days } = statusOf(a, today);
  return (
    <section id={`ad-${a.n}`} className="card scroll-mt-24 overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-muted">
            #{String(a.n).padStart(3, '0')}
            {a.star && <span className="ml-2 text-warn">⭐ Steno / clerical</span>}
          </p>
          <h3 className="mt-0.5 text-base font-bold text-ink sm:text-lg">{a.org}</h3>
        </div>
        <StatusTag status={status} days={days} />
      </header>
      <table className="w-full table-fixed border-collapse">
        <tbody>
          <DetailRow label="Post(s)">{a.post}</DetailRow>
          <DetailRow label="Total vacancies">{a.vac}</DetailRow>
          <DetailRow label="Eligibility">{a.elig}</DetailRow>
          <DetailRow label="Age limit">{a.age}</DetailRow>
          <DetailRow label="Last date to apply">
            <span className="font-semibold text-ink">{a.last}</span>
          </DetailRow>
          <DetailRow label="Official website"><Website site={a.site} /></DetailRow>
          <DetailRow label="Employment News">Page {a.page}</DetailRow>
        </tbody>
      </table>
      <div className="border-t border-line px-4 py-2 text-right">
        <a href="#list" className="text-xs font-medium text-brand hover:underline">Back to the list ↑</a>
      </div>
    </section>
  );
}

export default async function VacanciesPage({
  searchParams,
}: { searchParams: Promise<{ show?: string }> }) {
  const sp = await searchParams;
  const show: Show = sp.show === 'steno' || sp.show === 'soon' ? sp.show : 'all';
  const today = todayIST();
  const issue = CURRENT_ISSUE;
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

          <div className="mt-4 grid max-w-xl grid-cols-3 gap-2">
            <div className="card px-3 py-2.5">
              <p className="text-xl font-bold text-ink">{all.length}</p>
              <p className="text-xs text-muted">Advertisements</p>
            </div>
            <div className="card px-3 py-2.5">
              <p className="text-xl font-bold text-ink">{stenoCount}</p>
              <p className="text-xs text-muted">⭐ Steno & clerical</p>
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
              <Link key={f.key} href={f.key === 'all' ? '/vacancies' : `/vacancies?show=${f.key}`}
                scroll={false} className={`chip ${show === f.key ? 'on' : ''}`}>
                {f.label}
              </Link>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">
            Showing {list.length} of {all.length}. Tap a name for the full details.
            ⭐ marks steno, clerical, PA, PS and assistant posts.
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
                      <tr key={a.n}
                        className={`border-t border-line align-top ${status === 'closed' ? 'opacity-60' : ''}`}>
                        <td className="px-3 py-2.5 text-muted">
                          {a.n}
                          {a.star && <span className="block text-xs" title="Steno or clerical post">⭐</span>}
                        </td>
                        <td className="px-3 py-2.5">
                          <a href={`#ad-${a.n}`} className="font-semibold text-ink hover:text-brand">{a.org}</a>
                          <p className="mt-0.5 text-ink-2">{a.post}</p>
                          <p className="mt-0.5 text-xs text-muted sm:hidden">Vacancies: {a.vac}</p>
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

        {list.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-3 text-lg font-bold text-ink">Full details</h2>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              {list.map((a) => <AdvertDetail key={a.n} a={a} today={today} />)}
            </div>
          </section>
        )}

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
