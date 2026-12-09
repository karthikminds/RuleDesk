'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Icon from '@/components/Icon';
import SaveQuestionButton from '@/components/SaveQuestionButton';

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
  attempt_id?: string; session_id?: string; question_id: string; pos: number; question: string;
  option_a: string; option_b: string; option_c: string | null; option_d: string | null;
  topic_code: string | null; difficulty: string | null;
};

const START_ERRORS: Record<string, string> = {
  PASS_REQUIRED: 'Topic-wise exams are part of RuleDesk Pass.',
  TOPIC_TESTS_OFF: 'Topic-wise exams are not open yet.',
  CUSTOM_TESTS_OFF: 'Custom tests are not open yet.',
  TOO_FEW: 'Add at least 5 questions to start.',
  TOO_MANY: 'A custom test can have up to 200 questions.',
  NO_QUESTIONS: 'There are no questions on these topics yet.',
  NOT_SIGNED_IN: 'Your session expired. Please log in again.',
  NOTHING_TO_REVISE: 'There is nothing to revise in this mode yet. Take a test first, or pick another mode.',
};

export type CustomSpec = { title: string; counts: Record<string, number> };

export type RevisionSpec = { mode: 'mistakes' | 'weak' | 'mixed' | 'saved'; count: number; topic?: string | null };

/**
 * Runs a timed practice test. For a paper, pass paperId, slug and the questions.
 * For a topic-wise exam, pass topicSet (and plannedCount); the questions are
 * drawn at random by the database when the test starts. For a revision test,
 * pass revision; the questions come from the student's own mistakes, weak
 * topics or saved questions.
 */
