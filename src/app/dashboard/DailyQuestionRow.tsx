'use client';

import Link from 'next/link';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import RowArrow from '@/components/RowArrow';
import { questionText } from '@/lib/questionText';
import type { DailyQuestion } from '@/lib/study';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

/** One question a day, the same for every student. Counts toward the streak. Opens under its own row. */
export default function DailyQuestionRow({ initial, hint }: { initial: DailyQuestion; hint: string }) {
  const [q, setQ] = useState(initial);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = Boolean(q.correct);

  async function answer() {
    if (!pick) return;
    setBusy(true);
    setError(null);
    const { data, error: e } = await createClient().rpc('answer_daily_question', {
      p_question: q.question_id, p_choice: pick,
    });
    setBusy(false);
    const row = Array.isArray(data) ? data[0] : data;
    if (e || !row) { setError('Could not check your answer. Refresh and try again.'); return; }
    setQ(row as DailyQuestion);
  }

  const options = LETTERS
    .map((l) => [l, { A: q.option_a, B: q.option_b, C: q.option_c, D: q.option_d }[l]] as const)
    .filter(([, t]) => Boolean(t));

  return (
    <li id="daily" className="st-li st-col">
      <button type="button" className="nl-row st-tall" aria-expanded={open} data-open={open ? '' : undefined} onClick={() => setOpen(!open)}>
        <span className="nl-sn">Today</span>
        <span className="nl-ln nl-two">
          <b>Question of the day</b>
          <span>{done ? 'New question at midnight' : hint}</span>
        </span>
        {done
          ? <span className={`text-[0.8125rem] font-semibold ${q.is_correct ? 'text-ok' : 'text-bad'}`}>{q.is_correct ? 'Right' : 'Wrong'}</span>
          : <RowArrow down={open}>{open ? 'Close' : 'Answer'}</RowArrow>}
      </button>
      {open && (
        <div className="st-open">
          <div className="st-q">
            <p className="st-meta">{q.topic_name}</p>
            <h2>{questionText(q.question)}</h2>
            <div role={done ? undefined : 'radiogroup'} aria-label={done ? undefined : 'Options'}>
              {options.map(([l, t]) => (done ? (
                <div key={l} className={`st-opt ${l === q.correct ? 'ok' : l === q.chosen ? 'bad' : ''}`}>
                  <b>{l}</b><span>{t}</span>
                  {l === q.correct && <em>{l === q.chosen ? 'Your answer, right' : 'Right answer'}</em>}
                  {l === q.chosen && l !== q.correct && <em>Your answer</em>}
                </div>
              ) : (
                <label key={l} className={`st-opt st-pick ${pick === l ? 'sel' : ''}`}>
                  <input type="radio" name="daily" className="sr-only" checked={pick === l} onChange={() => setPick(l)} />
                  <b>{l}</b><span>{t}</span>
                </label>
              )))}
            </div>
            {!done && (
              <div className="mt-3 flex items-center gap-3">
                <button type="button" onClick={answer} disabled={!pick || busy} className="btn btn-primary btn-sm">
                  {busy ? 'Checking…' : 'Check answer'}
                </button>
                <span className="text-xs text-muted">One try. Counts toward your streak.</span>
              </div>
            )}
            {error && <p className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
            {done && q.explanation && <p className="st-exp">{q.explanation}</p>}
            {done && q.rule_citation && (
              <p className="rulebox mt-3"><span className="font-semibold">Rule position:</span> {q.rule_citation}</p>
            )}
            <p className="st-src"><Link href={`/paper/${q.paper_slug}`}>{q.paper_title}</Link></p>
          </div>
        </div>
      )}
    </li>
  );
}
