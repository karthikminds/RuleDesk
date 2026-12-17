import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import { StatusTag, Website } from '@/components/VacancyBits';
import ShareButtons from '@/components/ShareButtons';
import {
  CURRENT_ISSUE, advertHref, advertSlug, findAdvert, safeLink, statusOf, todayIST,
} from '@/lib/vacancies';

// The status of the last date is worked out on each visit, so it never goes stale.
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ slug: string }> };

const num = (n: number) => String(n).padStart(3, '0');

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const a = findAdvert((await params).slug);
  if (!a) return { title: 'Vacancy not found' };
  return {
    title: `${a.org} vacancy`,
    description: `${a.post}. Vacancies: ${a.vac}. Last date: ${a.last}. From ${CURRENT_ISSUE.title}.`.slice(0, 300),
    alternates: { canonical: advertHref(a) },
  };
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <tr className="border-t border-line first:border-t-0">
      <th scope="row"
        className="w-[36%] bg-bg px-3 py-3 text-left align-top text-xs font-semibold text-muted sm:w-52 sm:px-4 sm:text-sm">
        {label}
      </th>
      <td className="px-3 py-3 align-top text-sm text-ink-2 break-words sm:px-4 sm:text-[0.95rem]">{children}</td>
    </tr>
  );
}

export default async function VacancyPage({ params }: Params) {
  const { slug } = await params;
  const a = findAdvert(slug);
  if (!a) notFound();
  if (slug !== advertSlug(a)) permanentRedirect(advertHref(a));

  const issue = CURRENT_ISSUE;
  const { status, days } = statusOf(a, todayIST());
  const link = safeLink(a.site);
  const i = issue.adverts.indexOf(a);
  const prev = i > 0 ? issue.adverts[i - 1] : null;
  const next = i < issue.adverts.length - 1 ? issue.adverts[i + 1] : null;

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-4xl px-4 pt-5 pb-6">
          <nav className="text-sm text-muted flex flex-wrap gap-2" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-brand">Home</Link><span aria-hidden>›</span>
            <Link href="/vacancies" className="hover:text-brand">Employment vacancies</Link><span aria-hidden>›</span>
            <span className="text-brand">#{num(a.n)}</span>
          </nav>
          <p className="mt-4 flex flex-wrap items-center gap-2 text-sm font-semibold text-muted">
            <span>Advertisement #{num(a.n)}</span>
            <StatusTag status={status} days={days} />
          </p>
          <h1 className="mt-2 text-2xl sm:text-3xl">{a.org}</h1>
          <p className="mt-2 text-ink-2 max-w-3xl">{a.post}</p>
          <p className="mt-2 text-sm text-muted">{issue.title} ({issue.volume}), page {a.page}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {link && (
              <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-primary btn-sm">
                Open the official website ↗
              </a>
            )}
            <ShareButtons
              title={`${a.org} vacancy`}
              text={`${a.org}: ${a.post.length > 120 ? `${a.post.slice(0, 117)}...` : a.post}. Last date: ${a.last}. Full details on RuleDesk:`}
              path={advertHref(a)}
            />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 py-6">
        <div className="card overflow-hidden">
          <table className="w-full table-fixed border-collapse">
            <caption className="sr-only">Details of advertisement {a.n}</caption>
            <tbody>
              <Row label="Organisation">{a.org}</Row>
              <Row label="Post(s)">{a.post}</Row>
              <Row label="Total vacancies">{a.vac}</Row>
              <Row label="Eligibility">{a.elig}</Row>
              <Row label="Age limit">{a.age}</Row>
              <Row label="Last date to apply">
                <span className="font-semibold text-ink">{a.last}</span>
                <span className="mt-1.5 block"><StatusTag status={status} days={days} /></span>
              </Row>
              <Row label="Official website"><Website site={a.site} /></Row>
              <Row label="Source">{issue.title}, page {a.page}</Row>
            </tbody>
          </table>
        </div>

        <p className="mt-4 text-xs text-muted">
          RuleDesk lists this opening for information only and is not the recruiting body. The
          official notification decides eligibility, dates and how to apply, so read it before you apply.
        </p>

        <nav className="mt-6 grid gap-3 sm:grid-cols-2" aria-label="Other advertisements">
          {prev ? (
            <Link href={advertHref(prev)} className="card p-3.5 hover:border-brand transition-colors">
              <span className="text-xs text-muted">← Previous · #{num(prev.n)}</span>
              <span className="mt-0.5 block text-sm font-semibold text-ink line-clamp-2">{prev.org}</span>
            </Link>
          ) : <span className="hidden sm:block" />}
          {next && (
            <Link href={advertHref(next)} className="card p-3.5 text-right hover:border-brand transition-colors">
              <span className="text-xs text-muted">Next · #{num(next.n)} →</span>
              <span className="mt-0.5 block text-sm font-semibold text-ink line-clamp-2">{next.org}</span>
            </Link>
          )}
        </nav>
        <p className="mt-5 text-center">
          <Link href="/vacancies" className="text-sm font-semibold text-brand hover:underline">
            ← All {issue.adverts.length} vacancies
          </Link>
        </p>
      </div>
    </>
  );
}
