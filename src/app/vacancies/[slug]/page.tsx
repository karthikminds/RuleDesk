import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import BackToList from '@/components/BackToList';
import { StatusTag, Website } from '@/components/VacancyBits';
import ShareButtons from '@/components/ShareButtons';
import {
  ALL_ADVERTS, advertHref, advertSlug, findAdvert, issueOf, officialOf, safeLink, statusOf, todayIST,
} from '@/lib/vacancies';
import { placeText, statesOf } from '@/lib/vacancyPlace';
import type { OfficialRecord } from '@/lib/vacancyOfficial';
import { isOnTop, openLinks, type OpenLinks } from '@/lib/vacancyOpen';

// The status of the last date is worked out on each visit, so it never goes stale.
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ slug: string }> };

const num = (n: number) => String(n).padStart(3, '0');

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const a = findAdvert((await params).slug);
  if (!a) return { title: 'Vacancy not found' };
  return {
    title: `${a.org} vacancy`,
    description: `${a.post}. Vacancies: ${a.vac}. Last date: ${a.last}. From ${issueOf(a).title}.`.slice(0, 300),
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

function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow"
      className="btn btn-outline btn-sm">
      {children} ↗
    </a>
  );
}

/** Open website and Open notification, at the top left of the page. */
function OpenButtons({ top }: { top: OpenLinks }) {
  const { website, notice } = top;
  if (!website && !notice) {
    return <p className="text-sm text-muted md:py-2">Official notification not found yet</p>;
  }
  const look = (primary: boolean) => `btn btn-sm grow sm:grow-0 ${primary ? 'btn-primary' : 'btn-outline'}`;
  return (
    <div className="flex flex-wrap gap-2 md:shrink-0">
      {website && (
        <a href={website} target="_blank" rel="noopener noreferrer nofollow" className={look(!notice)}>
          Open website ↗
        </a>
      )}
      {notice && (notice.href ? (
        <a href={notice.href} title={notice.title} target="_blank" rel="noopener noreferrer nofollow" className={look(true)}>
          {notice.label} ↗
        </a>
      ) : (
        <a href="#official-h" className={look(true)}>{notice.label} ↓</a>
      ))}
    </div>
  );
}

