import Link from 'next/link';
import Icon from './Icon';
import Marquee from './Marquee';
import { StatusTag } from './VacancyBits';
import { advertHref, statusOf, type Advert } from '@/lib/vacancies';

export type TickerPaper = {
  id: string; code: string; slug: string; title: string | null; post: string | null;
  question_count: number | null; organisations: { name?: string } | null;
};

const num = (n: number) => String(n).padStart(3, '0');

function RowHead({ icon, title, href, more }: { icon: 'briefcase' | 'doc'; title: string; href: string; more: string }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
        <Icon name={icon} size={16} className="shrink-0 text-brand" />
        <span className="truncate">{title}</span>
      </h2>
      <Link href={href} className="shrink-0 text-sm font-semibold text-brand hover:underline">{more} →</Link>
    </div>
  );
}

/** The section that holds the two moving rows at the top of the home page. */
export function TickerSection({ children }: { children: React.ReactNode }) {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-5 space-y-4" aria-label="Latest vacancies and exam papers">
      {children}
    </section>
  );
}

/** Job vacancies, moving right to left. Needs no database, so it shows at once. */
export function VacancyTicker({ adverts, issueTitle, total, today }: {
  adverts: Advert[]; issueTitle: string; total: number; today: string;
}) {
  if (adverts.length === 0) return null;
  return (
    <div>
      <RowHead icon="briefcase" title={`Latest vacancies · ${issueTitle}`} href="/vacancies" more={`All ${total}`} />
      <Marquee label="Latest vacancies" seconds={adverts.length * 6}>
        {adverts.map((a) => {
          const { status, days } = statusOf(a, today);
          return (
            <Link key={a.n} href={advertHref(a)}
              className="card flex w-60 shrink-0 flex-col gap-1.5 p-3 hover:border-brand transition-colors sm:w-64">
              <span className="flex items-center justify-between gap-2 text-[0.7rem] font-semibold text-muted">
                <span>#{num(a.n)}</span>
                <StatusTag status={status} days={days} />
              </span>
              <span className="line-clamp-2 text-sm font-semibold leading-snug text-ink">{a.org}</span>
              <span className="line-clamp-1 text-xs text-ink-2">{a.post}</span>
              <span className="mt-auto text-xs text-muted">Vacancies: {a.vac}</span>
            </Link>
          );
        })}
      </Marquee>
    </div>
  );
}

/** Exam papers, moving left to right on the line below the vacancies. */
export function PaperTicker({ papers }: { papers: TickerPaper[] }) {
  if (papers.length === 0) return null;
  return (
    <div>
      <RowHead icon="doc" title="Exam papers" href="/papers" more="All papers" />
      <Marquee label="Exam papers" reverse seconds={papers.length * 6}>
        {papers.map((p) => (
          <Link key={p.id} href={`/paper/${p.slug}`}
            className="card flex w-60 shrink-0 flex-col gap-1.5 p-3 hover:border-brand transition-colors sm:w-64">
            <span className="code self-start">{p.code}</span>
            <span className="line-clamp-2 text-sm font-semibold leading-snug text-ink">{p.title || p.post}</span>
            <span className="line-clamp-1 text-xs text-ink-2">{p.organisations?.name}</span>
            {(p.question_count ?? 0) > 0 && (
              <span className="mt-auto text-xs text-muted">{p.question_count} Questions</span>
            )}
          </Link>
        ))}
      </Marquee>
    </div>
  );
}

/** Space held for the paper row while its list loads, so nothing below it jumps. */
export function PaperTickerPlaceholder() {
  return (
    <div>
      <RowHead icon="doc" title="Exam papers" href="/papers" more="All papers" />
      <div aria-hidden className="h-[8.25rem] rounded-lg border border-line bg-surface animate-pulse" />
    </div>
  );
}
