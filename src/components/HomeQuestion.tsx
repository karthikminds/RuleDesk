'use client';

import { useState } from 'react';

/**
 * The options of the home page's Question of the day. The answer and the
 * rule position stay hidden until the visitor picks an option.
 */
export default function HomeQuestion({
  options, answer, answerText, rule,
}: {
  options: [string, string][];
  /** Letter of the right option, or '' when the options could not be loaded. */
  answer: string;
  answerText: string;
  rule: string;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const done = pick !== null;

  return (
    <>
      {options.length >= 2 && answer ? (
        <div className="mt-3 space-y-2 text-[0.95rem]" role="radiogroup" aria-label="Options">
          {options.map(([l, t]) => {
            const cls = !done ? '' : l === answer ? 'ok' : l === pick ? 'bad' : '';
            return (
              <button
                key={l} type="button" role="radio" aria-checked={pick === l} disabled={done}
                onClick={() => setPick(l)}
                className={`opt ${cls} w-full text-left ${done ? '' : 'cursor-pointer hover:border-brand-line'}`}
              >
                <span className="opt-l" aria-hidden>{l}</span>
                <span className="flex-1">{t}</span>
                {done && l === answer && <span className="text-xs font-semibold text-ok">Answer</span>}
                {done && l === pick && l !== answer && <span className="text-xs font-semibold text-bad">Your pick</span>}
              </button>
            );
          })}
          {!done && <p className="text-xs text-muted">Pick an option to see the answer and the rule behind it.</p>}
        </div>
      ) : (
        <button type="button" onClick={() => setPick('shown')} disabled={done}
          className={`opt ${done ? 'ok' : 'cursor-pointer hover:border-brand-line'} mt-3 w-full text-left text-[0.95rem]`}>
          <span className="opt-l" aria-hidden>{done ? '✓' : '?'}</span>
          <span>{done ? answerText : 'Show the answer'}</span>
        </button>
      )}
      {done && (
        <div className="rulebox mt-3" aria-live="polite">
          <p className="text-xs font-semibold text-brand">Rule position</p>
          <p className="mt-0.5">{rule}</p>
        </div>
      )}
    </>
  );
}
