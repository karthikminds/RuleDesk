'use client';

import Link from 'next/link';
import { useState } from 'react';
import { VacancyCells } from './ListRow';
import Sheet from './Sheet';
import type { VacancyItem } from '@/lib/vacancyList';

const TAG = { bad: 'tag-bad', warn: 'tag-warn', plain: 'tag-ok', muted: 'tag-muted' };

function Details({ v }: { v: VacancyItem }) {
  const facts: [string, string][] = [
    ['Place', v.place], ['Last date', v.last], ['Vacancies', v.vac], ['Eligibility', v.elig], ['Age limit', v.age],
  ];
  return (
    <>
      <span className={`tag ${TAG[v.tone]}`}>{v.tag}</span>
      <h2 className="mt-2.5 text-xl leading-snug">{v.org}</h2>
      <p className="mt-1.5 text-ink-2">{v.post}</p>
      <dl className="vd">
        {facts.map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}
      </dl>
      <Link href={v.href} className="btn btn-primary w-full">Full details and official notice</Link>
      <p className="mt-3 text-[0.8125rem] text-muted">{v.source}</p>
    </>
  );
}

/**
 * One page of the vacancies list. On computers a row shows its details beside
 * the list; on phones they open over it. Every row is also a link to the
 * vacancy's own page, for a new tab, search engines and no JavaScript.
 */
export default function VacancyBrowser({ groups }: {
  /** `note` stands at the end of the heading, `empty` in place of rows. */
  groups: { title: string; note?: string; empty?: string; rows: VacancyItem[] }[];
}) {
  const all = groups.flatMap((g) => g.rows);
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const current = all.find((v) => v.key === picked) ?? all[0];
  if (!current) return null;

  return (
    <div className="vb">
      <div className="card overflow-hidden">
        {groups.map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h2 className="nl-gh">{g.title}{g.note && <span>{g.note}</span>}</h2>
            {g.empty && <p className="px-3.5 py-3 text-[0.8125rem] text-ink-2">{g.empty}</p>}
            {g.rows.map((v) => (
              <Link key={v.key} href={v.href} prefetch={false} title={`${v.org}: ${v.post}`}
                className="nl-row" data-sel={v.key === current.key ? '' : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  e.preventDefault();
                  setPicked(v.key);
                  if (!window.matchMedia('(min-width: 1100px)').matches) setOpen(true);
                }}>
                <VacancyCells v={v} showCount />
              </Link>
            ))}
          </section>
        ))}
      </div>
      <aside className="card vb-side" aria-label="Details" aria-live="polite"><Details v={current} /></aside>
      <Sheet title="Vacancy details" open={open} onClose={() => setOpen(false)}><Details v={current} /></Sheet>
    </div>
  );
}