function Official({ o, top }: { o: OfficialRecord | undefined; top: OpenLinks }) {
  if (!o) {
    return (
      <section className="card mt-6 p-4 sm:p-5" aria-labelledby="official-h">
        <h2 id="official-h" className="text-lg">Official notification</h2>
        <p className="mt-2 text-sm text-ink-2">
          Official notification not found on the organisation&apos;s website yet. Please check the
          official website above before you apply.
        </p>
      </section>
    );
  }
  const page = safeLink(o.page);
  const apply = safeLink(o.apply);
  // The main notice and the website stand at the top of the page; the other links stay here.
  const links = [
    ...(o.docs ?? []).map(([label, url]) => [label, safeLink(url)] as const),
    [o.pageLabel ?? 'Official notice page', page] as const,
    ...(apply !== page ? [['Apply / official page', apply] as const] : []),
  ].flatMap(([label, url]) => (url && !isOnTop(url, top) ? [{ label, url }] : []));
  const posts = o.posts ?? [];
  const hasCol = (k: 'vac' | 'pay' | 'age' | 'qual') => posts.some((p) => p[k]);
  const cols = (['vac', 'pay', 'age', 'qual'] as const).filter(hasCol);
  const colName = { vac: 'Vacancies', pay: 'Pay', age: 'Age limit', qual: 'Qualification' };
  return (
    <section className="card mt-6 overflow-hidden" aria-labelledby="official-h">
      <div className="p-4 sm:p-5">
        <h2 id="official-h" className="scroll-mt-24 text-lg">Official notification</h2>
        {(o.ref ?? top.notice?.title) && <p className="mt-1 text-sm text-muted">{o.ref ?? top.notice?.title}</p>}
        {links.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {links.map((l) => <ExtLink key={l.url} href={l.url}>{l.label}</ExtLink>)}
          </div>
        )}
        {o.scan && (
          <p className="mt-3 text-xs text-muted">
            The official notice is a scanned copy, so its details could not be read in full here.
            Please read the PDF itself.
          </p>
        )}
      </div>

      {(o.last || o.how || o.select) && (
        <table className="w-full table-fixed border-collapse border-t border-line">
          <caption className="sr-only">How to apply, from the official notice</caption>
          <tbody>
            {o.last && <Row label="Last date (official)"><span className="font-semibold text-ink">{o.last}</span></Row>}
            {o.how && <Row label="How to apply">{o.how}</Row>}
            {o.select && <Row label="Selection">{o.select}</Row>}
          </tbody>
        </table>
      )}

      {posts.length > 0 && (
        <div className="border-t border-line">
          <h3 className="px-4 pt-4 text-base sm:px-5">Post-wise details</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-sm">
              <caption className="sr-only">Post-wise details from the official notice</caption>
              <thead>
                <tr className="bg-bg text-left text-xs font-semibold text-muted">
                  <th scope="col" className="px-3 py-2.5 sm:px-4">Post</th>
                  {cols.map((c) => <th key={c} scope="col" className="px-3 py-2.5 sm:px-4">{colName[c]}</th>)}
                </tr>
              </thead>
              <tbody>
                {posts.map((p, k) => {
                  const doc = safeLink(p.doc);
                  return (
                    <tr key={k} className="border-t border-line align-top">
                      <th scope="row" className="px-3 py-2.5 text-left font-semibold text-ink sm:px-4">
                        {p.name}
                        {doc && (
                          <a href={doc} target="_blank" rel="noopener noreferrer nofollow"
                            className="mt-1 block text-xs font-semibold text-brand hover:underline">
                            Official PDF ↗
                          </a>
                        )}
                      </th>
                      {cols.map((c) => (
                        <td key={c} className="px-3 py-2.5 text-ink-2 sm:px-4">
                          {p[c] ?? <span className="text-muted">See notice</span>}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {o.note && (
        <p className="border-t border-line px-4 py-3 text-sm text-ink-2 sm:px-5">
          <span className="font-semibold text-ink">Note: </span>{o.note}
        </p>
      )}
    </section>
  );
}

export default async function VacancyPage({ params }: Params) {
  const { slug } = await params;
  const a = findAdvert(slug);
  if (!a) notFound();
  if (slug !== advertSlug(a)) permanentRedirect(advertHref(a));

  const issue = issueOf(a);
  const { status, days } = statusOf(a, todayIST());
  const official = officialOf(a);
  const top = openLinks(a, official);
  const i = ALL_ADVERTS.indexOf(a);
  const prev = i > 0 ? ALL_ADVERTS[i - 1] : null;
  const next = i < ALL_ADVERTS.length - 1 ? ALL_ADVERTS[i + 1] : null;

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-4xl px-4 pt-5 pb-6">
          <nav className="text-sm text-muted flex flex-wrap gap-2" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-brand">Home</Link><span aria-hidden>›</span>
            <BackToList className="hover:text-brand">Employment vacancies</BackToList><span aria-hidden>›</span>
            <span className="text-brand">#{num(a.n)}</span>
          </nav>
          <p className="mt-4 flex flex-wrap items-center gap-2 text-sm font-semibold text-muted">
            <span>Advertisement #{num(a.n)}</span>
            <StatusTag status={status} days={days} />
          </p>
          <h1 className="mt-2 text-2xl sm:text-3xl">{a.org}</h1>
          <p className="mt-2 text-ink-2 max-w-3xl">{a.post}</p>
          <p className="mt-2 text-sm text-muted">{issue.title} ({issue.volume}), page {a.page}</p>
          <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <OpenButtons top={top} />
            <ShareButtons
              end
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
              <Row label="Place of posting">{placeText(statesOf(a))}</Row>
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

        <Official o={official} top={top} />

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
          <BackToList className="text-sm font-semibold text-brand hover:underline">← Back to the vacancies list</BackToList>
        </p>
      </div>
    </>
  );
}
