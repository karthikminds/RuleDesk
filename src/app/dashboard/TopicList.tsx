'use client';

import Link from 'next/link';
import { useState } from 'react';
import { pct, revisionHref, shortDate } from '@/lib/study';

export type TopicRow = {
  code: string; name: string; group: string | null;
  answered: number; correct: number; skipped: number;
  recent_answered: number; recent_correct: number;
  earlier_answered: number; earlier_correct: number;
  last_at: string; set_slug: string | null;
};

const SORTS = [['most', 'Most practised'], ['weak', 'Weakest first'], ['recent', 'Recent']] as const;
const FIRST = 5;

const level = (p: number, n: number) =>
  n < 3 ? ['Too few to judge', 'text-muted'] : p >= 75 ? ['Strong', 'st-ok'] : p >= 50 ? ['Getting there', 'text-brand'] : ['Needs work', 'st-bad'];

/** Points gained or lost in the last two weeks, when there are enough answers to say. */
function change(t: TopicRow): number | null {
  if (t.recent_answered < 3 || t.earlier_answered < 3) return null;
  return pct(t.recent_correct, t.recent_answered) - pct(t.earlier_correct, t.earlier_answered) || null;
}

/** Accuracy topic by topic, one line each. A press opens the rest of a topic under its row. */
export default function TopicList({ topics, topicTests }: { topics: TopicRow[]; topicTests: boolean }) {
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>('most');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const list = [...topics];
  if (sort === 'weak') list.sort((a, b) => pct(a.correct, a.answered) - pct(b.correct, b.answered) || b.answered - a.answered);
  if (sort === 'recent') list.sort((a, b) => b.last_at.localeCompare(a.last_at));

  return (
    <section className="card mt-3.5 overflow-hidden">
      <div className="st-head st-head-chips">
        <h3>By topic</h3>
        <div className="st-chips" role="group" aria-label="Order of topics">
          {SORTS.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={sort === k} onClick={() => { setSort(k); setOpen(null); }}
              className={`chip cursor-pointer ${sort === k ? 'on' : ''}`}>{label}</button>
          ))}
        </div>
      </div>
      <ul>
        {(all ? list : list.slice(0, FIRST)).map((t) => {
          const p = pct(t.correct, t.answered);
          const [name, tone] = level(p, t.answered);
          const on = open === t.code;
          const delta = change(t);
          return (
            <li key={t.code} className="st-li st-col">
              <button type="button" className="nl-row" aria-expanded={on} data-open={on ? '' : undefined} onClick={() => setOpen(on ? null : t.code)}>
                <span className="nl-ln nl-two">
                  <b>{t.name}</b>
                  <span className="min-[700px]:hidden"><span className={`font-semibold ${tone}`}>{name}</span>, {t.correct} of {t.answered}</span>
                </span>
                <span className="st-topic">{t.group}</span>
                <span className={`st-level ${tone}`}>{name}</span>
                <span className={`st-meter ${tone}`} aria-hidden><i style={{ width: `${t.answered ? Math.max(2, p) : 0}%` }} /></span>
                <span className="st-score max-[699px]:hidden">{t.correct}/{t.answered}</span>
                <span className="st-pct">{p}%</span>
                <svg aria-hidden className="shrink-0 text-muted" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={on ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'} /></svg>
              </button>
              {on && (
                <div className="st-open text-[0.84375rem] text-ink-2">
                  <p>
                    {delta != null && (
                      <strong className={`font-semibold ${delta > 0 ? 'st-ok' : 'st-bad'}`}>
                        {Math.abs(delta)} points {delta > 0 ? 'up' : 'down'} in the last 2 weeks.{' '}
                      </strong>
                    )}
                    {t.skipped} skipped, last practised {shortDate(t.last_at)}.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link href={revisionHref('weak', { topic: t.code })} className="btn btn-primary btn-sm">Practise</Link>
                    <Link href={`/mistakes?topic=${encodeURIComponent(t.code)}`} className="btn btn-ghost btn-sm">Mistakes</Link>
                    {topicTests && t.set_slug && <Link href={`/topic-tests/${t.set_slug}`} className="btn btn-ghost btn-sm">Topic test</Link>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
        {!all && list.length > FIRST && (
          <li className="st-li">
            <button type="button" className="st-more" onClick={() => setAll(true)}>
              See all {list.length} topics
              <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
