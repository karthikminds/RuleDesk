'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export type TestQuestion = {
  id: string; q_no: number; question: string;
  option_a: string; option_b: string;
  option_c: string | null; option_d: string | null;
  topic_code: string | null; difficulty: string | null;
};

type Graded = {
  question_id: string; q_no: number; chosen: string | null; correct: string;
  is_correct: boolean; explanation: string | null;
  rule_citation: string | null; rule_notes: string | null;
  similar_example: string | null; locked: boolean;
};

const LETTERS = ['A', 'B', 'C', 'D'] as const;

const mmss = (s: number) =>
  `${String(Math.floor(Math.max(0, s) / 60)).padStart(2, '0')}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

type TopicRow = {
  attempt_id: string; question_id: string; pos: number; question: string;
  option_a: string; option_b: string; option_c: string | null; option_d: string | null;
  topic_code: string | null; difficulty: string | null;
};

const START_ERRORS: Record<string, string> = {
  PASS_REQUIRED: 'Topic-wise exams are part of RuleDesk Pass.',
  TOPIC_TESTS_OFF: 'Topic-wise exams are not open yet.',
  NOT_SIGNED_IN: 'Your session expired. Please log in again.',
};

/**
 * Runs a timed practice test. For a paper, pass paperId, slug and the questions.
 * For a topic-wise exam, pass topicSet (and plannedCount); the questions are
 * drawn at random by the database when the test starts.
 */
export default function PracticeRunner({
  paperId, paperTitle, slug, minutes, questions: givenQuestions,
  topicSet, plannedCount, backHref, backLabel,
}: {
  paperId?: string; paperTitle: string; slug?: string;
  minutes: number; questions: TestQuestion[];
  topicSet?: string; plannedCount?: number;
  backHref?: string; backLabel?: string;
}) {
  const back = backHref ?? `/paper/${slug}`;
  const backText = backLabel ?? 'Back to paper';
  const feedbackFrom = topicSet ? back : `/paper/${slug}/practice`;
  const [questions, setQuestions] = useState<TestQuestion[]>(givenQuestions);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [left, setLeft] = useState(minutes * 60);

  const [results, setResults] = useState<Graded[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [confirming, setConfirming] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [wrongOnly, setWrongOnly] = useState(false);

  const submittedRef = useRef(false);

  const submit = useCallback(async () => {
    if (submittedRef.current || !attemptId) return;
    submittedRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    const { data, error } = await createClient().rpc('grade_attempt', {
      p_attempt_id: attemptId,
      p_answers: answers,
    });

    if (error) {
      submittedRef.current = false;
      setSubmitError(error.message);
      setSubmitting(false);
      return;
    }
    setResults((data ?? []) as Graded[]);
    setSubmitting(false);
  }, [attemptId, answers]);

  useEffect(() => {
    if (!attemptId || results) return;
    const t = setInterval(() => {
      setLeft((s) => {
        if (s <= 1) { clearInterval(t); void submit(); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [attemptId, results, submit]);

  async function start() {
    setStarting(true);
    setStartError(null);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setStartError('Your session expired. Please log in again.'); setStarting(false); return; }

    if (topicSet) {
      const { data: rows, error: rpcError } = await supabase.rpc('start_topic_test', { p_set: topicSet });
      if (rpcError) {
        const code = Object.keys(START_ERRORS).find((k) => rpcError.message.includes(k));
        setStartError(code ? START_ERRORS[code] : rpcError.message);
        setStarting(false);
        return;
      }
      const drawn = (rows ?? []) as TopicRow[];
      if (drawn.length === 0) {
        setStartError('There are no questions on this topic yet.');
        setStarting(false);
        return;
      }
      setQuestions(drawn.map((r) => ({
        id: r.question_id, q_no: r.pos, question: r.question,
        option_a: r.option_a, option_b: r.option_b, option_c: r.option_c, option_d: r.option_d,
        topic_code: r.topic_code, difficulty: r.difficulty,
      })));
      setIndex(0);
      setLeft(minutes * 60);
      setAttemptId(drawn[0].attempt_id);
      setStarting(false);
      return;
    }

    const { data, error } = await supabase
      .from('attempts')
      .insert({ user_id: user.id, paper_id: paperId })
      .select('id')
      .single();

    if (error) { setStartError(error.message); setStarting(false); return; }
    setAttemptId(data.id);
    setStarting(false);
  }

  // ---------- before the test ----------
  if (!attemptId) {
    const count = topicSet ? (plannedCount ?? questions.length) : questions.length;
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="bg-surface border border-line rounded-md">
          <div className="p-6 sm:p-8">
            <p className="eyebrow">Practice test</p>
            <h1 className="mt-1 text-2xl sm:text-3xl">{paperTitle}</h1>
            <dl className="mt-6 grid grid-cols-3 border-y border-line divide-x divide-line text-center">
              {[['Questions', String(count)], ['Minutes', String(minutes)], ['Negative marks', 'None']].map(([k, v]) => (
                <div key={k} className="py-3">
                  <dd className="font-mono text-xl">{v}</dd>
                  <dt className="eyebrow mt-0.5">{k}</dt>
                </div>
              ))}
            </dl>
            <ul className="mt-5 space-y-1.5 text-sm text-muted list-disc pl-5">
              <li>One mark a question. Move freely between questions and mark any for review.</li>
              <li>The test submits itself when the clock runs out.</li>
              <li>After you submit you see every answer with its explanation and rule position.</li>
            </ul>
            {startError && <p className="mt-4 text-sm text-bad">{startError}</p>}
            <div className="mt-6 flex flex-wrap gap-2">
              <button onClick={start} disabled={starting} className="btn btn-primary !px-6 !py-3">
                {starting ? 'Starting…' : 'Start the test'}
              </button>
              <Link href={back} className="btn btn-ghost !py-3">{backText}</Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- results ----------
  if (results) {
    const score = results.filter((r) => r.is_correct).length;
    const attempted = results.filter((r) => r.chosen).length;
    const wrong = attempted - score;
    const accuracy = attempted ? Math.round((score / attempted) * 100) : 0;
    const byId = new Map(questions.map((q) => [q.id, q]));
    const shown = wrongOnly ? results.filter((r) => !r.is_correct) : results;

    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <p className="eyebrow">Result</p>
        <h1 className="mt-1 text-2xl sm:text-3xl">{paperTitle}</h1>

        <div className="mt-6 bg-surface border border-line rounded-md grid grid-cols-2 sm:grid-cols-4 divide-x divide-line">
          {[
            ['Score', `${score}/${results.length}`],
            ['Accuracy', `${accuracy}%`],
            ['Wrong', String(wrong)],
            ['Not answered', String(results.length - attempted)],
          ].map(([label, value], i) => (
            <div key={label} className={`p-4 ${i >= 2 ? 'border-t sm:border-t-0 border-line' : ''}`}>
              <span className="block font-mono text-2xl">{value}</span>
              <span className="eyebrow">{label}</span>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-b border-ink/80 pb-2">
          <h2 className="font-display text-xl font-bold">Answers and rule positions</h2>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={wrongOnly} onChange={(e) => setWrongOnly(e.target.checked)} />
            Show only wrong or skipped
          </label>
        </div>

        <div className="divide-y divide-line">
          {shown.map((r) => {
            const q = byId.get(r.question_id);
            const letterText = (l: string) =>
              ({ A: q?.option_a, B: q?.option_b, C: q?.option_c, D: q?.option_d }[l] ?? l);
            return (
              <article key={r.question_id} className="py-6">
                <div className="flex gap-3">
                  <span className={`font-mono text-sm pt-0.5 w-8 shrink-0 ${r.is_correct ? 'text-ok' : 'text-bad'}`}>
                    {r.q_no}.
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-medium leading-snug">{q?.question}</h3>
                    <div className="mt-3 space-y-1.5 text-sm">
                      {r.chosen && !r.is_correct && (
                        <p className="flex gap-2.5 items-center">
                          <span className="bubble on !bg-bad !border-bad" aria-hidden>{r.chosen}</span>
                          <span><span className="text-muted">You marked</span> {letterText(r.chosen)}</span>
                        </p>
                      )}
                      {!r.chosen && <p className="text-muted">Not answered.</p>}
                      <p className="flex gap-2.5 items-center">
                        <span className="bubble on !bg-ok !border-ok" aria-hidden>{r.correct}</span>
                        <span><span className="text-muted">{r.is_correct ? 'You got it:' : 'Correct:'}</span> <strong>{letterText(r.correct)}</strong></span>
                      </p>
                    </div>
                    {r.explanation && <p className="mt-3 text-sm text-muted">{r.explanation}</p>}

                    {r.locked ? (
                      <p className="mt-3 text-sm text-muted">
                        Rule position and a similar example are part of RuleDesk Pass.{' '}
                        <Link href="/pass" className="text-brand font-semibold">See plans</Link>
                      </p>
                    ) : (r.rule_citation || r.rule_notes || r.similar_example) && (
                      <div className="mt-3 text-sm bg-brand-soft/60 border-l-2 border-brand px-4 py-3 space-y-1.5">
                        {r.rule_citation && <p><span className="font-semibold">Rule position:</span> {r.rule_citation}</p>}
                        {r.rule_notes && (
                          <ul className="list-disc pl-5 text-muted space-y-0.5">
                            {r.rule_notes
                              .split('\n')
                              .map((n) => n.replace(/^[*•]\s*/, '').trim())
                              .filter(Boolean)
                              .map((n, i) => <li key={i}>{n}</li>)}
                          </ul>
                        )}
                        {r.similar_example && <p><span className="font-semibold">Similar example:</span> {r.similar_example}</p>}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
          {shown.length === 0 && <p className="py-8 text-muted">Every question right. Well done.</p>}
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          <Link href={back} className="btn btn-ghost">{backText}</Link>
          <Link href="/attempts" className="btn btn-primary">My attempts</Link>
          <Link href={`/feedback?from=${feedbackFrom}`} className="btn btn-ghost">Report a wrong answer</Link>
        </div>
      </div>
    );
  }

  // ---------- the test ----------
  const q = questions[index];
  const options = LETTERS
    .map((l) => [l, { A: q.option_a, B: q.option_b, C: q.option_c, D: q.option_d }[l]] as const)
    .filter(([, text]) => Boolean(text));
  const answeredCount = Object.keys(answers).length;
  const lowTime = left <= 60;

  const palette = (
    <>
      <div className="grid grid-cols-8 lg:grid-cols-5 gap-1.5">
        {questions.map((item, i) => {
          const state = marked[item.id] ? 'bg-warn text-white border-warn'
            : answers[item.id] ? 'bg-brand text-white border-brand'
            : 'bg-surface border-line';
          return (
            <button
              key={item.id}
              onClick={() => { setIndex(i); setPaletteOpen(false); }}
              aria-label={`Question ${i + 1}`}
              aria-current={i === index ? 'true' : undefined}
              className={`aspect-square rounded-full border text-xs font-mono ${state} ${
                i === index ? 'ring-2 ring-offset-1 ring-ink' : ''
              }`}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <li><span className="inline-block w-2.5 h-2.5 rounded-full bg-brand align-middle mr-1" />Answered</li>
        <li><span className="inline-block w-2.5 h-2.5 rounded-full bg-warn align-middle mr-1" />For review</li>
        <li><span className="inline-block w-2.5 h-2.5 rounded-full border border-line align-middle mr-1" />Not answered</li>
      </ul>
    </>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 lg:pb-10">
      {/* Exam bar: stays in view while you scroll, on every screen size. */}
      <div className="sticky top-0 z-30 -mx-4 px-4 bg-surface border-b border-line">
        <div className="flex items-center gap-3 py-2.5 text-sm">
          <span className="font-mono">Q {index + 1}<span className="text-muted">/{questions.length}</span></span>
          <span className="text-muted hidden sm:inline">· {answeredCount} answered</span>
          <span
            className={`ml-auto font-mono text-lg font-semibold tabular-nums ${lowTime ? 'text-bad' : ''}`}
            role="timer" aria-live={lowTime ? 'polite' : 'off'}
          >
            {mmss(left)}
          </span>
          <button onClick={() => setPaletteOpen((o) => !o)} className="lg:hidden btn btn-ghost !py-1.5 !px-3">
            {paletteOpen ? 'Close' : 'All questions'}
          </button>
          <button onClick={() => setConfirming(true)} className="btn btn-primary !py-1.5 !px-3">Submit</button>
        </div>
        {paletteOpen && <div className="lg:hidden pb-4 max-h-[60vh] overflow-y-auto">{palette}</div>}
      </div>

      {confirming && (
        <div className="mt-4 border border-brand bg-brand-soft rounded-md p-4 text-sm flex flex-wrap items-center gap-3">
          <span className="flex-1 min-w-[14rem]">
            Submit now? You have answered <strong>{answeredCount}</strong> of {questions.length}
            {Object.values(marked).filter(Boolean).length > 0 && <>, with {Object.values(marked).filter(Boolean).length} marked for review</>}.
          </span>
          <button onClick={() => setConfirming(false)} className="btn btn-ghost !py-1.5">Keep going</button>
          <button onClick={() => { setConfirming(false); void submit(); }} disabled={submitting} className="btn btn-primary !py-1.5">
            {submitting ? 'Submitting…' : 'Submit test'}
          </button>
        </div>
      )}
      {submitError && <p className="mt-3 text-sm text-bad">{submitError}</p>}

      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_250px] items-start">
        <section className="bg-surface border border-line rounded-md p-5 sm:p-7">
          <div className="flex items-center gap-2 text-sm text-muted">
            <span>Question {index + 1}</span>
            {q.difficulty && <span>· {q.difficulty}</span>}
            {marked[q.id] && <span className="text-warn font-semibold">· Marked for review</span>}
          </div>

          <h1 className="mt-3 !font-sans text-lg font-medium leading-relaxed tracking-normal">{q.question}</h1>

          <div className="mt-5 space-y-2" role="radiogroup" aria-label="Options">
            {options.map(([letter, text]) => {
              const picked = answers[q.id] === letter;
              return (
                <label
                  key={letter}
                  className={`flex gap-3.5 items-start border rounded-md px-4 py-3 cursor-pointer transition-colors ${
                    picked ? 'border-brand bg-brand-soft' : 'border-line hover:border-ink/40'
                  }`}
                >
                  <input
                    type="radio"
                    name={`q-${q.id}`}
                    checked={picked}
                    onChange={() => setAnswers((a) => ({ ...a, [q.id]: letter }))}
                    className="sr-only"
                  />
                  <span className={`bubble ${picked ? 'on' : ''}`} aria-hidden>{letter}</span>
                  <span className="pt-0.5">{text}</span>
                </label>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap gap-2 text-sm">
            <button
              onClick={() => setMarked((m) => ({ ...m, [q.id]: !m[q.id] }))}
              className="btn btn-ghost"
            >
              {marked[q.id] ? 'Unmark review' : 'Mark for review'}
            </button>
            <button
              onClick={() => setAnswers((a) => { const n = { ...a }; delete n[q.id]; return n; })}
              disabled={!answers[q.id]}
              className="btn btn-ghost"
            >
              Clear
            </button>
          </div>
        </section>

        <aside className="hidden lg:block bg-surface border border-line rounded-md p-5 lg:sticky lg:top-28">
          <h2 className="font-semibold text-sm">All questions</h2>
          <div className="mt-3">{palette}</div>
        </aside>
      </div>

      {/* Previous / next: a bottom bar on phones, under the question on desktop. */}
      <div className="fixed lg:static bottom-0 inset-x-0 z-30 bg-surface lg:bg-transparent border-t lg:border-0 border-line px-4 py-3 lg:px-0 lg:mt-4">
        <div className="mx-auto max-w-5xl flex gap-2 lg:max-w-[calc(100%-250px-1.5rem)]">
          <button
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            className="btn btn-ghost flex-1 lg:flex-none"
          >
            ← Previous
          </button>
          <button
            onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))}
            disabled={index === questions.length - 1}
            className="btn btn-primary flex-1 lg:flex-none lg:ml-auto"
          >
            Save and next →
          </button>
        </div>
      </div>
    </div>
  );
}
