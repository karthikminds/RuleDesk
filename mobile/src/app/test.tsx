import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Empty, Icon, Loading, Notice, Tag, s, type IconName } from '../components/ui';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { C } from '../lib/theme';
import { EXAM_MODELS, modelCounts, modelTotal } from '../lib/mockTests';
import type { Graded, TestQuestion } from '../lib/types';

type Kind = 'paper' | 'topic' | 'revision' | 'mock';
type Mode = 'exam' | 'practice';
type Params = { kind?: Kind; slug?: string; set?: string; title?: string; mode?: string; count?: string; topic?: string; model?: string };

const LETTERS = ['A', 'B', 'C', 'D'] as const;
const START_ERRORS: Record<string, string> = {
  PASS_REQUIRED: 'This test is part of RuleDesk Pass.',
  TOPIC_TESTS_OFF: 'Topic tests are not open yet.',
  CUSTOM_TESTS_OFF: 'Mock tests are not open yet.',
  NO_QUESTIONS: 'There are no questions on these topics yet.',
  NOT_SIGNED_IN: 'Your session ended. Please log in again.',
  NOTHING_TO_REVISE: 'There is nothing to revise yet. Take a test first.',
};

const mmss = (sec: number) => {
  const v = Math.max(0, sec);
  const h = Math.floor(v / 3600);
  const m = Math.floor((v % 3600) / 60);
  const ss = String(v % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${String(m).padStart(2, '0')}:${ss}`;
};

function optionsOf(q: TestQuestion): [string, string][] {
  return LETTERS
    .map((l) => [l, q[`option_${l.toLowerCase()}` as 'option_a'] as string | null] as [string, string | null])
    .filter((x): x is [string, string] => Boolean(x[1] && x[1].trim()));
}

function RuleBox({ r }: { r: Graded }) {
  return (
    <View style={{ marginTop: 10 }}>
      {r.explanation?.trim()
        ? <Text style={[s.body, { fontSize: 14 }]}><Text style={{ fontWeight: '700' }}>Explanation: </Text>{r.explanation}</Text>
        : <Text style={s.muted}>No explanation is available for this question yet.</Text>}
      {r.locked ? (
        <Text style={[s.muted, { marginTop: 8 }]}>The rule position is part of RuleDesk Pass.</Text>
      ) : (r.rule_citation || r.rule_notes || r.similar_example) ? (
        <View style={{ marginTop: 10, backgroundColor: C.ruleBg, borderLeftWidth: 3, borderLeftColor: C.brand, borderRadius: 8, padding: 10, gap: 4 }}>
          {r.rule_citation ? <Text style={[s.body, { fontSize: 14 }]}><Text style={{ fontWeight: '700' }}>Rule position: </Text>{r.rule_citation}</Text> : null}
          {r.rule_notes ? r.rule_notes.split('\n').map((n) => n.replace(/^[*•]\s*/, '').trim()).filter(Boolean).map((n, i) => (
            <Text key={i} style={[s.muted, { fontSize: 14 }]}>• {n}</Text>
          )) : null}
          {r.similar_example ? <Text style={[s.body, { fontSize: 14 }]}><Text style={{ fontWeight: '700' }}>Similar example: </Text>{r.similar_example}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

export default function TestScreen() {
  const p = useLocalSearchParams<Params>();
  const kind: Kind = p.kind === 'topic' || p.kind === 'revision' || p.kind === 'mock' ? p.kind : 'paper';
  const model = kind === 'mock' ? EXAM_MODELS.find((m) => m.code === p.model) : undefined;
  const insets = useSafeAreaInsets();
  const { session, ready } = useAuth();

  // ---- setup ----
  const [title, setTitle] = useState(p.title ?? '');
  const [paperId, setPaperId] = useState<string | null>(null);
  const [planned, setPlanned] = useState(0);
  const [minutes, setMinutes] = useState(0);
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
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [checked, setChecked] = useState<Record<string, Graded>>({});
  const [checking, setChecking] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // ---- results ----
  const [results, setResults] = useState<Graded[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [wrongOnly, setWrongOnly] = useState(false);
  const submitted = useRef(false);

  const canPractise = kind === 'topic' || kind === 'mock';

  // Load what the intro card needs.
  useEffect(() => {
    if (!ready) return;
    if (!session) { setLoaded(true); return; }
    (async () => {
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
  }, [ready, session, kind, p.slug, p.count, p.model]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- clock ----
  useEffect(() => {
    if (!attemptId || results || mode === 'practice' || !deadline) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [attemptId, results, mode, deadline]);
  const left = deadline ? Math.round((deadline - now) / 1000) : 0;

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
    if (attemptId && !results && mode === 'exam' && deadline && left <= 0 && (!submitError || (-left) % 10 === 0)) void submit();
  }, [left, attemptId, results, mode, deadline, submit, submitError]);

  // Leaving in the middle of a test asks first. "Leave" must switch the guard off and then
  // repeat the blocked step with `repeat()`; dispatching the action again while the guard is
  // still on only blocks it a second time, so the test screen stayed open.
  const inTest = Boolean(attemptId) && !results;
  const [leaving, setLeaving] = useState(false);
  usePreventRemove(inTest && !leaving, ({ repeat }) => {
    Alert.alert('Leave the test?', 'Your answers so far will not be saved.', [
      { text: 'Stay', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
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
      const { data, error } = await supabase.from('attempts').insert({ user_id: session.user.id, paper_id: paperId }).select('id').single();
      setStarting(false);
      if (error) { setStartError('Could not start the test. Please try again.'); return; }
      setAttemptId(data.id);
      setDeadline(Date.now() + minutes * 60_000);
      setNow(Date.now());
      return;
    }
    const { data: rows, error } = kind === 'revision'
      ? await supabase.rpc('start_revision_test', { p_mode: p.mode ?? 'mistakes', p_count: planned, p_topic: p.topic ?? null })
      : kind === 'mock' && model
        ? await supabase.rpc('start_custom_test', { p_title: model.title, p_counts: modelCounts(model), p_mode: chosen })
        : await supabase.rpc('start_topic_test', { p_set: p.set, p_mode: chosen });
    setStarting(false);
    if (error) {
      const code = Object.keys(START_ERRORS).find((k) => error.message.includes(k));
      setStartError(code ? START_ERRORS[code] : /network|fetch/i.test(error.message) ? 'No internet connection. Please try again.' : 'Could not start the test. Please try again.');
      return;
    }
    type Row = TestQuestion & { attempt_id?: string; session_id?: string; question_id: string; pos: number };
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
    const mins = kind === 'revision' ? picked.length : minutes;
    setMinutes(mins);
    setDeadline(Date.now() + mins * 60_000);
    setNow(Date.now());
    setAttemptId(picked[0].attempt_id ?? picked[0].session_id ?? null);
  }

  async function pick(qid: string, letter: string) {
    if (submitted.current) return;
    if (mode === 'exam') {
      if (deadline && Date.now() >= deadline) return; // time is up: answers are locked
      setAnswers((a) => (a[qid] === letter ? (({ [qid]: _, ...rest }) => rest)(a) : { ...a, [qid]: letter }));
      return;
    }
    // Practice mode: the first pick counts, then the answer shows.
    if (!attemptId || checked[qid] || checking) return;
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
    const label = kind === 'revision' ? 'Revision test' : kind === 'topic' ? 'Topic test' : kind === 'mock' ? 'Mock test' : 'Practice test';
    const facts: [string, string, IconName][] = [
      ['Questions', String(planned), 'list'],
      [canPractise ? 'Exam minutes' : 'Minutes', String(minutes), 'time'],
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
              <View key={k} style={{ flex: 1, backgroundColor: C.bg, borderRadius: 10, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: C.line }}>
                <Icon name={ic} size={18} color={C.brand} />
                <Text style={{ fontSize: 20, fontWeight: '800', color: C.ink, marginTop: 4 }}>{v}</Text>
                <Text style={{ fontSize: 12, color: C.muted }}>{k}</Text>
              </View>
            ))}
          </View>
          {canPractise ? (
            <View style={{ marginTop: 16, gap: 12 }}>
              <Card style={{ backgroundColor: C.bg }}>
                <Text style={s.h3}>Practice mode</Text>
                <Text style={[s.muted, { marginTop: 4 }]}>See the right answer and its explanation as soon as you pick. No clock.</Text>
                <Button title="Start practice" busy={starting && mode === 'practice'} disabled={starting} style={{ marginTop: 10 }} onPress={() => start('practice')} />
              </Card>
              <Card style={{ backgroundColor: C.bg }}>
                <Text style={s.h3}>Exam mode</Text>
                <Text style={[s.muted, { marginTop: 4 }]}>Timed like the real exam: {minutes} minutes. Answers come after you submit.</Text>
                <Button title="Start exam" kind="outline" busy={starting && mode === 'exam'} disabled={starting} style={{ marginTop: 10 }} onPress={() => start('exam')} />
              </Card>
            </View>
          ) : (
            <>
              <View style={{ marginTop: 16, gap: 8 }}>
                {[
                  'One mark a question. Move freely and mark any question for review.',
                  'The test submits itself when the clock runs out.',
                  'After you submit, you see every answer with its explanation and rule position.',
                ].map((t) => (
                  <View key={t} style={[s.row, { alignItems: 'flex-start' }]}>
                    <Icon name="checkmark-circle" size={18} color={C.ok} />
                    <Text style={[s.body, { flex: 1, fontSize: 14 }]}>{t}</Text>
                  </View>
                ))}
              </View>
              <Button title="Start the test" icon="play" busy={starting} style={{ marginTop: 16 }} onPress={() => start('exam')} />
            </>
          )}
          {startError && <Notice text={startError} />}
        </Card>
      </ScrollView>
    );
  }

  // ---------- results ----------
  if (results) {
    const score = results.filter((r) => r.is_correct).length;
    const attempted = results.filter((r) => r.chosen).length;
    const pct = results.length ? Math.round((100 * score) / results.length) : 0;
    const ordered = [...results].sort((a, b) => (posById.get(a.question_id) ?? a.q_no) - (posById.get(b.question_id) ?? b.q_no));
    const shown = wrongOnly ? ordered.filter((r) => !r.is_correct) : ordered;
    return (
      <View style={s.screen}>
        <Stack.Screen options={{ title: 'Your result', headerBackVisible: false, headerLeft: () => null }} />
        <FlatList
          data={shown}
          keyExtractor={(r) => r.question_id}
          contentContainerStyle={[s.pad, { paddingBottom: insets.bottom + 90 }]}
          ListHeaderComponent={
            <>
              <Card style={{ alignItems: 'center' }}>
                <Text style={s.muted}>{title}</Text>
                <Text style={{ fontSize: 44, fontWeight: '800', color: pct >= 60 ? C.ok : pct >= 40 ? C.warn : C.bad, marginTop: 6 }}>{score}<Text style={{ fontSize: 24, color: C.muted }}> / {results.length}</Text></Text>
                <Text style={[s.h3, { marginTop: 2 }]}>{pct}%</Text>
                <View style={[s.row, { marginTop: 14, gap: 8, alignSelf: 'stretch' }]}>
                  {[['Correct', score, C.ok], ['Wrong', attempted - score, C.bad], ['Skipped', results.length - attempted, C.muted]].map(([k, v, col]) => (
                    <View key={k as string} style={{ flex: 1, backgroundColor: C.bg, borderRadius: 10, paddingVertical: 10, alignItems: 'center' }}>
                      <Text style={{ fontSize: 20, fontWeight: '800', color: col as string }}>{v as number}</Text>
                      <Text style={{ fontSize: 12, color: C.muted }}>{k as string}</Text>
                    </View>
                  ))}
                </View>
                <Text style={[s.muted, { marginTop: 12, textAlign: 'center', fontSize: 13 }]}>Wrong and skipped questions are added to your Mistakes to revise.</Text>
              </Card>
              <View style={[s.row, { marginTop: 16, marginBottom: 10, gap: 8 }]}>
                {[[false, `All (${results.length})`], [true, `Wrong and skipped (${results.length - score})`]].map(([v, label]) => (
                  <Pressable key={label as string} onPress={() => setWrongOnly(v as boolean)}
                    style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: wrongOnly === v ? C.brand : C.line, backgroundColor: wrongOnly === v ? C.brand : C.surface }}>
                    <Text style={{ color: wrongOnly === v ? '#fff' : C.ink2, fontWeight: '600', fontSize: 13 }}>{label as string}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          }
          renderItem={({ item: r }) => {
            const q = qById.get(r.question_id);
            return (
              <Card style={{ marginBottom: 10 }}>
                <View style={[s.row, { justifyContent: 'space-between' }]}>
                  <Text style={[s.h3, { color: C.brand }]}>Q{posById.get(r.question_id) ?? r.q_no}</Text>
                  <Tag text={r.is_correct ? 'Correct' : r.chosen ? 'Wrong' : 'Skipped'} tone={r.is_correct ? 'ok' : r.chosen ? 'bad' : 'muted'} />
                </View>
                {q && <Text style={[s.body, { marginTop: 6 }]}>{q.question}</Text>}
                {q && optionsOf(q).map(([l, text]) => {
                  const isRight = l === r.correct;
                  const isMine = l === r.chosen;
                  return (
                    <View key={l} style={{ flexDirection: 'row', gap: 8, marginTop: 6, padding: 8, borderRadius: 8, backgroundColor: isRight ? C.okSoft : isMine ? C.badSoft : 'transparent' }}>
                      <Text style={{ fontWeight: '800', color: isRight ? C.ok : isMine ? C.bad : C.muted }}>{l}</Text>
                      <Text style={[s.body, { flex: 1, fontSize: 14 }]}>{text}</Text>
                      {isRight ? <Icon name="checkmark" size={18} color={C.ok} /> : isMine ? <Icon name="close" size={18} color={C.bad} /> : null}
                    </View>
                  );
                })}
                <RuleBox r={r} />
              </Card>
            );
          }}
        />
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
  const low = mode === 'exam' && left <= 60;

  return (
    <View style={s.screen}>
      <Stack.Screen
        options={{
          title: `Q ${index + 1} of ${questions.length}`,
          headerRight: () => (
            mode === 'exam' ? (
              <View style={[s.row, { gap: 4, backgroundColor: low ? C.bad : 'rgba(255,255,255,0.16)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }]}>
                <Icon name="time-outline" size={16} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '800', fontVariant: ['tabular-nums'] }}>{mmss(left)}</Text>
              </View>
            ) : (
              <Text style={{ color: '#fff', fontWeight: '700' }}>Practice</Text>
            )
          ),
        }}
      />
      <View style={{ height: 4, backgroundColor: C.line }}>
        <View style={{ height: 4, width: `${(100 * answeredCount) / questions.length}%`, backgroundColor: C.brand }} />
      </View>
      <ScrollView contentContainerStyle={[s.pad, { paddingBottom: 24 }]}>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Text style={s.muted}>{answeredCount} of {questions.length} answered</Text>
          {marked[q.id] && <Tag text="Marked for review" tone="review" />}
        </View>
        <Text style={[s.body, { fontSize: 17, lineHeight: 26, marginTop: 12 }]}>{q.question}</Text>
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
                style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, borderWidth: 1.5, borderColor: border, backgroundColor: bg }, pressed && { opacity: 0.8 }]}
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
          <Pressable onPress={() => setPaletteOpen(true)} style={{ width: 52, height: 48, borderRadius: 10, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="All questions">
            <Icon name="grid" size={22} color={C.brand} />
          </Pressable>
          {mode === 'exam' && (
            <Pressable onPress={() => setMarked((m) => ({ ...m, [q.id]: !m[q.id] }))} style={{ width: 52, height: 48, borderRadius: 10, backgroundColor: marked[q.id] ? C.review : C.reviewSoft, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Mark for review">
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

      <Modal visible={paletteOpen} transparent animationType="slide" onRequestClose={() => setPaletteOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,27,45,0.45)' }} onPress={() => setPaletteOpen(false)} />
        <View style={{ backgroundColor: C.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, paddingBottom: insets.bottom + 16, maxHeight: '75%' }}>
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
                  style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderWidth: i === index ? 2 : 0, borderColor: C.ink }}>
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
