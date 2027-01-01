'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import LearnedButton from '@/app/mistakes/LearnedButton';
import SaveQuestionButton from './SaveQuestionButton';
import { questionText } from '@/lib/questionText';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

/** One question as a row, and what opens with it. */
export type ListQuestion = {
  id: string;
  /** Row: the box in front, a second line or column, and the end. */
  box: string; sub: string; subPhone: string; end: string; endTone: string;
  question: string; options: (string | null)[]; chosen: string | null; correct: string;
  explanation: string | null; rule: string | null; notes: string[]; similar: string | null; locked: boolean;
  /** Small line above the question. */
  meta: string;
  source: { label: string; href: string | null } | null;
  /** Shows "Mark as learned" (false) or "Move back to notebook" (true); null shows neither. */
  learned: boolean | null;
  saved: boolean; note: string | null;
};

function Answer({ q, discuss }: { q: ListQuestion; discuss: boolean }) {
  const options = q.options.map((t, i) => [LETTERS[i], t] as const).filter(([, t]) => Boolean(t));
  return (
    <div className="st-q">
      {q.meta && <p className="st-meta">{q.meta}</p>}
      <h2>{questionText(q.question)}</h2>
      {options.length > 0 ? options.map(([l, t]) => {
        const right = l === q.correct;
        const mine = l === q.chosen;
        return (
          <div key={l} className={`st-opt ${right ? 'ok' : mine ? 'bad' : ''}`}>
            <b>{l}</b><span>{t}</span>
            {(right || mine) && <em>{right ? (mine ? 'Your answer, right' : 'Right answer') : 'Your answer'}</em>}
          </div>
        );
      }) : <p className="mt-2 text-sm">Right answer: <strong>{q.correct}</strong></p>}
      {q.explanation && <p className="st-exp">{q.explanation}</p>}
      {q.locked ? (
        <p className="mt-3 rounded-lg border border-dashed border-brand-line bg-brand-soft px-3 py-2 text-sm text-ink-2">
          Rule position is part of RuleDesk Pass. <Link href="/pass" className="text-brand font-semibold">See plans</Link>
        </p>
      ) : (q.rule || q.notes.length > 0 || q.similar) && (
        <div className="rulebox mt-3 space-y-1.5">
          {q.rule && <p><span className="font-semibold">Rule position:</span> {q.rule}</p>}
          {q.notes.length > 0 && (
            <ul className="list-disc pl-5 text-ink-2 space-y-0.5">{q.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          )}
          {q.similar && <p><span className="font-semibold">Similar example:</span> {q.similar}</p>}
        </div>
      )}
      {(q.source || discuss) && (
        <p className="st-src">
          {q.source && (q.source.href ? <Link href={q.source.href}>{q.source.label}</Link> : <span>{q.source.label}</span>)}
          {discuss && <Link href={`/discuss?q=${q.id}`}>Discuss</Link>}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-start gap-2">
        {q.learned !== null && <LearnedButton questionId={q.id} learned={q.learned} />}
        <div className="min-w-[14rem] flex-1">
          <SaveQuestionButton questionId={q.id} initialSaved={q.saved} initialNote={q.note} />
        </div>
      </div>
    </div>
  );
}

const WIDE = '(min-width: 1100px)';
const watch = (cb: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};

/**
 * Questions, one line each. On computers the answer shows beside the list (the
 * first question's to begin with); on phones it opens under its own row.
 * Opened answers stay mounted, so a note being written isn't lost when
 * another question is pressed.
 */
export default function QuestionList({ questions, discuss, inline = false, foot, children }: {
  questions: ListQuestion[]; discuss: boolean;
  /** Answers open under their row on computers too (the one page of the student). */
  inline?: boolean;
  /** The last row of the box: "See all". */
  foot?: React.ReactNode;
  /** Shown under the list: page numbers. */
  children?: React.ReactNode;
}) {
  const roomy = useSyncExternalStore(watch, () => window.matchMedia(WIDE).matches, () => true);
  const wide = roomy && !inline;
  const [picked, setPicked] = useState<string | null>(null);
  const [opened, setOpened] = useState<string[]>([]);
  const has = (id: string | null) => questions.some((q) => q.id === id);
  const current = has(picked) ? picked : wide ? questions[0]?.id ?? null : null;
  const mounted = questions.filter((q) => q.id === current || opened.includes(q.id));

  function press(id: string, row: HTMLElement) {
    const before = row.getBoundingClientRect().top;
    flushSync(() => {
      setOpened((o) => [...new Set([...o, id, ...(current ? [current] : [])])]);
      setPicked(!wide && current === id ? null : id);
    });
    // An answer that closed above would move the pressed row away from under the finger.
    const moved = row.getBoundingClientRect().top - before;
    if (!wide && moved) window.scrollBy({ top: moved, behavior: 'instant' });
  }

  return (
    <div className={inline ? undefined : 'st-split'}>
      <div>
        <ul className="card overflow-hidden">
          {questions.map((q) => {
            const on = q.id === current;
            return (
              <li key={q.id} className="st-li st-col">
                <button type="button" className="nl-row" data-sel={on ? '' : undefined} title={q.question}
                  aria-expanded={wide ? undefined : on} aria-pressed={wide ? on : undefined} onClick={(e) => press(q.id, e.currentTarget)}>
                  <span className="nl-sn">{q.box}</span>
                  <span className="st-ques">
                    <b>{q.question}</b>
                    {q.subPhone && <span className="min-[700px]:hidden">{q.subPhone}</span>}
                  </span>
                  {q.sub && <span className="st-topic">{q.sub}</span>}
                  <span className={`nl-wh ${q.endTone}`}>{q.end}</span>
                </button>
                {!wide && mounted.includes(q) && <div className="st-open" hidden={!on}><Answer q={q} discuss={discuss} /></div>}
              </li>
            );
          })}
          {foot}
        </ul>
        {children}
      </div>
      {wide && (
        <aside className="card st-side" aria-label="Answer">
          {mounted.map((q) => <div key={q.id} hidden={q.id !== current}><Answer q={q} discuss={discuss} /></div>)}
        </aside>
      )}
    </div>
  );
}
