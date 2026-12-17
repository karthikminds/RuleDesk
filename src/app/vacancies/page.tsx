import Link from 'next/link';
import Icon from '@/components/Icon';
import { safeLink, showDate, vacancyLists, type Vacancy } from '@/lib/vacancies';

export const metadata = {
  title: 'Employment vacancies',
  description:
    'Current central government and institutional job vacancies: post, number of posts, pay level, qualification, age limit and last date, with the official notification.',
  alternates: { canonical: '/vacancies' },
};

// "Closes in N days" is worked out on each visit, so it never goes stale.
export const dynamic = 'force-dynamic';

function closesIn(days: number) {
  if (days === 0) return <span className="tag tag-bad">Closes today</span>;
  if (days <= 7) return <span className="tag tag-warn">{days === 1 ? 'Closes tomorrow' : `Closes in ${days} days`}</span>;
  return <span className="tag tag-ok">Open</span>;
}

function Row({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-sm text-ink-2 break-words">{value}</dd>
    </div>
  );
}

function VacancyCard({ v, days, closed = false }: { v: Vacancy; days: number; closed?: boolean }) {
  const link = safeLink(v.link);
  return (
    <article className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm text-muted">{v.organisation}</p>
          <h2 className="mt-0.5 text-lg font-bold text-ink">{v.post}</h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {closed ? <span className="tag tag-muted">Closed</span> : closesIn(days)}
          {v.posts && <span className="tag tag-brand">Posts: {v.posts}</span>}
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
        <Row label="Last date" value={showDate(v.lastDate)} />
        <Row label="Pay" value={v.pay} />
        <Row label="Qualification" value={v.qualification} />
        <Row label="Age limit" value={v.age} />
        <Row label="Place of posting" value={v.location} />
        <Row label="How to apply" value={v.mode} />
        <Row label="Notified in" value={v.source} />
      </dl>

      {v.note && <p className="mt-3 text-sm text-muted">{v.note}</p>}

      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer nofollow"
          className="btn btn-outline btn-sm mt-4">
          Official notification <Icon name="arrow" size={15} />
        </a>
      )}
    </article>
  );
}

export default function VacanciesPage() {
  const { open, closed } = vacancyLists();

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
            Current openings in central government offices and institutions, with the post, pay,
            eligibility and last date in one place. Always read the official notification before
            you apply.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-6">
        {open.length === 0 ? (
          <div className="card p-6 sm:p-8 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-teal-soft text-teal">
              <Icon name="briefcase" size={24} />
            </span>
            <p className="mt-3 font-semibold text-ink">New vacancies will be listed here soon.</p>
            <p className="mt-1 text-sm text-muted">
              Meanwhile, practise with previous question papers for the posts you are aiming for.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link href="/papers" className="btn btn-primary btn-sm">Browse question papers</Link>
              <Link href="/pay-calculator" className="btn btn-ghost btn-sm">Pay calculator</Link>
            </div>
          </div>
        ) : (
          <>
            <p className="mb-3 text-sm text-muted">
              {open.length === 1 ? '1 vacancy open' : `${open.length} vacancies open`}, closing soonest first.
            </p>
            <div className="grid gap-3">
              {open.map(({ v, days }) => <VacancyCard key={v.id} v={v} days={days} />)}
            </div>
          </>
        )}

        {closed.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-3 text-lg font-bold text-ink">Recently closed</h2>
            <div className="grid gap-3 opacity-80">
              {closed.map(({ v, days }) => <VacancyCard key={v.id} v={v} days={days} closed />)}
            </div>
          </section>
        )}

        <p className="mt-6 text-xs text-muted">
          RuleDesk lists these openings for information only and is not the recruiting body. The
          official notification decides eligibility, dates and how to apply.
        </p>
      </div>
    </>
  );
}
