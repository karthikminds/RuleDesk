'use client';

import Link from 'next/link';
import { useState } from 'react';
import { isDailyTitle } from '@/lib/dailyQuiz';
import { minutes } from '@/lib/myTests';
import { createClient } from '@/lib/supabase/client';
import { resumeHref, type PausedTest } from './PausedTests';
import RowArrow from './RowArrow';
import Sheet from './Sheet';

export type PausedRow = Pick<PausedTest, 'kind' | 'id' | 'mode' | 'answered' | 'total' | 'seconds_left'>
  & { box: string; title: string };

/** Paused tests as rows, each with Resume and Discard. `lead` makes the first one the page's main button. */
export default function PausedRows({ rows, lead = false }: { rows: PausedRow[]; lead?: boolean }) {
  const [gone, setGone] = useState<string[]>([]);
  const [asking, setAsking] = useState<PausedRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function discard(t: PausedRow) {
    setBusy(true);
    setError(false);
    const { error: e } = await createClient().rpc('discard_paused_test', { p_kind: t.kind, p_id: t.id });
    setBusy(false);
    if (e) { setError(true); return; }
    setGone((g) => [...g, t.id]);
    setAsking(null);
  }

  return (
    <>
      {rows.filter((t) => !gone.includes(t.id)).map((t, i) => (
        <li key={t.id} className="st-li">
          <Link href={resumeHref(t)} className="nl-row st-tall">
            <span className="nl-sn">{t.box}</span>
            <span className="nl-ln nl-two">
              <b>{t.title}</b>
              <span>
                <span className="max-[699px]:hidden">Paused at </span>{t.answered} of {t.total}
                {t.mode !== 'exam' || t.seconds_left == null ? ', practice' : isDailyTitle(t.title) ? ', timed' : `, ${minutes(t.seconds_left)} left`}
              </span>
            </span>
            <RowArrow main={lead && i === 0}>Resume</RowArrow>
          </Link>
          <button type="button" className="st-x" onClick={() => { setError(false); setAsking(t); }} aria-label={`Discard ${t.title}`}>
            <span className="max-[699px]:hidden">Discard</span>
            <svg aria-hidden className="min-[700px]:hidden" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </li>
      ))}
      <Sheet title="Discard this paused test?" open={asking !== null} onClose={() => setAsking(null)}>
        {asking && (
          <>
            <p className="text-[0.95rem]">{asking.title}: your {asking.answered} {asking.answered === 1 ? 'answer' : 'answers'} in it will not be kept.</p>
            {error && <p className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">Could not discard that test. Please try again.</p>}
            <div className="mt-4 flex gap-2">
              <button type="button" className="btn btn-primary" onClick={() => setAsking(null)}>Keep it</button>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => discard(asking)}>{busy ? 'Discarding…' : 'Discard'}</button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}
