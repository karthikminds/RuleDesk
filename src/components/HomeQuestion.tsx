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
  // Four in a line only when every option is short.
  const short = options.length === 4 && options.every(([, t]) => t.length <= 30);

  return (
    <>
      {options.length >= 2 && answer ? (
        <div className="hm-opts" data-short={short ? '' : undefined} role="radiogroup" aria-label="Options">
          {options.map(([l, t]) => {
            const right = done && l === answer;
            const wrong = done && l === pick && l !== answer;
            return (
              <button key={l} type="button" role="radio" aria-checked={pick === l} disabled={done}
                onClick={() => setPick(l)} className={right ? 'ok' : wrong ? 'bad' : undefined}>
                <b aria-hidden>{right ? '✓' : wrong ? '✗' : l}</b>
                <span>{t}{right && <span className="sr-only">, right answer</span>}{wrong && <span className="sr-only">, your pick, wrong</span>}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="hm-opts">
          <button type="button" onClick={() => setPick('shown')} disabled={done} className={done ? 'ok' : undefined}>
            <b aria-hidden>{done ? '✓' : '?'}</b><span>{done ? answerText : 'Show the answer'}</span>
          </button>
        </div>
      )}
      <p className="hm-rule" aria-live="polite">
        {done ? (rule && <><b>Rule:</b> {rule}</>) : 'Pick one to see the answer and the rule.'}
      </p>
    </>
  );
}