export default function PracticeRunner({
  paperId, paperTitle, slug, minutes, questions: givenQuestions,
  topicSet, plannedCount, backHref, backLabel, revision, custom,
}: {
  paperId?: string; paperTitle: string; slug?: string;
  minutes: number; questions: TestQuestion[];
  topicSet?: string; plannedCount?: number;
  backHref?: string; backLabel?: string;
  revision?: RevisionSpec;
  custom?: CustomSpec;
}) {
  const drawn = Boolean(topicSet || revision || custom);
  const back = backHref ?? `/paper/${slug}`;
  const backText = backLabel ?? 'Back to paper';
  const feedbackFrom = drawn ? back : `/paper/${slug}/practice`;
  const [questions, setQuestions] = useState<TestQuestion[]>(givenQuestions);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [visited, setVisited] = useState<Record<string, boolean>>({});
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

    const { data, error } = revision
      ? await createClient().rpc('grade_revision', { p_session: attemptId, p_answers: answers })
      : await createClient().rpc('grade_attempt', { p_attempt_id: attemptId, p_answers: answers });

    if (error) {
      submittedRef.current = false;
      setSubmitError(error.message);
      setSubmitting(false);
      return;
    }
    setResults((data ?? []) as Graded[]);
    setSubmitting(false);
  }, [attemptId, answers, revision]);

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

    if (drawn) {
      const { data: rows, error: rpcError } = revision
        ? await supabase.rpc('start_revision_test', {
            p_mode: revision.mode, p_count: revision.count, p_topic: revision.topic ?? null,
          })
        : custom
          ? await supabase.rpc('start_custom_test', { p_title: custom.title, p_counts: custom.counts })
          : await supabase.rpc('start_topic_test', { p_set: topicSet });
      if (rpcError) {
        const code = Object.keys(START_ERRORS).find((k) => rpcError.message.includes(k));
        setStartError(code ? START_ERRORS[code] : rpcError.message);
        setStarting(false);
        return;
      }
      const picked = (rows ?? []) as TopicRow[];
      if (picked.length === 0) {
        setStartError(revision ? START_ERRORS.NOTHING_TO_REVISE : custom ? START_ERRORS.NO_QUESTIONS : 'There are no questions on this topic yet.');
        setStarting(false);
        return;
      }
      setQuestions(picked.map((r) => ({
        id: r.question_id, q_no: r.pos, question: r.question,
        option_a: r.option_a, option_b: r.option_b, option_c: r.option_c, option_d: r.option_d,
        topic_code: r.topic_code, difficulty: r.difficulty,
      })));
      setIndex(0);
      // A revision test gets a minute a question for the questions actually drawn.
      setLeft((revision ? picked.length : minutes) * 60);
      setAttemptId(picked[0].attempt_id ?? picked[0].session_id ?? null);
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

  // Remember which questions have been opened, for the palette.
  const currentId = attemptId && !results ? questions[index]?.id : undefined;
  useEffect(() => {
    if (currentId) setVisited((v) => (v[currentId] ? v : { ...v, [currentId]: true }));
  }, [currentId]);

  // ---------- before the test ----------
  if (!attemptId) {
    const count = drawn ? (plannedCount ?? questions.length) : questions.length;
    return (
      <div className="bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
          <div className="card p-6 sm:p-8">
            <span className="tag tag-brand">{revision ? 'Revision test' : custom ? 'Custom test' : 'Practice test'}</span>
            <h1 className="mt-3 text-2xl sm:text-3xl">{paperTitle}</h1>
            <dl className="mt-6 grid grid-cols-3 gap-3 text-center">
              {[['Questions', String(count), 'questions'], ['Minutes', String(minutes), 'clock'], ['Negative marks', 'None', 'check']].map(([k, v, icon]) => (
                <div key={k} className="rounded-lg border border-line bg-bg py-3">
                  <span className="mx-auto mb-1 grid h-8 w-8 place-items-center rounded-full bg-brand-soft text-brand">
                    <Icon name={icon as 'clock'} size={16} />
                  </span>
                  <dd className="font-display text-xl font-bold">{v}</dd>
                  <dt className="text-xs text-muted">{k}</dt>
                </div>
              ))}
            </dl>
            <h2 className="mt-6 text-base">Before you start</h2>
            <ul className="mt-2 space-y-2 text-sm text-ink-2">
              {[
                'One mark a question. Move freely between questions and mark any for review.',
                'The test submits itself when the clock runs out.',
                'After you submit you see every answer with its explanation and rule position.',
              ].map((t) => (
                <li key={t} className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-ok" />{t}</li>
              ))}
            </ul>
            {startError && <p className="mt-4 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{startError}</p>}
            <div className="mt-6 flex flex-wrap gap-2">
              <button onClick={start} disabled={starting} className="btn btn-primary !px-6 !py-3">
                {starting ? 'Starting…' : 'Start the test'}
              </button>
              <Link href={back} className="btn btn-outline !py-3">{backText}</Link>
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
    const skipped = results.length - attempted;
    const accuracy = attempted ? Math.round((score / attempted) * 100) : 0;
    const byId = new Map(questions.map((q) => [q.id, q]));
    const shown = wrongOnly ? results.filter((r) => !r.is_correct) : results;
    const pct = (n: number) => `${results.length ? (n / results.length) * 100 : 0}%`;

    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
        <span className="tag tag-brand">Result</span>
        <h1 className="mt-2 text-2xl sm:text-3xl">{paperTitle}</h1>

        <div className="mt-5 card p-5 sm:p-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['Score', `${score}/${results.length}`, 'text-brand'],
              ['Accuracy', `${accuracy}%`, 'text-ink'],
              ['Wrong', String(wrong), 'text-bad'],
              ['Not answered', String(skipped), 'text-muted'],
            ].map(([label, value, color]) => (
              <div key={label} className="rounded-lg border border-line bg-bg p-3">
                <span className={`block font-display text-2xl font-bold tabular-nums ${color}`}>{value}</span>
                <span className="text-xs text-muted">{label}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-line" aria-hidden>
            <span className="bg-ok" style={{ width: pct(score) }} />
            <span className="bg-bad" style={{ width: pct(wrong) }} />
          </div>
          <p className="mt-2 flex flex-wrap gap-x-4 text-xs text-muted">
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-ok" />Right</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-bad" />Wrong</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-line" />Not answered</span>
          </p>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl">Answers and rule positions</h2>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" className="accent-[var(--brand)]" checked={wrongOnly} onChange={(e) => setWrongOnly(e.target.checked)} />
            Show only wrong or skipped
          </label>
        </div>

        <div className="mt-3 space-y-3">
          {shown.map((r) => {
            const q = byId.get(r.question_id);
            const opts = LETTERS
              .map((l) => [l, { A: q?.option_a, B: q?.option_b, C: q?.option_c, D: q?.option_d }[l]] as const)
              .filter(([, t]) => Boolean(t));
            return (
              <article key={r.question_id} className="card p-4 sm:p-5">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-ink-2">Question {r.q_no}</span>
                  {r.is_correct ? <span className="tag tag-ok">Right</span>
                    : r.chosen ? <span className="tag tag-bad">Wrong</span>
                    : <span className="tag tag-muted">Not answered</span>}
                  <span className="ml-auto"><SaveQuestionButton questionId={r.question_id} compact /></span>
                </div>
                <h3 className="mt-2 font-sans text-[0.95rem] font-medium leading-relaxed">{q?.question}</h3>
                <div className="mt-3 space-y-2 text-sm">
                  {opts.length > 0 ? opts.map(([l, t]) => (
                    <div key={l} className={`opt ${l === r.correct ? 'ok' : l === r.chosen ? 'bad' : ''}`}>
                      <span className="opt-l" aria-hidden>{l}</span>
                      <span className="flex-1">{t}</span>
                      {l === r.correct && <span className="text-xs font-semibold text-ok">{r.is_correct ? 'Your answer' : 'Correct'}</span>}
                      {l === r.chosen && l !== r.correct && <span className="text-xs font-semibold text-bad">Your answer</span>}
                    </div>
                  )) : (
                    <p>Correct: <strong>{r.correct}</strong>{r.chosen && !r.is_correct && <> · You marked {r.chosen}</>}</p>
                  )}
                </div>
                {r.explanation && <p className="mt-3 text-sm text-ink-2">{r.explanation}</p>}

                {r.locked ? (
                  <p className="mt-3 rounded-lg border border-dashed border-brand-line bg-brand-soft px-3 py-2 text-sm text-ink-2">
                    Rule position and a similar example are part of RuleDesk Pass.{' '}
                    <Link href="/pass" className="text-brand font-semibold">See plans</Link>
                  </p>
                ) : (r.rule_citation || r.rule_notes || r.similar_example) && (
                  <div className="rulebox mt-3 text-sm space-y-1.5">
                    {r.rule_citation && <p><span className="font-semibold">Rule position:</span> {r.rule_citation}</p>}
                    {r.rule_notes && (
                      <ul className="list-disc pl-5 text-ink-2 space-y-0.5">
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
              </article>
            );
          })}
          {shown.length === 0 && <p className="card p-6 text-center text-muted">Every question right. Well done.</p>}
        </div>

        {wrong + skipped > 0 && (
          <p className="mt-6 rounded-lg border border-brand-line bg-brand-soft px-4 py-3 text-sm text-ink-2">
            {wrong + skipped === 1 ? 'This question has' : `These ${wrong + skipped} questions have`} gone into your{' '}
            <Link href="/mistakes" className="font-semibold text-brand">mistake notebook</Link>. Revise them
            until you get them right and they move out on their own.
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/dashboard" className="btn btn-primary">My dashboard</Link>
          <Link href="/mistakes" className="btn btn-outline">Mistake notebook</Link>
          <Link href={back} className="btn btn-outline">{backText}</Link>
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
  const markedCount = Object.values(marked).filter(Boolean).length;
  const visitedCount = questions.filter((item) => visited[item.id] && !answers[item.id]).length;
  const lowTime = left <= 60;
  const isLast = index === questions.length - 1;
  const next = () => setIndex((i) => Math.min(questions.length - 1, i + 1));

  const stateOf = (id: string) =>
    marked[id] ? 'pn-rev' : answers[id] ? 'pn-ans' : visited[id] ? 'pn-skip' : '';

  const legend = (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-ink-2">
      <li className="flex items-center gap-2"><span className="pn pn-ans !h-6 !w-6 !text-[0.7rem]">{answeredCount}</span>Answered</li>
      <li className="flex items-center gap-2"><span className="pn pn-skip !h-6 !w-6 !text-[0.7rem]">{visitedCount}</span>Not answered</li>
      <li className="flex items-center gap-2"><span className="pn !h-6 !w-6 !text-[0.7rem]">{questions.length - answeredCount - visitedCount}</span>Not visited</li>
      <li className="flex items-center gap-2"><span className="pn pn-rev !h-6 !w-6 !text-[0.7rem]">{markedCount}</span>For review</li>
    </ul>
  );

  const palette = (
    <div className="flex flex-wrap gap-1.5">
      {questions.map((item, i) => (
        <button
          key={item.id}
          onClick={() => { setIndex(i); setPaletteOpen(false); }}
          aria-label={`Question ${i + 1}`}
          aria-current={i === index ? 'true' : undefined}
          className={`pn ${stateOf(item.id)} ${i === index ? 'pn-cur' : ''}`}
        >
          {i + 1}
        </button>
      ))}
    </div>
  );

  return (
    <div className="pb-24 lg:pb-10">
      {/* Exam bar: covers the site header while the test runs. */}
      <div className="sticky top-0 z-50 bg-navy text-white">
        <div className="mx-auto max-w-6xl px-4 flex items-center gap-3 py-2.5 text-sm">
          <span className="hidden sm:block truncate font-semibold max-w-[22rem]">{paperTitle}</span>
          <span className="tabular-nums text-white/80">Q {index + 1}/{questions.length}</span>
          <span
            className={`ml-auto inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold tabular-nums ${lowTime ? 'bg-bad' : 'bg-white/10'}`}
            role="timer" aria-live={lowTime ? 'polite' : 'off'} aria-label="Time left"
          >
            <Icon name="clock" size={15} />{mmss(left)}
          </span>
          <button onClick={() => setPaletteOpen((o) => !o)} className="lg:hidden rounded-md border border-white/30 px-3 py-1.5 font-medium">
            {paletteOpen ? 'Close' : 'Questions'}
          </button>
          <button onClick={() => setConfirming(true)} className="btn btn-success btn-sm">Submit</button>
        </div>
        {paletteOpen && (
          <div className="lg:hidden bg-surface text-ink border-b border-line">
            <div className="mx-auto max-w-6xl px-4 py-4 max-h-[65vh] overflow-y-auto space-y-4">
              {legend}
              {palette}
            </div>
          </div>
        )}
      </div>

      <div className="mx-auto max-w-6xl px-4">
        {confirming && (
          <div className="mt-4 card border-brand-line p-4 text-sm flex flex-wrap items-center gap-3">
            <span className="flex-1 min-w-[14rem]">
              Submit now? You have answered <strong>{answeredCount}</strong> of {questions.length}
              {markedCount > 0 && <>, with {markedCount} marked for review</>}.
            </span>
            <button onClick={() => setConfirming(false)} className="btn btn-outline btn-sm">Keep going</button>
            <button onClick={() => { setConfirming(false); void submit(); }} disabled={submitting} className="btn btn-success btn-sm">
              {submitting ? 'Submitting…' : 'Submit test'}
            </button>
          </div>
        )}
        {submitting && !confirming && <p className="mt-3 text-sm text-muted">Submitting…</p>}
        {submitError && <p className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{submitError}</p>}

        <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_17rem] items-start">
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-line bg-bg px-5 py-3 text-sm">
              <span className="font-semibold">Question {index + 1}</span>
              {q.difficulty && <span className="tag tag-muted capitalize">{q.difficulty}</span>}
              {marked[q.id] && <span className="tag bg-review-soft text-review">Marked for review</span>}
              <span className="ml-auto text-xs text-muted">+1 right · 0 wrong</span>
            </div>

            <div className="p-5 sm:p-7">
              <h1 className="font-sans text-[1.05rem] font-medium leading-relaxed">{q.question}</h1>

              <div className="mt-5 space-y-2.5" role="radiogroup" aria-label="Options">
                {options.map(([letter, text]) => {
                  const picked = answers[q.id] === letter;
                  return (
                    <label key={letter} className={`opt cursor-pointer hover:border-brand-line ${picked ? 'sel' : ''}`}>
                      <input
                        type="radio"
                        name={`q-${q.id}`}
                        checked={picked}
                        onChange={() => setAnswers((a) => ({ ...a, [q.id]: letter }))}
                        className="sr-only"
                      />
                      <span className="opt-l" aria-hidden>{letter}</span>
                      <span>{text}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="hidden lg:flex flex-wrap gap-2 border-t border-line px-5 py-3">
              <button
                onClick={() => { setMarked((m) => ({ ...m, [q.id]: !m[q.id] })); if (!marked[q.id] && !isLast) next(); }}
                className="btn btn-review btn-sm"
              >
                {marked[q.id] ? 'Unmark review' : 'Mark for review & next'}
              </button>
              <button
                onClick={() => setAnswers((a) => { const n = { ...a }; delete n[q.id]; return n; })}
                disabled={!answers[q.id]}
                className="btn btn-ghost btn-sm"
              >
                Clear response
              </button>
              <button onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} className="btn btn-outline btn-sm ml-auto">
                Previous
              </button>
              {isLast ? (
                <button onClick={() => setConfirming(true)} className="btn btn-success btn-sm">Finish and submit</button>
              ) : (
                <button onClick={next} className="btn btn-primary btn-sm">Save & next</button>
              )}
            </div>
          </section>

          <aside className="hidden lg:block card p-4 lg:sticky lg:top-16">
            {legend}
            <h2 className="mt-4 mb-2 border-t border-line pt-3 text-sm">All questions</h2>
            <div className="max-h-[50vh] overflow-y-auto pr-1">{palette}</div>
            <button onClick={() => setConfirming(true)} className="btn btn-success w-full mt-4">Submit test</button>
          </aside>
        </div>

        {/* Phone: question tools and previous / next. */}
        <div className="lg:hidden mt-3 flex gap-2 text-sm">
          <button
            onClick={() => setMarked((m) => ({ ...m, [q.id]: !m[q.id] }))}
            className="btn btn-review btn-sm flex-1"
          >
            {marked[q.id] ? 'Unmark review' : 'Mark for review'}
          </button>
          <button
            onClick={() => setAnswers((a) => { const n = { ...a }; delete n[q.id]; return n; })}
            disabled={!answers[q.id]}
            className="btn btn-ghost btn-sm flex-1"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-line px-4 py-3">
        <div className="flex gap-2">
          <button onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} className="btn btn-outline flex-1">
            Previous
          </button>
          {isLast ? (
            <button onClick={() => setConfirming(true)} className="btn btn-success flex-1">Finish</button>
          ) : (
            <button onClick={next} className="btn btn-primary flex-1">Save & next</button>
          )}
        </div>
      </div>
    </div>
  );
}
