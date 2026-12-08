'use client';

import Link from 'next/link';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { DailyQuestion } from '@/lib/study';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

/** One question a day, the same for every student. Counts toward the streak. */
export default function DailyQuestionCard({ initial }: { initial: DailyQuestion }) {
  const [q, setQ] = useState(initial);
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
    <section id="daily" className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="tag tag-warn">Question of the day</span>
        {q.topic_name && <span className="tag tag-muted">{q.topic_name}</span>}
        {done && (q.is_correct
          ? <span className="tag tag-ok">You got it right</span>
          : <span className="tag tag-bad">Not this time</span>)}
      </div>
      <h2 className="mt-3 font-sans text-[1rem] font-medium leading-relaxed">{q.question}</h2>
      <div className="mt-4 space-y-2 text-sm" role="radiogroup" aria-label="Options">
        {options.map(([l, t]) => {
          const cls = done
            ? (l === q.correct ? 'ok' : l === q.chosen ? 'bad' : '')
            : (pick === l ? 'sel' : '');
          return (
            <label key={l} className={`opt ${cls} ${done ? '' : 'cursor-pointer hover:border-brand-line'}`}>
              <input type="radio" name="daily" className="sr-only" disabled={done}
                checked={pick === l} onChange={() => setPick(l)} />
              <span className="opt-l" aria-hidden>{l}</span>
              <span className="flex-1">{t}</span>
              {done && l === q.correct && <span className="text-xs font-semibold text-ok">Correct</span>}
              {done && l === q.chosen && l !== q.correct && <span className="text-xs font-semibold text-bad">Your answer</span>}
            </label>
          );
        })}
      </div>
      {!done && (
        <div className="mt-4 flex items-center gap-3">
          <button onClick={answer} disabled={!pick || busy} className="btn btn-primary btn-sm">
            {busy ? 'Checking…' : 'Check answer'}
          </button>
          <span className="text-xs text-muted">One try. Counts toward your streak.</span>
        </div>
      )}
      {error && <p className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
      {done && q.explanation && <p className="mt-4 text-sm text-ink-2">{q.explanation}</p>}
      {done && q.rule_citation && (
        <p className="rulebox mt-3 text-sm"><span className="font-semibold">Rule position:</span> {q.rule_citation}</p>
      )}
      <p className="mt-4 text-xs text-muted">
        From <Link href={`/paper/${q.paper_slug}`} className="text-brand font-medium">{q.paper_title}</Link>.
        {done && ' A new question comes at midnight.'}
      </p>
    </section>
  );
}
