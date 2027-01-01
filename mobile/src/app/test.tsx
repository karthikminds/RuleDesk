import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ResultList, RuleBox, optionsOf } from '../components/AnswerCard';
import { Button, Card, Chip, Empty, Icon, Loading, Notice, Tag, s, type IconName } from '../components/ui';
import { useAuth } from '../lib/auth';
import { DAILY_QUESTIONS, dailyTitle, isDailyTitle, type DailyHome } from '../lib/dailyQuiz';
import { isMostAskedTitle } from '../lib/mostAsked';
import { questionText } from '../lib/questionText';
import { supabase } from '../lib/supabase';
import { C } from '../lib/theme';
import { EXAM_MODELS, modelCounts, modelTotal } from '../lib/mockTests';
import { chapterTitle, isChapterTitle, type Graded, type TestQuestion } from '../lib/types';
import { DailyInvite } from '../components/DailyInvite';
import { DailyResult } from '../components/DailyResult';
import { PausedTests, type PausedMatch } from '../components/PausedTests';

type Kind = 'paper' | 'topic' | 'revision' | 'mock' | 'chapter' | 'daily' | 'asked';
type Mode = 'exam' | 'practice';
type Params = {
  kind?: Kind; slug?: string; set?: string; title?: string; mode?: string; count?: string; topic?: string; model?: string;
  /** A Most asked test: set = 'gfr' or a rule's key. A Daily quiz: set, its date and minutes, and 'ranked' (can still go on today's top 10), 'again' or 'old'. */
  date?: string; mins?: string; day?: string;
  /** Resume a paused test: resume = 'attempt' | 'revision', id = its id. */
  resume?: string; id?: string;
};

/** A paused test as resume_test returns it. */
type Resumed = {
  kind: 'attempt' | 'revision'; id: string; mode: Mode; title: string;
  paper_id: string | null; paper_slug: string | null; topic_set: string | null; custom: boolean;
  seconds_left: number | null; limit_seconds: number | null; elapsed_seconds: number; current_index: number;
  answers: Record<string, string>; marked: Record<string, boolean>; visited: Record<string, boolean>;
  questions: TestQuestion[]; checked: Graded[];
};

const RESUME_ERRORS: Record<string, string> = {
  TEST_NOT_OPEN: 'This test has already been submitted.',
  NOT_PAUSED: 'This test was not paused, so there is nothing saved to resume.',
  PASS_REQUIRED: 'This test is part of RuleDesk Pass.',
  PAPER_NOT_OPEN: 'This paper is not open to your account right now.',
};

/** How often a running test saves its place (also saved on pause and when the app is left). */
const SAVE_EVERY_MS = 20_000;

const START_ERRORS: Record<string, string> = {
  PASS_REQUIRED: 'This test is part of RuleDesk Pass.',
  TOPIC_TESTS_OFF: 'Topic tests are not open yet.',
  CUSTOM_TESTS_OFF: 'Mock tests are not open yet.',
  NO_QUESTIONS: 'There are no questions on these topics yet.',
  DAILY_QUIZ_OFF: 'The Daily quiz is not open yet.',
  MOST_ASKED_OFF: 'Most asked tests are not open yet.',
  RULE_NOT_FOUND: 'This rule could not be found.',
  NOT_OPEN_YET: 'This quiz is not open yet. It opens at midnight on its own day.',
  NOT_SIGNED_IN: 'Your session ended. Please log in again.',
  CHAPTER_NOT_FOUND: 'This chapter could not be found.',
  NOTHING_TO_REVISE: 'There is nothing to revise yet. Take a test first.',
};

