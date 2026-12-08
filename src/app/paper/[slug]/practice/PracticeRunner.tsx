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
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="bg-surface border border-line rounded-2xl p-6">
          <h1 className="text-2xl font-bold">{paperTitle}</h1>
          <p className="text-muted mt-2">
            {topicSet ? (plannedCount ?? questions.length) : questions.length} questions · {minutes} minutes · one mark each, no negative marking.
          </p>
          <p className="text-muted text-sm mt-2">
            You can move freely between questions and mark any for review. The test
            submits itself when the time runs out.
          </p>
          {startError && <p className="mt-3 text-sm text-bad">{startError}</p>}
          <div className="mt-5 flex gap-2">
            <button
              onClick={start}
              disabled={starting}
              className="rounded-xl bg-brand text-white font-semibold px-5 py-2.5 disabled:opacity-50"
            >
              {starting ? 'Starting…' : 'Start test'}
            </button>
            <Link href={back} className="rounded-xl border border-line px-5 py-2.5">
              {backText}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ---------- results ----------
  if (results) {
    const score = results.filter((r) => r.is_correct).length;
    const attempted = results.filter((r) => r.chosen).length;
    const accuracy = attempted ? Math.round((score / attempted) * 100) : 0;
    const byId = new Map(questions.map((q) => [q.id, q]));

    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold">Result</h1>
        <p className="text-muted">{paperTitle}</p>

        <div className="mt-5 grid grid-cols-3 gap-3">
          {[
            ['Score', `${score} / ${results.length}`],
            ['Accuracy', `${accuracy}%`],
            ['Attempted', `${attempted} / ${results.length}`],
          ].map(([label, value]) => (
            <div key={label} className="bg-surface border border-line rounded-2xl p-5 text-center">
              <span className="block text-2xl font-extrabold">{value}</span>
              <span className="text-sm text-muted">{label}</span>
            </div>
          ))}
        </div>

        <div className="mt-6 space-y-3">
          {results.map((r) => {
            const q = byId.get(r.question_id);
            const letterText = (l: string) =>
              ({ A: q?.option_a, B: q?.option_b, C: q?.option_c, D: q?.option_d }[l] ?? l);
            return (
              <article
                key={r.question_id}
                className={`bg-surface border-l-4 border border-line rounded-2xl p-5 ${
                  r.is_correct ? 'border-l-ok' : 'border-l-bad'
                }`}
              >
                <h2 className="font-semibold">{r.q_no}. {q?.question}</h2>
                <p className="mt-2 text-sm">
                  Your answer:{' '}
                  <strong className={r.is_correct ? 'text-ok' : 'text-bad'}>
                    {r.chosen ? `${r.chosen}. ${letterText(r.chosen)}` : 'Not answered'}
                  </strong>
                </p>
                {!r.is_correct && (
                  <p className="text-sm">
                    Correct answer:{' '}
                    <strong className="text-ok">{r.correct}. {letterText(r.correct)}</strong>
                  </p>
                )}
                {r.explanation && <p className="mt-1 text-sm text-muted">{r.explanation}</p>}

                {r.locked ? (
                  <p className="mt-2 text-sm text-muted">
                    Rule position and a similar example are part of RuleDesk Pass.{' '}
                    <Link href="/pass" className="text-brand font-semibold">See plans</Link>
                  </p>
                ) : (
                  <div className="mt-2 text-sm space-y-1">
                    {r.rule_citation && <p><strong>Rule position:</strong> {r.rule_citation}</p>}
                    {r.rule_notes && (
                      <ul className="list-disc pl-5 text-muted space-y-0.5">
                        {r.rule_notes
                          .split('\n')
                          .map((n) => n.replace(/^[*•]\s*/, '').trim())
                          .filter(Boolean)
                          .map((n, i) => <li key={i}>{n}</li>)}
                      </ul>
                    )}
                    {r.similar_example && <p><strong>Similar example:</strong> {r.similar_example}</p>}
                  </div>
                )}
              </article>
            );
          })}
        </div>

        <div className="mt-6 flex gap-2">
          <Link href={back} className="rounded-xl border border-line px-5 py-2.5">
            {backText}
          </Link>
          <Link href="/attempts" className="rounded-xl bg-brand text-white font-semibold px-5 py-2.5">
            My attempts
          </Link>
          <Link href={`/feedback?from=${feedbackFrom}`} className="rounded-xl border border-line px-5 py-2.5">
            Send feedback
          </Link>
        </div>
      </div>
    );
  }

  // ---------- the test ----------
  const q = questions[index];
  const options = LETTERS
    .map((l) => [l, { A: q.option_a, B: q.option_b, C: q.option_c, D: q.option_d }[l]] as const)
    .filter(([, text]) => Boolean(text));

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 grid gap-4 lg:grid-cols-[1fr_240px] items-start">
      <section className="bg-surface border border-line rounded-2xl p-6">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted">Question {index + 1} of {questions.length}</span>
          {q.difficulty && (
            <span className="rounded-full border border-line px-2 py-0.5">{q.difficulty}</span>
          )}
          <span className="ml-auto font-mono font-semibold text-brand" role="timer">
            {mmss(left)}
          </span>
        </div>

        <h1 className="mt-3 text-lg font-semibold">{q.question}</h1>

        <div className="mt-4 space-y-2">
          {options.map(([letter, text]) => {
            const picked = answers[q.id] === letter;
            return (
              <label
                key={letter}
                className={`flex gap-3 items-start border rounded-xl px-4 py-3 cursor-pointer ${
                  picked ? 'border-brand bg-brand-soft' : 'border-line'
                }`}
              >
                <input
                  type="radio"
                  name={`q-${q.id}`}
                  checked={picked}
                  onChange={() => setAnswers((a) => ({ ...a, [q.id]: letter }))}
                  className="mt-1"
                />
                <span><strong>{letter}.</strong> {text}</span>
              </label>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            className="rounded-xl border border-line px-4 py-2 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))}
            disabled={index === questions.length - 1}
            className="rounded-xl border border-line px-4 py-2 disabled:opacity-40"
          >
            Save and next
          </button>
          <button
            onClick={() => setMarked((m) => ({ ...m, [q.id]: !m[q.id] }))}
            className="rounded-xl border border-line px-4 py-2"
          >
            {marked[q.id] ? 'Remove review mark' : 'Mark for review'}
          </button>
          <button
            onClick={() => setAnswers((a) => { const n = { ...a }; delete n[q.id]; return n; })}
            className="rounded-xl border border-line px-4 py-2"
          >
            Clear answer
          </button>
        </div>
      </section>

      <aside className="bg-surface border border-line rounded-2xl p-5 lg:sticky lg:top-24">
        <h2 className="font-bold">Question palette</h2>
        <div className="mt-3 grid grid-cols-5 gap-1.5">
          {questions.map((item, i) => {
            const state = marked[item.id] ? 'bg-warn text-white'
              : answers[item.id] ? 'bg-ok text-white'
              : 'bg-bg';
            return (
              <button
                key={item.id}
                onClick={() => setIndex(i)}
                aria-label={`Question ${i + 1}`}
                className={`aspect-square rounded-lg border border-line text-sm font-semibold ${state} ${
                  i === index ? 'ring-2 ring-brand' : ''
                }`}
              >
                {i + 1}
              </button>
            );
          })}
        </div>

        <ul className="mt-3 text-xs text-muted space-y-1">
          <li><span className="inline-block w-3 h-3 rounded bg-ok align-middle" /> Answered</li>
          <li><span className="inline-block w-3 h-3 rounded bg-warn align-middle" /> Marked</li>
          <li><span className="inline-block w-3 h-3 rounded bg-bg border border-line align-middle" /> Not answered</li>
        </ul>

        {submitError && <p className="mt-3 text-sm text-bad">{submitError}</p>}

        <button
          onClick={submit}
          disabled={submitting}
          className="w-full mt-4 rounded-xl bg-brand text-white font-semibold py-2.5 disabled:opacity-50"
        >
          {submitting ? 'Submitting…' : 'Submit test'}
        </button>
      </aside>
    </div>
  );
}
