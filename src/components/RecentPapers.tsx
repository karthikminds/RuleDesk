'use client';

import Link from 'next/link';
import { useState } from 'react';

export type RecentRow = {
  id: string; code: string; slug: string; title: string; org: string;
  questions: number; minutes: number | null; type: string;
};
export type RecentTab = { key: string; label: string; rows: RecentRow[] };

const size = (r: RecentRow) =>
  r.type === 'objective' && r.questions > 0
    ? `${r.questions}${r.minutes ? ` · ${r.minutes}m` : ''}`
    : r.type === 'descriptive' ? 'Model answers' : '—';
const action = (r: RecentRow) =>
  r.type === 'objective' && r.questions > 0 ? 'Start' : r.type === 'descriptive' ? 'Read' : 'View';

/** "Recently added papers" on the home page: a table with a tab for each group of organisations. */
export default function RecentPapers({ tabs }: { tabs: RecentTab[] }) {
  const [on, setOn] = useState(tabs[0]?.key ?? '');
  const tab = tabs.find((t) => t.key === on) ?? tabs[0];
  if (!tab) return null;

  return (
    <section className="flex flex-col gap-4" aria-labelledby="recent-papers">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h2 id="recent-papers" className="text-[1.375rem] leading-7">Recently added papers</h2>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Show papers from">
          {tabs.map((t) => (
            <button key={t.key} type="button" onClick={() => setOn(t.key)} aria-pressed={t.key === tab.key}
              className={`rounded-sm px-2.5 py-1 text-xs font-medium border transition-colors ${
                t.key === tab.key
                  ? 'bg-brand border-brand text-white'
                  : 'bg-surface border-line text-muted hover:text-ink'}`}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-line bg-surface overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead className="bg-muted-soft border-b border-line text-xs font-medium text-muted">
            <tr>
              <th scope="col" className="px-3 sm:px-4 py-2 font-medium">Code</th>
              <th scope="col" className="px-3 sm:px-4 py-2 font-medium">Paper title</th>
              <th scope="col" className="px-4 py-2 font-medium max-md:hidden">Body</th>
              <th scope="col" className="px-4 py-2 font-medium text-right whitespace-nowrap max-sm:hidden">Qs / Time</th>
              <th scope="col" className="px-3 sm:px-4 py-2 font-medium text-right"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {tab.rows.map((r) => (
              <tr key={r.id} className="hover:bg-bg align-top">
                <td className="px-3 sm:px-4 py-3">
                  <span className="font-mono text-xs text-brand whitespace-nowrap">{r.code}</span>
                </td>
                <td className="px-3 sm:px-4 py-3">
                  <Link href={`/paper/${r.slug}`} className="block text-[0.8125rem] font-semibold leading-snug text-ink hover:text-brand">
                    {r.title}
                  </Link>
                  <span className="mt-0.5 block text-xs text-muted md:hidden">
                    {r.org}<span className="sm:hidden"> · {size(r)}</span>
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-muted max-md:hidden">{r.org}</td>
                <td className="px-4 py-3 text-xs text-muted text-right tabular-nums whitespace-nowrap max-sm:hidden">{size(r)}</td>
                <td className="px-3 sm:px-4 py-3 text-right">
                  <Link href={`/paper/${r.slug}`} className="text-xs font-medium text-brand hover:underline whitespace-nowrap"
                    aria-label={`${action(r)}: ${r.title}`}>
                    {action(r)} →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