const mmss = (sec: number) => {
  const v = Math.max(0, sec);
  const h = Math.floor(v / 3600);
  const m = Math.floor((v % 3600) / 60);
  const ss = String(v % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${String(m).padStart(2, '0')}:${ss}`;
};

export default function TestScreen() {
  const p = useLocalSearchParams<Params>();
  const resumeKind = p.resume === 'attempt' || p.resume === 'revision' ? p.resume : null;
  const [kind, setKind] = useState<Kind>(p.kind && ['topic', 'revision', 'mock', 'chapter', 'daily', 'asked'].includes(p.kind) ? p.kind : 'paper');
  const model = kind === 'mock' ? EXAM_MODELS.find((m) => m.code === p.model) : undefined;
  const insets = useSafeAreaInsets();
  const { session, ready } = useAuth();

  // ---- setup ----
  const [title, setTitle] = useState(p.title ?? '');
  const [paperId, setPaperId] = useState<string | null>(null);
  const [planned, setPlanned] = useState(0);
  /** Questions the chapter has, to offer 25, 50, 100 or all of them. */
  const [chapterSize, setChapterSize] = useState(0);
  const [minutes, setMinutes] = useState(0);
  /** The day's quiz this is, for its result. */
  const [daily, setDaily] = useState<{ set: number; date: string } | null>(
    p.kind === 'daily' && p.set && p.date ? { set: Number(p.set), date: p.date } : null);
  /**
   * The try that can go on the day's top 10. Its clock never stops: no Pause, and it runs on
   * while the app is closed, so nobody can stop it to look up answers.
   */
  const [ranked, setRanked] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  // ---- test ----
  const [questions, setQuestions] = useState<TestQuestion[]>([]);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('exam');
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [visited, setVisited] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState(Date.now());
  // The clock: time left and time spent at the last start or pause, and when it
  // last started running (null while paused). It only counts while running.
  const clock = useRef<{ left: number; elapsed: number; since: number | null }>({ left: 0, elapsed: 0, since: null });
  const [paused, setPaused] = useState(false);
  const [limitSec, setLimitSec] = useState(0);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [checked, setChecked] = useState<Record<string, Graded>>({});
  const [checking, setChecking] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // ---- results ----
  const [results, setResults] = useState<Graded[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submitted = useRef(false);

  // Load what the intro card needs.
  useEffect(() => {
    if (!ready) return;
    if (!session) { setLoaded(true); return; }
    (async () => {
      if (resumeKind) {
        const { data, error } = await supabase.rpc('resume_test', { p_kind: resumeKind, p_id: p.id ?? '' });
        const r = data as Resumed | null;
        if (error || !r || r.questions.length === 0) {
          const code = error ? Object.keys(RESUME_ERRORS).find((k) => error.message.includes(k)) : undefined;
          setSetupError(code ? RESUME_ERRORS[code] : 'Could not load this test. Check your internet and try again.');
          setLoaded(true);
          return;
        }
        setKind(r.paper_slug ? 'paper' : r.topic_set ? 'topic' : r.custom ? (isDailyTitle(r.title) ? 'daily' : isMostAskedTitle(r.title) ? 'asked' : isChapterTitle(r.title) ? 'chapter' : 'mock') : r.kind === 'revision' ? 'revision' : 'paper');
        setTitle(r.title);
        setPaperId(r.paper_id);
        setQuestions(r.questions);
        setPlanned(r.questions.length);
        const limit = r.limit_seconds ?? r.questions.length * 60;
        setLimitSec(limit);
        setMinutes(Math.round(limit / 60));
        setMode(r.mode);
        setAnswers({
          ...r.answers,
          // In Practice mode the answers checked on the server are the ones that count.
          ...Object.fromEntries(r.checked.filter((c) => c.chosen).map((c) => [c.question_id, c.chosen as string])),
        });
        setMarked(r.marked);
        setVisited(r.visited);
        setChecked(Object.fromEntries(r.checked.map((c) => [c.question_id, c])));
        setIndex(Math.min(Math.max(0, r.current_index), r.questions.length - 1));
        let left = r.seconds_left ?? 0;
        let running = false;
        if (r.custom && isDailyTitle(r.title)) {
          const home = (await supabase.rpc('daily_quiz_home')).data as DailyHome | null;
          const q = home?.quizzes.find((x) => dailyTitle(x.quiz_date) === r.title);
          if (q) setDaily({ set: q.set_no, date: q.quiz_date });
          if (q?.open_ranked && q.open_attempt === r.id) { running = true; left = q.open_left ?? 0; setRanked(true); }
        }
        // An Exam test whose time ran out goes straight to submitting; any other opens paused.
        const expired = r.mode === 'exam' && left <= 0;
        clock.current = { left, elapsed: r.elapsed_seconds, since: expired || running ? Date.now() : null };
        setPaused(!expired && !running);
        setNow(Date.now());
        setAttemptId(r.id);
        setLoaded(true);
        return;
      }
      if (kind === 'paper') {
        const OFFLINE = 'Could not load this paper. Check your internet and try again.';
        const { data: paper, error: pErr } = await supabase.from('papers').select('id,title,duration_min').eq('slug', p.slug ?? '').maybeSingle();
        if (pErr) { setSetupError(OFFLINE); setLoaded(true); return; }
        if (!paper) { setSetupError('This paper could not be found.'); setLoaded(true); return; }
        const { data: ok, error: oErr } = await supabase.rpc('can_open_paper', { p_paper: paper.id });
        if (oErr) { setSetupError(OFFLINE); setLoaded(true); return; }
        if (!ok) { setSetupError('Open this paper on its page first.'); setLoaded(true); return; }
        // `correct` is not readable before the test is graded, so it is not asked for.
        const { data: rows, error: qErr } = await supabase
          .from('questions')
          .select('id,q_no,question,option_a,option_b,option_c,option_d,topic_code,difficulty')
          .eq('paper_id', paper.id).order('q_no');
        if (qErr) { setSetupError(OFFLINE); setLoaded(true); return; }
        const qs = (rows ?? []) as TestQuestion[];
        setTitle(paper.title);
        setPaperId(paper.id);
        setQuestions(qs);
        setPlanned(qs.length);
        setMinutes(paper.duration_min || Math.max(1, qs.length));
        if (qs.length === 0) setSetupError("This paper's questions are not loaded yet.");
      } else if (kind === 'chapter') {
        const { data: ch, error: cErr } = await supabase.from('papers').select('title,question_count').eq('slug', p.slug ?? '').maybeSingle();
        if (cErr) { setSetupError('Could not load this chapter. Check your internet and try again.'); setLoaded(true); return; }
        if (!ch) { setSetupError('This chapter could not be found.'); setLoaded(true); return; }
        // Its own questions and the exam questions of the chapter together, as on the website
        // and as the test itself is drawn. Without that count, its own questions only.
        const { data: info } = await supabase.rpc('chapter_info', { p_slug: p.slug ?? '' });
        const both = (Number(info?.own) || 0) + (Number(info?.exam) || 0);
        const n = both || (ch.question_count ?? 0);
        setTitle(chapterTitle(ch.title));
        setChapterSize(n);
        setPlanned(Math.min(25, n));
        setMinutes(Math.min(25, n));
        if (n === 0) setSetupError("This chapter's questions are not loaded yet.");
      } else if (kind === 'daily') {
        if (!daily) { setSetupError('This quiz could not be found.'); setLoaded(true); return; }
        setTitle(dailyTitle(daily.date));
        setPlanned(DAILY_QUESTIONS);
        setMinutes(Number(p.mins) || 20);
      } else if (kind === 'asked') {
        const { data, error } = await supabase.rpc('most_asked_test_info', { p_key: p.set ?? '' });
        const info = data as { title: string; questions: number } | null;
        if (error) setSetupError('Could not load this test. Check your internet and try again.');
        else if (!info?.questions) setSetupError('This test could not be found.');
        else { setTitle(info.title); setPlanned(info.questions); setMinutes(info.questions); }
      } else if (kind === 'mock') {
        if (!model) { setSetupError('This mock test could not be found.'); setLoaded(true); return; }
        setTitle(model.title);
        setPlanned(modelTotal(model));
        setMinutes(model.minutes);
      } else if (kind === 'topic') {
        const { data } = await supabase.rpc('topic_test_config');
        const row = (Array.isArray(data) ? data[0] : data) as { questions?: number; minutes?: number } | null;
        setPlanned(Number(row?.questions ?? 25) || 25);
        setMinutes(Number(row?.minutes ?? 25) || 25);
      } else {
        const n = Math.max(5, Math.min(50, Number(p.count ?? 20) || 20));
        setPlanned(n);
        setMinutes(n);
        if (!title) setTitle('Revision: my mistakes');
      }
      setLoaded(true);
    })();
  }, [ready, session, p.kind, p.slug, p.count, p.model, resumeKind, p.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- clock ----
  const leftAt = (t: number) => {
    const c = clock.current;
    return c.since ? c.left - Math.floor(Math.max(0, t - c.since) / 1000) : c.left;
  };
  const elapsedNow = () => {
    const c = clock.current;
    return c.since ? c.elapsed + Math.floor(Math.max(0, Date.now() - c.since) / 1000) : c.elapsed;
  };
  const running = Boolean(attemptId) && !results && !paused;
  useEffect(() => {
    if (!running || mode === 'practice') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running, mode]);
  const left = leftAt(now);

  const submit = useCallback(async () => {
    if (submitted.current || !attemptId) return;
    submitted.current = true;
    setSubmitting(true);
    setSubmitError(null);
    const { data, error } = kind === 'revision'
      ? await supabase.rpc('grade_revision', { p_session: attemptId, p_answers: answers })
      : await supabase.rpc('grade_attempt', { p_attempt_id: attemptId, p_answers: answers });
    setSubmitting(false);
    if (error) {
      submitted.current = false;
      setSubmitError(/network|fetch/i.test(error.message)
        ? 'No internet connection. Your answers are kept; please submit again.'
        : 'Could not submit. Please try again.');
      return;
    }
    setResults((data ?? []) as Graded[]);
  }, [attemptId, answers, kind]);

  useEffect(() => {
    // Time is up: submit. If that fails (no internet), try again every 10 seconds.
    if (running && mode === 'exam' && left <= 0 && (!submitError || (-left) % 10 === 0)) void submit();
  }, [left, running, mode, submit, submitError]);

  // ---- saving the place ----
  const latest = useRef({ title, answers, marked, visited, index, mode, limitSec, paused });
  useEffect(() => { latest.current = { title, answers, marked, visited, index, mode, limitSec, paused }; });

  /** Keep the test's place on the server, so it can be resumed later, here or on the website. */
  const saveProgress = useCallback(async (pause?: boolean) => {
    if (!attemptId || submitted.current) return true;
    const st = latest.current;
    const { error } = await supabase.rpc('save_test_progress', {
      p_kind: kind === 'revision' ? 'revision' : 'attempt',
      p_id: attemptId,
      p_state: {
        title: st.title, seconds_left: st.mode === 'practice' ? null : Math.max(0, leftAt(Date.now())),
        limit_seconds: st.limitSec, elapsed_seconds: elapsedNow(), current_index: st.index,
        answers: st.answers, marked: st.marked, visited: st.visited, paused: pause ?? st.paused,
      },
    });
    return !error;
  }, [attemptId, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const pauseTest = useCallback(async () => {
    const c = clock.current;
    if (ranked) return saveProgress(true); // kept so it can be opened again, but the clock runs on
    if (!c.since) return saveProgress(true); // already paused
    // Time already up in Exam mode: nothing to pause, the test is submitting.
    if (latest.current.mode === 'exam' && leftAt(Date.now()) <= 0) return true;
    clock.current = { left: leftAt(Date.now()), elapsed: elapsedNow(), since: null };
    latest.current = { ...latest.current, paused: true };
    setPaused(true);
    setPaletteOpen(false);
    setSaveNote('Saving…');
    const ok = await saveProgress(true);
    setSaveNote(ok ? 'Saved. Carry on now, or later from My study or My tests, in the app or on ruledesk.in.'
      : 'Could not save just now. Check your internet, then press Resume and Pause again.');
    return ok;
  }, [saveProgress, ranked]); // eslint-disable-line react-hooks/exhaustive-deps

  function resumeTest() {
    clock.current = { ...clock.current, since: Date.now() };
    latest.current = { ...latest.current, paused: false };
    setNow(Date.now());
    setPaused(false);
    setSaveNote(null);
    void saveProgress(false);
  }

  // Save every few seconds while the test runs.
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => { void saveProgress(); }, SAVE_EVERY_MS);
    return () => clearInterval(t);
  }, [running, saveProgress]);

  // The try for the top 10 can't be paused, so each answer is saved as it is
  // given: an app that closes by itself then loses nothing while the clock runs.
  useEffect(() => {
    if (!ranked || !running) return;
    const t = setTimeout(() => { void saveProgress(); }, 700);
    return () => clearTimeout(t);
  }, [ranked, running, answers, saveProgress]);

  // Leaving the app (home button, a call, another app) pauses the test and saves it.
  useEffect(() => {
    if (!attemptId || results) return;
    const sub = AppState.addEventListener('change', (st) => { if (st === 'background') void pauseTest(); });
    return () => sub.remove();
  }, [attemptId, results, pauseTest]);

  // Leaving in the middle of a test asks first. "Leave" must switch the guard off and then
  // repeat the blocked step with `repeat()`; dispatching the action again while the guard is
  // still on only blocks it a second time, so the test screen stayed open.
  const inTest = Boolean(attemptId) && !results;
  const [leaving, setLeaving] = useState(false);
  // Leaving pauses the test, so it can be resumed later from My study or My tests.
  usePreventRemove(inTest && !leaving, ({ repeat }) => {
    const leave = () => { setLeaving(true); repeat(); };
    const failed = () => Alert.alert('Could not save your place', 'Check your internet. If you leave now, this test cannot be resumed.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave anyway', style: 'destructive', onPress: leave },
    ]);
    // Already paused: save once more and go, no need to ask.
    if (latest.current.paused) { void pauseTest().then((ok) => (ok ? leave() : failed())); return; }
    if (ranked) {
      Alert.alert('Leave the quiz?', 'The clock keeps running. Your answers are kept, so you can come back before the time is over.', [
        { text: 'Stay', style: 'cancel' },
        { text: 'Leave', onPress: async () => { if (await pauseTest()) leave(); else failed(); } },
      ]);
      return;
    }
    Alert.alert('Pause and leave?', 'Your answers and the time left are kept. Carry on later from My study or My tests, in the app or on ruledesk.in.', [
      { text: 'Stay', style: 'cancel' },
      {
        text: 'Pause and leave',
        onPress: async () => {
          if (await pauseTest()) leave(); else failed();
        },
      },
    ]);
  });

  const currentId = inTest ? questions[index]?.id : undefined;
  useEffect(() => {
    if (currentId) setVisited((v) => (v[currentId] ? v : { ...v, [currentId]: true }));
  }, [currentId]);

  async function start(chosen: Mode) {
    if (!session) return;
    setMode(chosen);
    setStarting(true);
    setStartError(null);
    if (kind === 'paper') {
      const { data, error } = await supabase.from('attempts').insert({ user_id: session.user.id, paper_id: paperId, mode: chosen }).select('id').single();
      setStarting(false);
      if (error) { setStartError('Could not start the test. Please try again.'); return; }
      clock.current = { left: minutes * 60, elapsed: 0, since: Date.now() };
      setLimitSec(minutes * 60);
      setPaused(false);
      setNow(Date.now());
      setAttemptId(data.id);
      return;
    }
    const { data: rows, error } = kind === 'revision'
      ? await supabase.rpc(chosen === 'practice' ? 'start_revision_practice' : 'start_revision_test', { p_mode: p.mode ?? 'mistakes', p_count: planned, p_topic: p.topic ?? null })
      : kind === 'mock' && model
        ? await supabase.rpc('start_custom_test', { p_title: model.title, p_counts: modelCounts(model), p_mode: chosen })
        : kind === 'chapter'
          ? await supabase.rpc('start_chapter_test', { p_slug: p.slug, p_count: planned, p_mode: chosen })
        : kind === 'daily'
          ? await supabase.rpc('start_daily_quiz', { p_set: daily?.set, p_mode: chosen })
        : kind === 'asked'
          ? await supabase.rpc('start_most_asked_test', { p_key: p.set, p_mode: chosen })
          : await supabase.rpc('start_topic_test', { p_set: p.set, p_mode: chosen });
    setStarting(false);
    if (error) {
      const code = Object.keys(START_ERRORS).find((k) => error.message.includes(k));
      setStartError(code ? START_ERRORS[code] : /network|fetch/i.test(error.message) ? 'No internet connection. Please try again.' : 'Could not start the test. Please try again.');
      return;
    }
    type Row = TestQuestion & { ranked?: boolean; seconds_left?: number; attempt_id?: string; session_id?: string; question_id: string; pos: number };
    const picked = (rows ?? []) as Row[];
    if (picked.length === 0) {
      setStartError(kind === 'revision' ? START_ERRORS.NOTHING_TO_REVISE : START_ERRORS.NO_QUESTIONS);
      return;
    }
    setQuestions(picked.map((r) => ({
      id: r.question_id, q_no: r.pos, question: r.question,
      option_a: r.option_a, option_b: r.option_b, option_c: r.option_c, option_d: r.option_d,
      topic_code: r.topic_code, difficulty: r.difficulty,
    })));
    setIndex(0);
    const mins = kind === 'revision' || kind === 'chapter' || kind === 'asked' ? picked.length : minutes;
    setPlanned(picked.length);
    setMinutes(mins);
    setRanked(Boolean(picked[0].ranked));
    clock.current = { left: picked[0].seconds_left ?? mins * 60, elapsed: 0, since: Date.now() };
    setLimitSec(mins * 60);
    setPaused(false);
    setNow(Date.now());
    setAttemptId(picked[0].attempt_id ?? picked[0].session_id ?? null);
  }

  async function pick(qid: string, letter: string) {
    if (submitted.current) return;
    if (mode === 'exam') {
      if (paused || leftAt(Date.now()) <= 0) return; // paused, or time is up: answers are locked
      setAnswers((a) => (a[qid] === letter ? (({ [qid]: _, ...rest }) => rest)(a) : { ...a, [qid]: letter }));
      return;
    }
    // Practice mode: the first pick counts, then the answer shows.
    if (!attemptId || paused || checked[qid] || checking) return;
    setAnswers((a) => ({ ...a, [qid]: letter }));
    setChecking(qid);
    const { data, error } = await supabase.rpc('check_practice_answer', { p_attempt: attemptId, p_question: qid, p_choice: letter });
    setChecking(null);
    const row = (data as Graded[] | null)?.[0];
    if (error || !row) {
      setAnswers((a) => (({ [qid]: _, ...rest }) => rest)(a));
      Alert.alert('Could not check that answer', 'Please check your internet and try again.');
      return;
    }
    if (row.chosen) setAnswers((a) => ({ ...a, [qid]: row.chosen as string }));
    setChecked((c) => ({ ...c, [qid]: row }));
  }

  function confirmSubmit() {
    const unanswered = questions.length - Object.keys(answers).length;
    Alert.alert(
      'Submit the test?',
      unanswered > 0 ? `${unanswered} ${unanswered === 1 ? 'question is' : 'questions are'} not answered.` : 'You have answered every question.',
      [{ text: 'Keep going', style: 'cancel' }, { text: 'Submit', onPress: () => void submit() }],
    );
  }

  const qById = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  // Number results by their place in this test (a topic test mixes papers, so the
  // source paper's question number would read like "Q47 of 25").
  const posById = useMemo(() => new Map(questions.map((q, i) => [q.id, i + 1])), [questions]);

  // ---------- states before the test ----------
  if (!ready || !loaded) return <Loading />;
  if (!session) {
    return <Empty icon="log-in-outline" title="Log in to take tests" body="Your answers and scores are saved to your account." action={<Button title="Log in" onPress={() => router.replace('/login')} />} />;
  }
  if (setupError) return <Empty icon="alert-circle-outline" title={setupError} action={<Button title="Go back" kind="outline" onPress={() => router.back()} />} />;

  if (!attemptId) {
    const pausedMatch: PausedMatch | undefined = kind === 'paper' && p.slug ? { paperSlug: p.slug }
      : kind === 'topic' && p.set ? { topicSet: p.set }
      : kind === 'mock' ? { mock: true }
      : kind === 'chapter' ? { chapter: title }
      : kind === 'daily' ? { daily: title }
      : kind === 'asked' ? { asked: title }
      : kind === 'revision' ? { revision: true } : undefined;
    const label = kind === 'revision' ? 'Revision test' : kind === 'topic' ? 'Topic test' : kind === 'mock' ? 'Mock test' : kind === 'chapter' ? 'Chapter practice' : kind === 'daily' ? 'Daily quiz' : kind === 'asked' ? 'Most asked' : 'Practice test';
    const facts: [string, string, IconName][] = [
      ['Questions', String(planned), 'list'],
      ['Exam minutes', String(minutes), 'time'],
      ['Negative marks', 'None', 'checkmark-circle'],
    ];
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.pad}>
        <Stack.Screen options={{ title: label }} />
        <Card>
          <Tag text={label} />
          <Text style={[s.h1, { fontSize: 21, lineHeight: 28, marginTop: 10 }]}>{title}</Text>
          <View style={[s.row, { marginTop: 16, gap: 8 }]}>
            {facts.map(([k, v, ic]) => (
              <View key={k} style={{ flex: 1, backgroundColor: C.bg, borderRadius: 14, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: C.line }}>
                <Icon name={ic} size={18} color={C.brand} />
                <Text style={{ fontSize: 20, fontWeight: '800', color: C.ink, marginTop: 4 }}>{v}</Text>
                <Text style={{ fontSize: 12, color: C.muted }}>{k}</Text>
              </View>
            ))}
          </View>
          {kind === 'chapter' && chapterSize > 25 && (
            <View style={{ marginTop: 16 }}>
              <Text style={[s.h3, { fontSize: 15 }]}>How many questions?</Text>
              <View style={[s.row, { marginTop: 8, flexWrap: 'wrap' }]}>
                {[25, 50, 100].filter((n) => n < chapterSize).concat(chapterSize <= 300 ? chapterSize : 200).map((n) => (
                  <Chip key={n} label={n === chapterSize ? `All ${n}` : String(n)} on={planned === n} onPress={() => { setPlanned(n); setMinutes(n); }} />
                ))}
              </View>
              <Text style={[s.muted, { marginTop: 8, fontSize: 13 }]}>Questions you have not answered yet come first.</Text>
            </View>
          )}
          <View style={{ marginTop: 16, gap: 12 }}>
            <Card style={{ backgroundColor: C.bg }}>
              <Text style={s.h3}>Practice mode</Text>
              <Text style={[s.muted, { marginTop: 4 }]}>See the right answer and its explanation as soon as you pick. No clock. Your first pick counts.</Text>
              <Button title="Start practice" busy={starting && mode === 'practice'} disabled={starting} style={{ marginTop: 10 }} onPress={() => start('practice')} />
            </Card>
            <Card style={{ backgroundColor: C.bg }}>
              <Text style={s.h3}>Exam mode</Text>
              <Text style={[s.muted, { marginTop: 4 }]}>{kind === 'revision' || kind === 'daily' || kind === 'asked' ? `Timed: ${minutes} minutes.` : `Timed like the real exam: ${minutes} minutes.`} It submits itself when time runs out. Answers come after you submit.</Text>
              <Button title="Start exam" kind="outline" busy={starting && mode === 'exam'} disabled={starting} style={{ marginTop: 10 }} onPress={() => start('exam')} />
            </Card>
          </View>
          {kind === 'daily' && (
            <Text style={[s.muted, { marginTop: 14, fontSize: 13 }]}>
              {p.day === 'ranked' ? `Both modes count for your day streak. For the top 10, take Exam mode first: only your first try counts, and its ${minutes} minutes can’t be paused. The clock runs on even if you close the app.`
                : p.day === 'again' ? 'You have already taken today’s quiz. Taking it again does not change your place in the top 10.'
                : 'This is an old quiz, so it does not count for the day streak or the top 10.'}
            </Text>
          )}
          {startError && <Notice text={startError} />}
          {kind === 'daily' && daily && <DailyInvite date={daily.date} today={p.day !== 'old'} questions={planned} minutes={minutes} />}
        </Card>
        {pausedMatch && (
          <View style={{ marginTop: 8 }}>
            <PausedTests match={pausedMatch} title="Carry on where you paused" replace />
          </View>
        )}
      </ScrollView>
    );
  }

  // ---------- results ----------
  if (results) {
    const items = [...results]
      .sort((x, y) => (posById.get(x.question_id) ?? x.q_no) - (posById.get(y.question_id) ?? y.q_no))
      .flatMap((r) => {
        const q = qById.get(r.question_id);
        return q ? [{
          ...r, q_no: posById.get(r.question_id) ?? r.q_no, question: q.question,
          option_a: q.option_a, option_b: q.option_b, option_c: q.option_c, option_d: q.option_d,
        }] : [];
      });
    return (
      <View style={s.screen}>
        <Stack.Screen options={{ title: 'Your result', headerBackVisible: false, headerLeft: () => null, headerRight: () => null }} />
        <ResultList title={title} items={items} bottom={insets.bottom + 90}
          below={daily ? <DailyResult set={daily.set} date={daily.date} score={items.filter((x) => x.is_correct).length} total={items.length} practice={mode === 'practice'} /> : undefined}
          note="Wrong and skipped questions are added to your Mistakes to revise. You can open this test again from My tests." />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, paddingBottom: insets.bottom + 12, backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.line }}>
          <Button title="Done" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  // ---------- the test ----------
  const q = questions[index];
  const done = checked[q.id];
  const answeredCount = Object.keys(answers).length;
  /** The last minute of a running exam: the clock turns red. */
  const hurry = mode === 'exam' && left <= 60 && !paused;

  return (
    <View style={s.screen}>
      <Stack.Screen
        options={{
          title: `Q ${index + 1} of ${questions.length}`,
          headerRight: () => (
            <View style={[s.row, { gap: 8 }]}>
              {mode === 'exam' ? (
                <View accessible accessibilityLabel={`${mmss(left)} left`}
                  style={[s.row, { gap: 4, backgroundColor: hurry ? C.bad : C.brandSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }]}>
                  <Icon name="time-outline" size={16} color={hurry ? '#fff' : C.brand} />
                  <Text style={{ color: hurry ? '#fff' : C.brand, fontWeight: '800', fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.2}>{mmss(left)}</Text>
                </View>
              ) : (
                <Text style={{ color: C.muted, fontWeight: '700' }} maxFontSizeMultiplier={1.2}>Practice</Text>
              )}
              {!paused && !submitting && !ranked && (
                <Pressable onPress={() => void pauseTest()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Pause the test"
                  style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="pause" size={18} color={C.brand} />
                </Pressable>
              )}
            </View>
          ),
        }}
      />
      <View style={{ height: 4, backgroundColor: C.line }}>
        <View style={{ height: 4, width: `${(100 * answeredCount) / questions.length}%`, backgroundColor: C.brand }} />
      </View>
      {paused ? (
        <ScrollView contentContainerStyle={[s.pad, { paddingBottom: insets.bottom + 24 }]}>
          <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="pause" size={28} color={C.brand} />
            </View>
            <Text style={[s.h2, { marginTop: 12 }]}>Test paused</Text>
            <Text style={[s.muted, { marginTop: 6, textAlign: 'center' }]}>
              {mode === 'exam' ? `The clock is stopped at ${mmss(left)}. ` : ''}{answeredCount} of {questions.length} answered.
            </Text>
            <Text style={[s.muted, { marginTop: 6, textAlign: 'center', fontSize: 13 }]}>
              {saveNote ?? 'Your place is saved. Carry on now, or later from My study or My tests, in the app or on ruledesk.in.'}
            </Text>
            <Button title="Resume the test" icon="play" style={{ marginTop: 16, alignSelf: 'stretch' }} onPress={resumeTest} />
            <Button title="Leave for now" kind="outline" style={{ marginTop: 10, alignSelf: 'stretch' }} onPress={() => router.back()} />
            <Text style={[s.muted, { marginTop: 12, textAlign: 'center', fontSize: 12 }]}>Questions are hidden while the test is paused.</Text>
          </Card>
        </ScrollView>
      ) : (<>
      <ScrollView contentContainerStyle={[s.pad, { paddingBottom: 24 }]}>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Text style={s.muted}>{answeredCount} of {questions.length} answered</Text>
          {marked[q.id] && <Tag text="Marked for review" tone="review" />}
        </View>
        <Text style={[s.body, { fontSize: 17, lineHeight: 26, marginTop: 12 }]}>{questionText(q.question)}</Text>
        <View style={{ marginTop: 16, gap: 10 }}>
          {optionsOf(q).map(([l, text]) => {
            const mine = answers[q.id] === l;
            let bg = C.surface, border = C.line, badgeBg = C.mutedSoft, badgeFg = C.ink2;
            if (done) {
              if (l === done.correct) { bg = C.okSoft; border = C.ok; badgeBg = C.ok; badgeFg = '#fff'; }
              else if (mine) { bg = C.badSoft; border = C.bad; badgeBg = C.bad; badgeFg = '#fff'; }
            } else if (mine) { bg = C.brandSoft; border = C.brand; badgeBg = C.brand; badgeFg = '#fff'; }
            return (
              <Pressable
                key={l}
                onPress={() => pick(q.id, l)}
                disabled={Boolean(done) || checking === q.id}
                style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1.5, borderColor: border, backgroundColor: bg }, pressed && { opacity: 0.8 }]}
              >
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: badgeBg, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontWeight: '800', color: badgeFg }}>{l}</Text>
                </View>
                <Text style={[s.body, { flex: 1 }]}>{text}</Text>
              </Pressable>
            );
          })}
        </View>
        {mode === 'practice' && checking === q.id && <Text style={[s.muted, { marginTop: 10 }]}>Checking…</Text>}
        {done && (
          <Card style={{ marginTop: 14, borderColor: done.is_correct ? C.ok : C.bad }}>
            <Text style={[s.h3, { color: done.is_correct ? C.ok : C.bad }]}>{done.is_correct ? 'Correct' : `Not quite. The answer is ${done.correct}.`}</Text>
            <RuleBox r={done} />
          </Card>
        )}
        {mode === 'exam' && answers[q.id] && (
          <Text style={[s.muted, { marginTop: 10, fontSize: 13 }]}>Tap your answer again to clear it.</Text>
        )}
        {submitError && <Notice text={submitError} />}
      </ScrollView>

      <View style={{ backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.line, padding: 10, paddingBottom: insets.bottom + 10, gap: 8 }}>
        <View style={[s.row, { gap: 8 }]}>
          <Button title="Back" kind="outline" icon="chevron-back" disabled={index === 0} style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => setIndex((i) => Math.max(0, i - 1))} />
          <Pressable onPress={() => setPaletteOpen(true)} style={{ width: 52, height: 48, borderRadius: 999, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="All questions">
            <Icon name="grid" size={22} color={C.brand} />
          </Pressable>
          {mode === 'exam' && (
            <Pressable onPress={() => setMarked((m) => ({ ...m, [q.id]: !m[q.id] }))} style={{ width: 52, height: 48, borderRadius: 999, backgroundColor: marked[q.id] ? C.review : C.reviewSoft, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Mark for review">
              <Icon name={marked[q.id] ? 'flag' : 'flag-outline'} size={22} color={marked[q.id] ? '#fff' : C.review} />
            </Pressable>
          )}
          {index < questions.length - 1 ? (
            <Button title="Next" style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => setIndex((i) => Math.min(questions.length - 1, i + 1))} />
          ) : (
            <Button title="Submit" kind="primary" busy={submitting} style={{ flex: 1, paddingHorizontal: 8, backgroundColor: C.ok }} onPress={confirmSubmit} />
          )}
        </View>
      </View>
      </>)}

      <Modal visible={paletteOpen} transparent animationType="slide" onRequestClose={() => setPaletteOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,27,45,0.45)' }} onPress={() => setPaletteOpen(false)} />
        <View style={{ backgroundColor: C.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, paddingBottom: insets.bottom + 16, maxHeight: '75%' }}>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <Text style={s.h2}>All questions</Text>
            <Pressable onPress={() => setPaletteOpen(false)} hitSlop={12}><Icon name="close" size={24} /></Pressable>
          </View>
          <View style={[s.row, { flexWrap: 'wrap', gap: 12, marginTop: 8 }]}>
            {[[C.brand, 'Answered'], [C.review, 'Marked'], [C.badSoft, 'Seen, not answered'], [C.mutedSoft, 'Not seen']].map(([col, label]) => (
              <View key={label} style={[s.row, { gap: 4 }]}><View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: col }} /><Text style={[s.muted, { fontSize: 12 }]}>{label}</Text></View>
            ))}
          </View>
          <ScrollView style={{ marginTop: 12 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {questions.map((qq, i) => {
              const a = Boolean(answers[qq.id]);
              const m = Boolean(marked[qq.id]);
              const bg = m ? C.review : a ? C.brand : visited[qq.id] ? C.badSoft : C.mutedSoft;
              const fg = m || a ? '#fff' : visited[qq.id] ? C.bad : C.ink2;
              return (
                <Pressable key={qq.id} onPress={() => { setIndex(i); setPaletteOpen(false); }}
                  style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderWidth: i === index ? 2 : 0, borderColor: C.ink }}>
                  <Text style={{ color: fg, fontWeight: '700' }}>{i + 1}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Button title={`Submit the test (${answeredCount}/${questions.length})`} busy={submitting} style={{ marginTop: 14, backgroundColor: C.ok }} onPress={() => { setPaletteOpen(false); confirmSubmit(); }} />
        </View>
      </Modal>
    </View>
  );
}
