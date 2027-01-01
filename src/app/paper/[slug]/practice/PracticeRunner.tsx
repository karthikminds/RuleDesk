'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { friendlyError } from '@/lib/friendlyError';
import Icon from '@/components/Icon';
import SaveQuestionButton from '@/components/SaveQuestionButton';
import PausedTests, { type PausedMatch } from '@/components/PausedTests';
import DailyInvite from '@/components/DailyInvite';
import DailyResult from '@/components/DailyResult';
import { questionText } from '@/lib/questionText';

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

export type TestMode = 'exam' | 'practice';

/** The explanation and rule position under an answer (results, and Practice mode). */
function AnswerDetails({ r }: { r: Graded }) {
  return (
    <>
      {r.explanation?.trim()
        ? <p className="mt-3 text-sm text-ink-2 whitespace-pre-line"><span className="font-semibold text-ink">Explanation:</span> {r.explanation}</p>
        : <p className="mt-3 text-sm text-muted">No explanation is available for this question yet.</p>}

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
    </>
  );
}

const mmss = (s: number) =>
  `${String(Math.floor(Math.max(0, s) / 60)).padStart(2, '0')}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

type TopicRow = {
  attempt_id?: string; session_id?: string; question_id: string; pos: number; question: string;
  option_a: string; option_b: string; option_c: string | null; option_d: string | null;
  topic_code: string | null; difficulty: string | null;
  /** Daily quiz only. */
  ranked?: boolean; seconds_left?: number;
};

const START_ERRORS: Record<string, string> = {
  PASS_REQUIRED: 'Topic-wise exams are part of RuleDesk Pass.',
  TOPIC_TESTS_OFF: 'Topic-wise exams are not open yet.',
  CUSTOM_TESTS_OFF: 'Mock tests are not open yet.',
  TOO_FEW: 'Add at least 5 questions to start.',
  TOO_MANY: 'A mock test can have up to 200 questions.',
  NO_QUESTIONS: 'There are no questions on these topics yet.',
  DAILY_QUIZ_OFF: 'The Daily quiz is not open yet.',
  MOST_ASKED_OFF: 'Most asked tests are not open yet.',
  RULE_NOT_FOUND: 'This rule could not be found.',
  CHAPTER_NOT_FOUND: 'This chapter could not be found.',
  NOT_OPEN_YET: 'This quiz is not open yet. It opens at midnight on its own day.',
  NOT_SIGNED_IN: 'Your session expired. Please log in again.',
  NOTHING_TO_REVISE: 'There is nothing to revise in this mode yet. Take a test first, or pick another mode.',
};

export type CustomSpec = { title: string; counts: Record<string, number> };

/**
 * One day's Daily quiz. `ranked`: the try that can go on the day's top 10 (the
 * first one, in Exam mode, on its own day). Its clock never stops, so it has no
 * Pause and carries on running when the student comes back to it.
 */
export type DailySpec = { set: number; date: string; today: boolean; ranked: boolean };

/**
 * A chapter test: `count` questions drawn from the chapter's own questions and
 * the exam questions of that chapter (`total` in all), new ones first. `sizes`
 * are the other lengths offered on the start screen, as links with ?n=.
 */
export type ChapterSpec = { slug: string; count: number; total: number; sizes: number[] };

export type RevisionSpec = { mode: 'mistakes' | 'weak' | 'mixed' | 'saved'; count: number; topic?: string | null };

/** A paused test as resume_test returns it. */
export type ResumeData = {
  kind: 'attempt' | 'revision'; id: string; mode: TestMode; title: string;
  seconds_left: number | null; limit_seconds: number | null; elapsed_seconds: number;
  current_index: number;
  answers: Record<string, string>; marked: Record<string, boolean>; visited: Record<string, boolean>;
  questions: TestQuestion[]; checked: Graded[];
};

/** How often a running test saves its place (also saved on pause and on leaving). */
const SAVE_EVERY_MS = 20_000;

/**
 * Runs a test in Practice or Exam mode, as the student picks before it starts.
 * For a paper, pass paperId, slug and the questions.
 * For a topic-wise exam, pass topicSet (and plannedCount); the questions are
 * drawn at random by the database when the test starts. For a revision test,
 * pass revision; the questions come from the student's own mistakes, weak
 * topics or saved questions. For a Daily quiz, pass daily; everyone gets the
 * same questions that day. For a Most asked test, pass asked: 'gfr' or a rule's key.
 * For a chapter test, pass chapter.
 */
export default function PracticeRunner({
  paperId, paperTitle, slug, minutes, questions: givenQuestions,
  topicSet, plannedCount, backHref, backLabel, revision, custom, daily, asked, chapter, resume,
}: {
  paperId?: string; paperTitle: string; slug?: string;
  minutes: number; questions: TestQuestion[];
  topicSet?: string; plannedCount?: number;
  backHref?: string; backLabel?: string;
  revision?: RevisionSpec;
  custom?: CustomSpec;
  daily?: DailySpec;
  asked?: string;
  chapter?: ChapterSpec;
  resume?: ResumeData;
}) {
  // A resumed test that is not a paper was drawn at random when it started.
  const drawn = Boolean(topicSet || revision || custom || daily || asked || chapter || (resume && !slug));
  /** These tests are timed at one minute a question. */
  const perQuestion = Boolean(revision || asked || chapter);
  const back = backHref ?? `/paper/${slug}`;
  const backText = backLabel ?? 'Back to paper';
  const feedbackFrom = drawn ? back : `/paper/${slug}/practice`;
  const [questions, setQuestions] = useState<TestQuestion[]>(resume?.questions ?? givenQuestions);
  const [attemptId, setAttemptId] = useState<string | null>(resume?.id ?? null);
  // Saved under 'revision' for a revision test, 'attempt' for every other test.
  const progressKind = resume?.kind ?? (revision ? 'revision' : 'attempt');
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const [index, setIndex] = useState(() =>
    Math.min(Math.max(0, resume?.current_index ?? 0), Math.max(0, (resume?.questions.length ?? 1) - 1)));
  const [answers, setAnswers] = useState<Record<string, string>>(() => ({
    ...(resume?.answers ?? {}),
    // In Practice mode the checked answers on the server are the ones that count.
    ...Object.fromEntries((resume?.checked ?? []).filter((r) => r.chosen).map((r) => [r.question_id, r.chosen as string])),
  }));
  const [marked, setMarked] = useState<Record<string, boolean>>(resume?.marked ?? {});
  const [visited, setVisited] = useState<Record<string, boolean>>(resume?.visited ?? {});
  const [left, setLeft] = useState(resume ? (resume.seconds_left ?? 0) : minutes * 60);
  // The full time allowed, kept with a paused test so the clock can be shown later.
  const [limit, setLimit] = useState(resume ? (resume.limit_seconds ?? minutes * 60) : minutes * 60);
  // A resumed test opens paused, so the clock starts only when the student is ready.
  const [ranked, setRanked] = useState(Boolean(resume && daily?.ranked));
  const [paused, setPaused] = useState(Boolean(resume) && !(resume && daily?.ranked));
  const [saveNote, setSaveNote] = useState<string | null>(null);

  const [mode, setMode] = useState<TestMode>(resume?.mode ?? 'exam');
  const [checked, setChecked] = useState<Record<string, Graded>>(
    () => Object.fromEntries((resume?.checked ?? []).map((r) => [r.question_id, r])));
  const [checking, setChecking] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  const [results, setResults] = useState<Graded[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [confirming, setConfirming] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [wrongOnly, setWrongOnly] = useState(false);

  const submittedRef = useRef(false);
  // Seconds spent with the test on screen and not paused (Practice mode too).
  const elapsedRef = useRef(resume?.elapsed_seconds ?? 0);
  const lastTickRef = useRef(0);

  // The latest state, for saves made from timers and page events.
  const stateRef = useRef({ answers, marked, visited, index, left, limit, paused, mode, title: paperTitle });
  useEffect(() => {
    stateRef.current = { answers, marked, visited, index, left, limit, paused, mode, title: paperTitle };
  });

  /** Keep the test's place on the server, so it can be resumed on any device. */
  const saveProgress = useCallback(async (pause?: boolean) => {
    if (!attemptId || submittedRef.current) return true;
    const st = stateRef.current;
    const { error } = await createClient().rpc('save_test_progress', {
      p_kind: progressKind,
      p_id: attemptId,
      p_state: {
        title: st.title, seconds_left: st.mode === 'practice' ? null : st.left, limit_seconds: st.limit,
        elapsed_seconds: elapsedRef.current, current_index: st.index,
        answers: st.answers, marked: st.marked, visited: st.visited,
        paused: pause ?? st.paused,
      },
    });
    return !error;
  }, [attemptId, progressKind]);

  const submit = useCallback(async () => {
    if (submittedRef.current || !attemptId) return;
    submittedRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    const { data, error } = progressKind === 'revision'
      ? await createClient().rpc('grade_revision', { p_session: attemptId, p_answers: answers })
      : await createClient().rpc('grade_attempt', { p_attempt_id: attemptId, p_answers: answers });

    if (error) {
      submittedRef.current = false;
      setSubmitError(friendlyError(error.message, 'Your answers did not save. Please try again. They are still on this page.'));
      setSubmitting(false);
      return;
    }
    setResults((data ?? []) as Graded[]);
    setSubmitting(false);
  }, [attemptId, answers, progressKind]);

  // The clock. It counts from the real time passed, so a slow or hidden tab
  // keeps true time, and it stops while the test is paused.
  useEffect(() => {
    if (!attemptId || results || paused) return;
    // Set when the clock first starts and on Resume; not on every re-run of this
    // effect (it re-runs on each answer), so no part-seconds are lost.
    if (!lastTickRef.current) lastTickRef.current = Date.now();
    const t = setInterval(() => {
      const now = Date.now();
      const d = Math.floor((now - lastTickRef.current) / 1000);
      if (d <= 0) return;
      lastTickRef.current += d * 1000;
      elapsedRef.current += d;
      if (mode === 'practice') return;
      setLeft((s) => {
        if (s - d <= 0) { clearInterval(t); void submit(); return 0; }
        return s - d;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [attemptId, results, submit, mode, paused]);

  // A resumed Exam test whose time had already run out submits at once.
  useEffect(() => {
    if (!resume || resume.mode !== 'exam' || (resume.seconds_left ?? 0) > 0) return;
    const t = setTimeout(() => { void submit(); }, 0);
    return () => clearTimeout(t);
  }, [resume, submit]);

  // Save the place every few seconds while the test runs.
  useEffect(() => {
    if (!attemptId || results || paused) return;
    const t = setInterval(() => { void saveProgress(); }, SAVE_EVERY_MS);
    return () => clearInterval(t);
  }, [attemptId, results, paused, saveProgress]);

  // The try for the top 10 can't be paused, so each answer is saved as it is
  // given: a page that closes by itself then loses nothing while the clock runs.
  useEffect(() => {
    if (!ranked || !attemptId || results) return;
    const t = setTimeout(() => { void saveProgress(); }, 700);
    return () => clearTimeout(t);
  }, [ranked, attemptId, results, answers, saveProgress]);

  // Leaving the page (closing it, going back, opening another page) keeps the
  // test as a paused test at the point it was left.
  useEffect(() => {
    if (!attemptId || results) return;
    const onHide = () => { if (document.visibilityState === 'hidden') void saveProgress(); };
    const onLeave = () => { void saveProgress(true); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onLeave);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onLeave);
    };
  }, [attemptId, results, saveProgress]);
  useEffect(() => () => { void saveProgress(true); }, [saveProgress]);

  async function pause() {
    setPaused(true);
    setPaletteOpen(false);
    setConfirming(false);
    setSaveNote('Saving…');
    const ok = await saveProgress(true);
    setSaveNote(ok ? 'Saved. You can resume here, or later from your dashboard on the site or in the app.'
      : 'Could not save just now. Stay on this page, or check your internet and press Pause again.');
  }

  function resumeTest() {
    lastTickRef.current = Date.now();
    setPaused(false);
    setSaveNote(null);
    void saveProgress(false);
  }

  async function start(chosen: TestMode) {
    setMode(chosen);
    setStarting(true);
    setStartError(null);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setStartError('Your session expired. Please log in again.'); setStarting(false); return; }

    if (drawn) {
      const { data: rows, error: rpcError } = revision
        ? await supabase.rpc(chosen === 'practice' ? 'start_revision_practice' : 'start_revision_test', {
            p_mode: revision.mode, p_count: revision.count, p_topic: revision.topic ?? null,
          })
        : daily
          ? await supabase.rpc('start_daily_quiz', { p_set: daily.set, p_mode: chosen })
        : asked
          ? await supabase.rpc('start_most_asked_test', { p_key: asked, p_mode: chosen })
        : chapter
          ? await supabase.rpc('start_chapter_test', { p_slug: chapter.slug, p_count: chapter.count, p_mode: chosen })
        : custom
          ? await supabase.rpc('start_custom_test', { p_title: custom.title, p_counts: custom.counts, p_mode: chosen })
          : await supabase.rpc('start_topic_test', { p_set: topicSet, p_mode: chosen });
      if (rpcError) {
        const code = Object.keys(START_ERRORS).find((k) => rpcError.message.includes(k));
        setStartError(code ? START_ERRORS[code] : friendlyError(rpcError.message, 'The test did not start. Please try again.'));
        setStarting(false);
        return;
      }
      const picked = (rows ?? []) as TopicRow[];
      if (picked.length === 0) {
        setStartError(revision ? START_ERRORS.NOTHING_TO_REVISE : custom || daily || asked || chapter ? START_ERRORS.NO_QUESTIONS : 'There are no questions on this topic yet.');
        setStarting(false);
        return;
      }
      setQuestions(picked.map((r) => ({
        id: r.question_id, q_no: r.pos, question: r.question,
        option_a: r.option_a, option_b: r.option_b, option_c: r.option_c, option_d: r.option_d,
        topic_code: r.topic_code, difficulty: r.difficulty,
      })));
      setIndex(0);
      // Revision, Most asked and chapter tests get a minute a question for the questions actually drawn.
      setLeft(picked[0].seconds_left ?? (perQuestion ? picked.length : minutes) * 60);
      setRanked(Boolean(picked[0].ranked));
      setLimit((perQuestion ? picked.length : minutes) * 60);
      elapsedRef.current = 0;
      setAttemptId(picked[0].attempt_id ?? picked[0].session_id ?? null);
      setStarting(false);
      return;
    }

    const { data, error } = await supabase
      .from('attempts')
      .insert({ user_id: user.id, paper_id: paperId, mode: chosen })
      .select('id')
      .single();

    if (error) { setStartError(friendlyError(error.message, 'The test did not start. Please try again.')); setStarting(false); return; }
    elapsedRef.current = 0;
    setAttemptId(data.id);
    setStarting(false);
  }

  /** Practice mode: save the pick, then show the right answer and explanation. */
  async function pickAndCheck(questionId: string, letter: string) {
    if (!attemptId || checked[questionId] || checking) return;
    setAnswers((a) => ({ ...a, [questionId]: letter }));
    setChecking(questionId);
    setCheckError(null);
    const { data, error } = await createClient().rpc('check_practice_answer', {
      p_attempt: attemptId, p_question: questionId, p_choice: letter,
    });
    setChecking(null);
    const row = (data as Graded[] | null)?.[0];
    if (error || !row) {
      setAnswers((a) => { const n = { ...a }; delete n[questionId]; return n; });
      setCheckError(error?.message.includes('NOT_SIGNED_IN')
        ? START_ERRORS.NOT_SIGNED_IN
        : 'Could not check that answer. Please try again.');
      return;
    }
    // The first pick is the one that counts.
    if (row.chosen) setAnswers((a) => ({ ...a, [questionId]: row.chosen as string }));
    setChecked((c) => ({ ...c, [questionId]: row }));
  }

  // Remember which questions have been opened, for the palette.
  const currentId = attemptId && !results ? questions[index]?.id : undefined;
  useEffect(() => {
    if (currentId) setVisited((v) => (v[currentId] ? v : { ...v, [currentId]: true }));
  }, [currentId]);

  // ---------- before the test ----------
  if (!attemptId) {
    const count = drawn ? (plannedCount ?? questions.length) : questions.length;
    const pausedMatch: PausedMatch | undefined = slug && !drawn ? { paperSlug: slug }
      : topicSet ? { topicSet } : daily || asked || chapter ? { title: paperTitle } : custom ? { custom: true } : revision ? { revision: true } : undefined;
    return (
      <div className="bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
          <div className="card p-6 sm:p-8">
            <span className="tag tag-brand">{revision ? 'Revision test' : daily ? 'Daily quiz' : asked ? 'Most asked' : chapter ? 'Chapter test' : custom ? 'Mock test' : topicSet ? 'Topic-wise test' : 'Practice test'}</span>
            <h1 className="mt-3 text-2xl sm:text-3xl">{paperTitle}</h1>
            {pausedMatch && (
              <PausedTests match={pausedMatch} heading="Carry on where you paused" className="mt-5" />
            )}
            <dl className="mt-6 grid grid-cols-3 gap-3 text-center">
              {[['Questions', String(count), 'questions'], ['Exam minutes', String(minutes), 'clock'], ['Negative marks', 'None', 'check']].map(([k, v, icon]) => (
                <div key={k} className="rounded-lg border border-line bg-bg py-3">
                  <span className="mx-auto mb-1 grid h-8 w-8 place-items-center rounded-full bg-brand-soft text-brand">
                    <Icon name={icon as 'clock'} size={16} />
                  </span>
                  <dd className="font-display text-xl font-bold">{v}</dd>
                  <dt className="text-xs text-muted">{k}</dt>
                </div>
              ))}
            </dl>
            {chapter && chapter.sizes.length > 1 && (
              <div className="mt-6">
                <h2 className="text-base">How many questions?</h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  {chapter.sizes.map((n) => (
                    <Link key={n} href={`/paper/${chapter.slug}/practice?n=${n}`} replace scroll={false}
                      aria-current={n === chapter.count ? 'true' : undefined}
                      className={`btn btn-sm ${n === chapter.count ? 'btn-primary' : 'btn-outline'}`}>
                      {n === chapter.total ? `All ${n}` : n}
                    </Link>
                  ))}
                </div>
                <p className="mt-2 text-sm text-muted">
                  Picked from {chapter.total.toLocaleString('en-IN')} questions of this chapter. Questions you have not answered yet come first.
                </p>
              </div>
            )}
            <h2 className="mt-6 text-base">How do you want to take it?</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {([
                ['practice', 'Practice mode', 'target', [
                  'See the right answer and its explanation as soon as you pick an option.',
                  'No clock. Your first pick for each question counts.',
                ], 'Start practice'],
                ['exam', 'Exam mode', 'clock', [
                  perQuestion ? `Timed: ${minutes} minutes, one minute a question.` : daily ? `Timed: ${minutes} minutes for ${count} questions.` : `Timed like the real exam: ${minutes} minutes.`,
                  'It submits itself when time runs out. Answers and explanations come after you submit.',
                ], 'Start exam'],
              ] as const).map(([value, title, icon, lines, cta]) => (
                <div key={value} className="flex flex-col rounded-xl border border-line bg-bg p-4">
                  <span className="flex items-center gap-2 font-display text-lg font-bold">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-soft text-brand">
                      <Icon name={icon} size={16} />
                    </span>
                    {title}
                  </span>
                  <ul className="mt-2 flex-1 space-y-1.5 text-sm text-ink-2">
                    {lines.map((t) => (
                      <li key={t} className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-ok" />{t}</li>
                    ))}
                  </ul>
                  <button
                    onClick={() => start(value)}
                    disabled={starting}
                    className={`btn mt-4 w-full !py-3 ${value === 'practice' ? 'btn-primary' : 'btn-outline'}`}
                  >
                    {starting && mode === value ? 'Starting…' : cta}
                  </button>
                </div>
              ))}
            </div>
            {daily && (
              <p className="mt-4 text-sm text-muted">
                {!daily.today ? 'This is an old quiz, so it does not count for the day streak or the top 10.'
                  : !daily.ranked ? 'You have already taken today’s quiz. Taking it again does not change your place in the top 10.'
                  : `Both modes count for your day streak. For the top 10, take Exam mode first: only your first try counts, and its ${minutes} minutes can’t be paused. The clock runs on even if you close the page.`}
              </p>
            )}
            {startError && <p className="mt-4 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{startError}</p>}
            {daily && <DailyInvite date={daily.date} today={daily.today} questions={count} minutes={minutes} />}
            <div className="mt-4">
              <Link href={back} className="text-sm font-semibold text-brand">← {backText}</Link>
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
        <span className="tag tag-brand">{mode === 'practice' ? 'Practice result' : 'Result'}</span>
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

        {daily && <DailyResult set={daily.set} date={daily.date} score={score} total={results.length} practice={mode === 'practice'} />}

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
                <h3 className="mt-2 font-sans text-[0.95rem] font-medium leading-relaxed whitespace-pre-line">{questionText(q?.question)}</h3>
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
                <AnswerDetails r={r} />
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
          <Link href="/mistakes" className="btn btn-outline">Mistakes</Link>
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
  const practice = mode === 'practice';
  const checkedList = Object.values(checked);
  const rightCount = checkedList.filter((r) => r.is_correct).length;
  const wrongCount = checkedList.length - rightCount;
  const shownCheck = practice ? checked[q.id] : undefined;

  const stateOf = (id: string) =>
    practice
      ? (checked[id] ? (checked[id].is_correct ? 'pn-ans' : 'pn-skip') : '')
      : marked[id] ? 'pn-rev' : answers[id] ? 'pn-ans' : visited[id] ? 'pn-skip' : '';

  const legend = practice ? (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-ink-2">
      <li className="flex items-center gap-2"><span className="pn pn-ans !h-6 !w-6 !text-[0.7rem]">{rightCount}</span>Right</li>
      <li className="flex items-center gap-2"><span className="pn pn-skip !h-6 !w-6 !text-[0.7rem]">{wrongCount}</span>Wrong</li>
      <li className="flex items-center gap-2"><span className="pn !h-6 !w-6 !text-[0.7rem]">{questions.length - checkedList.length}</span>Not answered</li>
    </ul>
  ) : (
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
        <div className="mx-auto max-w-6xl px-4 flex items-center gap-2 sm:gap-3 py-2.5 text-sm whitespace-nowrap">
          <span className="hidden sm:block truncate font-semibold max-w-[22rem]">{paperTitle}</span>
          <span className="tabular-nums text-white/80">Q {index + 1}/{questions.length}</span>
          {practice ? (
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-semibold tabular-nums">
              <Icon name="target" size={15} /><span className="hidden sm:inline">Practice ·</span>{rightCount} right
            </span>
          ) : (
            <span
              className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold tabular-nums ${lowTime ? 'bg-bad' : 'bg-white/10'}`}
              role="timer" aria-live={lowTime ? 'polite' : 'off'} aria-label="Time left"
            >
              <Icon name="clock" size={15} />{mmss(left)}
            </span>
          )}
          {paused ? (
            <button onClick={resumeTest} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-semibold text-navy">
              <Icon name="play" size={14} />Resume
            </button>
          ) : (
            <>
              {!ranked && (
                <button onClick={() => void pause()} aria-label="Pause the test"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/30 px-2.5 py-1.5 font-medium">
                  <Icon name="pause" size={14} /><span className="hidden sm:inline">Pause</span>
                </button>
              )}
              <button onClick={() => setPaletteOpen((o) => !o)} aria-label={paletteOpen ? 'Close the question list' : 'All questions'} aria-expanded={paletteOpen}
                className="lg:hidden inline-flex items-center gap-1.5 rounded-full border border-white/30 px-2.5 py-1.5 font-medium">
                <Icon name="questions" size={14} /><span className="hidden sm:inline">{paletteOpen ? 'Close' : 'Questions'}</span>
              </button>
              <button onClick={() => setConfirming(true)} className="btn btn-success btn-sm">{practice ? 'Finish' : 'Submit'}</button>
            </>
          )}
        </div>
        {paletteOpen && !paused && (
          <div className="lg:hidden bg-surface text-ink border-b border-line">
            <div className="mx-auto max-w-6xl px-4 py-4 max-h-[65vh] overflow-y-auto space-y-4">
              {legend}
              {palette}
            </div>
          </div>
        )}
      </div>

      {paused ? (
        <div className="mx-auto max-w-xl px-4 py-10">
          <div className="card p-6 text-center sm:p-8">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-warn-soft text-warn">
              <Icon name="pause" size={22} />
            </span>
            <h1 className="mt-3 text-2xl">Test paused</h1>
            <p className="mt-2 text-ink-2">
              {practice ? 'Practice mode' : <>The clock has stopped at <strong className="tabular-nums">{mmss(left)}</strong> left</>}
              {' '}· {answeredCount} of {questions.length} answered
            </p>
            {saveNote && <p className="mt-3 text-sm text-muted" aria-live="polite">{saveNote}</p>}
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <button onClick={resumeTest} className="btn btn-primary !px-6 !py-3">
                <Icon name="play" size={16} />Resume the test
              </button>
              <Link href="/dashboard" className="btn btn-outline !py-3">Leave for now</Link>
            </div>
            <p className="mt-4 text-xs text-muted">
              The questions are hidden while the test is paused. Your paused tests are listed on your dashboard and in the app.
            </p>
          </div>
        </div>
      ) : (<>
      <div className="mx-auto max-w-6xl px-4">
        {confirming && (
          <div className="mt-4 card border-brand-line p-4 text-sm flex flex-wrap items-center gap-3">
            <span className="flex-1 min-w-[14rem]">
              {practice ? 'Finish practice? ' : 'Submit now? '}You have answered <strong>{answeredCount}</strong> of {questions.length}
              {!practice && markedCount > 0 && <>, with {markedCount} marked for review</>}.
            </span>
            <button onClick={() => setConfirming(false)} className="btn btn-outline btn-sm">Keep going</button>
            <button onClick={() => { setConfirming(false); void submit(); }} disabled={submitting} className="btn btn-success btn-sm">
              {submitting ? 'Submitting…' : practice ? 'Finish practice' : 'Submit test'}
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
              {!practice && marked[q.id] && <span className="tag bg-review-soft text-review">Marked for review</span>}
              {shownCheck && (shownCheck.is_correct
                ? <span className="tag tag-ok">Right</span>
                : <span className="tag tag-bad">Wrong</span>)}
              <span className="ml-auto text-xs text-muted">{practice ? 'Practice mode' : '+1 right · 0 wrong'}</span>
            </div>

            <div className="p-5 sm:p-7">
              <h1 className="font-sans text-[1.05rem] font-medium leading-relaxed whitespace-pre-line">{questionText(q.question)}</h1>

              {shownCheck ? (
                <div className="mt-5 space-y-2.5" aria-live="polite">
                  {options.map(([letter, text]) => (
                    <div key={letter} className={`opt ${letter === shownCheck.correct ? 'ok' : letter === shownCheck.chosen ? 'bad' : ''}`}>
                      <span className="opt-l" aria-hidden>{letter}</span>
                      <span className="flex-1">{text}</span>
                      {letter === shownCheck.correct && <span className="text-xs font-semibold text-ok">{shownCheck.is_correct ? 'Your answer · Correct' : 'Correct answer'}</span>}
                      {letter === shownCheck.chosen && letter !== shownCheck.correct && <span className="text-xs font-semibold text-bad">Your answer</span>}
                    </div>
                  ))}
                  <div className="pt-1"><AnswerDetails r={shownCheck} /></div>
                </div>
              ) : practice ? (
                <div className="mt-5 space-y-2.5" role="radiogroup" aria-label="Options" aria-busy={checking === q.id}>
                  {options.map(([letter, text]) => {
                    const picked = answers[q.id] === letter;
                    return (
                      <label key={letter} className={`opt hover:border-brand-line ${picked ? 'sel' : ''} ${checking ? 'cursor-wait' : 'cursor-pointer'}`}>
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          checked={picked}
                          disabled={Boolean(checking)}
                          onChange={() => void pickAndCheck(q.id, letter)}
                          className="sr-only"
                        />
                        <span className="opt-l" aria-hidden>{letter}</span>
                        <span className="flex-1">{text}</span>
                        {picked && checking === q.id && <span className="text-xs text-muted">Checking…</span>}
                      </label>
                    );
                  })}
                  {checkError && <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{checkError}</p>}
                  {!checkError && <p className="text-xs text-muted">Pick an option to see the right answer and its explanation.</p>}
                </div>
              ) : (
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
              )}
            </div>

            <div className="hidden lg:flex flex-wrap gap-2 border-t border-line px-5 py-3">
              {!practice && (
                <>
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
                </>
              )}
              <button onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} className="btn btn-outline btn-sm ml-auto">
                Previous
              </button>
              {isLast ? (
                <button onClick={() => setConfirming(true)} className="btn btn-success btn-sm">{practice ? 'Finish practice' : 'Finish and submit'}</button>
              ) : (
                <button onClick={next} className="btn btn-primary btn-sm">{practice ? 'Next' : 'Save & next'}</button>
              )}
            </div>
          </section>

          <aside className="hidden lg:block card p-4 lg:sticky lg:top-16">
            {legend}
            <h2 className="mt-4 mb-2 border-t border-line pt-3 text-sm">All questions</h2>
            <div className="max-h-[50vh] overflow-y-auto pr-1">{palette}</div>
            <button onClick={() => setConfirming(true)} className="btn btn-success w-full mt-4">{practice ? 'Finish practice' : 'Submit test'}</button>
          </aside>
        </div>

        {/* Phone: question tools and previous / next. */}
        {!practice && <div className="lg:hidden mt-3 flex gap-2 text-sm">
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
        </div>}
      </div>

      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-line px-4 py-3">
        <div className="flex gap-2">
          <button onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} className="btn btn-outline flex-1">
            Previous
          </button>
          {isLast ? (
            <button onClick={() => setConfirming(true)} className="btn btn-success flex-1">Finish</button>
          ) : (
            <button onClick={next} className="btn btn-primary flex-1">{practice ? 'Next' : 'Save & next'}</button>
          )}
        </div>
      </div>
      </>)}
    </div>
  );
}
