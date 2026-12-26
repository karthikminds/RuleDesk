import Link from 'next/link';
import { VacancyCells } from './ListRow';
import type { VacancyItem } from '@/lib/vacancyList';

/** One page of the vacancies list. A row opens the vacancy's own page. */
export default function VacancyRows({ groups }: {
  /** `note` stands at the end of the heading, `empty` in place of rows. */
  groups: { title: string; note?: string; empty?: string; rows: VacancyItem[] }[];
}) {
  return (
    <div className="card vl overflow-hidden">
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h2 className="nl-gh">{g.title}{g.note && <span>{g.note}</span>}</h2>
          {g.empty && <p className="px-3.5 py-3 text-[0.8125rem] text-ink-2">{g.empty}</p>}
          {g.rows.map((v) => (
            <Link key={v.key} href={v.href} prefetch={false} title={`${v.org}: ${v.post}`} className="nl-row">
              <VacancyCells v={v} showCount />
            </Link>
          ))}
        </section>
      ))}
    </div>
  );
}
