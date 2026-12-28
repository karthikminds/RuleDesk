import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Pressable, RefreshControl, ScrollView, StyleSheet, Text, View,
  type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { DailyQuizRow } from '../../components/DailyQuizRow';
import { DailyQuestion } from '../../components/DailyQuestion';
import { MistakeRow } from '../../components/MistakeRow';
import { Go, Group, PausedRow, SeeAll, Short, StudyRow, TestRow, Under, openTest, r } from '../../components/StudyRows';
import { GoalSheet, StudyTop, type Dash } from '../../components/StudyTop';
import { Button, Chip, Empty, Loading, Notice, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { MISTAKE_TABS, loadMistakeFilters, loadMistakes, papersOf, type MistakeItem, type MistakeTab } from '../../lib/mistakes';
import { loadMyTests, loadPaused, pct, scoreColor, shortDate, type MyTest, type PausedRowT } from '../../lib/myTests';
import type { PaperItem } from '../../lib/paperList';
import { useSaved } from '../../lib/saved';
import { SECTIONS, type SectionId } from '../../lib/studySections';
import { rpcFlag, supabase } from '../../lib/supabase';
import { C, F, fmt } from '../../lib/theme';

/** Rows of Mistakes, topics and My tests before "See all". */
const FIRST = 5;

// ---------- what each section needs ----------
type Top = { dash: Dash; name: string | null };
async function getTop(uid: string): Promise<Top | null> {
  const [{ data, error }, { data: prof }] = await Promise.all([
    supabase.rpc('my_dashboard'),
    supabase.from('profiles').select('full_name').eq('id', uid).maybeSingle(),
  ]);
  return error || !data ? null : { dash: data as Dash, name: prof?.full_name?.trim().split(/\s+/)[0] || null };
}

type Lists = { counts: Record<MistakeTab, number>; rows: Record<MistakeTab, MistakeItem[]>; papers: PaperItem[] };
async function getLists(): Promise<Lists | null> {
  const [f, ...lists] = await Promise.all([loadMistakeFilters('wrong'), ...MISTAKE_TABS.map((t) => loadMistakes(t.key, { limit: FIRST }))]);
  if (!f || lists.some((l) => !l)) return null;
  const all = lists.flatMap((l) => l ?? []);
  const used = new Set(all.map((x) => x.paper_slug));
  return {
    counts: f.counts,
    rows: Object.fromEntries(MISTAKE_TABS.map((t, i) => [t.key, lists[i] ?? []])) as Lists['rows'],
    papers: all.length ? (await papersOf(all)).filter((p) => used.has(p.slug)) : [],
  };
}

type Revision = {
  open_wrong: number; open_skipped: number; saved: number;
  weak_topics: { code: string; name: string; answered: number; correct: number }[];
};
async function getRevision(): Promise<Revision | null> {
  const { data, error } = await supabase.rpc('revision_options');
  return error ? null : (data ?? { open_wrong: 0, open_skipped: 0, saved: 0, weak_topics: [] }) as Revision;
}

type Topic = {
  code: string; name: string; answered: number; correct: number; skipped: number;
  recent_answered: number; recent_correct: number; earlier_answered: number; earlier_correct: number;
  last_at: string; set_slug: string | null;
};
type Progress = {
  topics: Topic[]; weeks: { week: string; answered: number; correct: number }[]; days: { day: string; answered: number }[];
  totals: { answered: number; correct: number; skipped: number };
};
type TopicSet = { code: string; slug: string; title: string };
type ProgressData = { p: Progress; sets: TopicSet[] };
async function getProgress(): Promise<ProgressData | null> {
  const [{ data, error }, on, { data: sets }] = await Promise.all([
    supabase.rpc('my_progress'), rpcFlag('topic_tests_visible'), supabase.from('topic_sets').select('code,slug,title'),
  ]);
  return error || !data ? null : { p: data as Progress, sets: on ? (sets ?? []) as TopicSet[] : [] };
}

const getTests = (uid: string): Promise<MyTest[] | null> => loadMyTests(uid, 10);
const getPaused = (): Promise<PausedRowT[] | null> => loadPaused();

const revise = (mode: string, count: number, title: string, topic?: string) =>
  router.push({ pathname: '/test', params: { kind: 'revision', mode, count: String(count), title, ...(topic ? { topic } : {}) } });

// ---------- the screen ----------
/** Everything about the student on one screen. The tabs on top follow the scrolling and go to a section. */
export default function Study() {
  const { session, ready } = useAuth();
  const uid = session?.user.id ?? null;
  const params = useLocalSearchParams<{ s?: string; at?: string }>();
  const top = useSaved(uid, 'study:top', getTop);
  const lists = useSaved(uid, 'study:lists', getLists);
  const revision = useSaved(uid, 'study:revision', getRevision);
  const progress = useSaved(uid, 'study:progress', getProgress);
  const tests = useSaved(uid, 'study:tests', getTests);
  const paused = useSaved(uid, 'study:paused', getPaused);
  const [refreshing, setRefreshing] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);

  // ---- tabs and scrolling ----
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const heights = useRef<Partial<Record<SectionId, number>>>({});
  const view = useRef({ y: 0, height: 0, content: 0 });
  /** The section being gone to: its tab stays marked, and it is kept on top while the sections above it load. */
  const target = useRef<{ id: SectionId; keep: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [current, setCurrent] = useState<SectionId>('dashboard');

  /** Where a section starts: the sections above it, one after another. Unknown until they are all drawn. */
  const topOf = (id: SectionId) => {
    let y = 0;
    for (const [x] of SECTIONS) {
      if (x === id) return y;
      const h = heights.current[x];
      if (h === undefined) return undefined;
      y += h;
    }
    return undefined;
  };
  const place = useCallback((id: SectionId, animated: boolean) => {
    const y = topOf(id);
    if (y !== undefined) scroll.current?.scrollTo({ y, animated });
  }, []);
  const go = useCallback((id: SectionId, keep = false) => {
    target.current = { id, keep };
    setCurrent(id);
    place(id, !keep);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { target.current = null; }, keep ? 10000 : 1200);
  }, [place]);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Another screen asked for a section: "24 mistakes" on Home, My progress on Me.
  useEffect(() => {
    if (params.at && SECTIONS.some(([id]) => id === params.s)) go(params.s as SectionId, true);
  }, [params.at, params.s, go]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    view.current = { y: contentOffset.y, height: layoutMeasurement.height, content: contentSize.height };
    if (target.current) return;
    const line = contentOffset.y + layoutMeasurement.height * 0.3;
    let id: SectionId = 'dashboard';
    for (const [x] of SECTIONS) if ((topOf(x) ?? Infinity) <= line) id = x;
    if (contentOffset.y > 0 && contentOffset.y + layoutMeasurement.height >= contentSize.height - 2) id = 'tests';
    setCurrent(id);
  };
  const free = () => { clearTimeout(timer.current); target.current = null; };
  /** An answer that closed above would move the pressed row away from under the finger. */
  const nudge = useCallback((by: number) => scroll.current?.scrollTo({ y: view.current.y + by, animated: false }), []);

  const loaders = [top.load, lists.load, revision.load, progress.load, tests.load, paused.load];
  const loadAll = useCallback(() => Promise.all(loaders.map((f) => f())), loaders); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => { void loadAll(); }, [loadAll]));
  /** After a change in the lists: the numbers on top and the revision sizes follow. */
  const relist = () => { void lists.load(); void top.load(); void revision.load(); };

  if (!ready) return <Loading />;
  if (!session) {
    return <Empty icon="stats-chart-outline" title="Your study, in one place" body="Log in to see your mistakes, revision, progress and tests here." action={<Button title="Log in" onPress={() => router.push('/login')} />} />;
  }
  if (!top.data) {
    return top.failed
      ? <Empty icon="cloud-offline-outline" title="Could not load your study" body="Check your internet and try again." action={<Button title="Try again" onPress={() => void loadAll()} />} />
      : <Loading />;
  }

  const { dash, name } = top.data;
  const isNew = dash.tests_done === 0;
  const section = (id: SectionId, children: ReactNode) => (
    <View key={id} style={id === 'dashboard' ? undefined : q.section}
      onLayout={(e) => {
        heights.current[id] = e.nativeEvent.layout.height;
        if (target.current?.keep) place(target.current.id, false);
      }}>
      {children}
    </View>
  );

  return (
    <View style={s.screen}>
      <View style={q.bar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 6 }}>
          {SECTIONS.map(([id, label]) => {
            const on = id === current;
            return (
              <Pressable key={id} onPress={() => go(id)} accessibilityRole="tab" aria-selected={on}
                style={[q.tab, on && { borderBottomColor: C.brand }]}>
                <Text maxFontSizeMultiplier={1.1} style={{ fontSize: 13, color: on ? C.brand : C.ink2, fontWeight: on ? '600' : '400' }}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 28 }}
        onScroll={onScroll} scrollEventThrottle={32} onScrollBeginDrag={free} keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => { if (target.current?.keep) place(target.current.id, false); }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await loadAll(); setRefreshing(false); }} colors={[C.brand]} />}>
        {section('dashboard', (
          <>
            {top.failed ? <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}><Notice text="Could not refresh. Showing the last copy." tone="warn" /></View> : null}
            <StudyTop dash={dash} name={name} go={go} onGoal={() => setGoalOpen(true)} />
            <View style={{ padding: 16, paddingTop: 14, gap: 12 }}>
              <Group title="What to do now">
                {(paused.data ?? []).map((t) => <PausedRow key={t.id} t={t} onGone={() => paused.change((x) => x.filter((y) => y.id !== t.id))} />)}
                {isNew && <StudyRow box="Paper" title="Take your first test" sub="Pick any paper" end={<Go text="Papers" />} onPress={() => router.navigate('/papers')} />}
                {dash.open_wrong > 0 && (
                  <StudyRow box="Revise" title={`Your ${fmt(dash.open_wrong)} ${dash.open_wrong === 1 ? 'mistake' : 'mistakes'}`} sub="A short test from them" end={<Go text="Start" />}
                    onPress={() => revise('mistakes', Math.min(20, Math.max(5, dash.open_wrong)), 'Revision: my mistakes')} />
                )}
                <DailyQuizRow />
                <DailyQuestion hint={dash.streak > 0 ? 'Keeps your streak going' : 'Starts your streak'} onAnswered={() => void top.load()} />
                {!dash.goal && <StudyRow box="Goal" title="Set your exam and daily target" sub="Counts the days left" end={<Go text="Set" />} onPress={() => setGoalOpen(true)} />}
                {!isNew && <StudyRow box="Paper" title="Take a full paper" sub="Under exam time" end={<Go text="Papers" />} onPress={() => router.navigate('/papers')} />}
              </Group>
              <LastScores tests={tests.data ?? []} />
            </View>
            <GoalSheet goal={dash.goal} open={goalOpen} onClose={() => setGoalOpen(false)} onSaved={() => void top.load()} />
          </>
        ))}
        {section('mistakes', <Mistakes data={lists.data} failed={lists.failed} nudge={nudge} relist={relist} change={lists.change} />)}
        {section('revision', <RevisionTests data={revision.data} failed={revision.failed} />)}
        {section('progress', <ProgressPart data={progress.data} failed={progress.failed} />)}
        {section('tests', (
          <>
            <Head title="My tests">
              {isNew ? 'Every test you finish is kept here with your answers.'
                : <><B>{fmt(dash.tests_done)}</B> {dash.tests_done === 1 ? 'test' : 'tests'}, <B>{pct(dash.correct, dash.answered)}%</B> right. Tap a test to see your answers.</>}
            </Head>
            {!tests.data ? <None text={tests.failed ? FAILED : 'Loading your tests.'} />
              : tests.data.length === 0 ? <None text="No finished tests yet. Take any paper and your score shows here." />
                : (
                  <View style={r.group}>
                    {tests.data.slice(0, FIRST).map((t, i) => <TestRow key={t.id} t={t} first={i === 0} />)}
                    {tests.data.length > FIRST && <SeeAll text={`See all ${fmt(dash.tests_done)} tests`} onPress={() => router.push('/history')} />}
                  </View>
                )}
          </>
        ))}
      </ScrollView>
    </View>
  );
}

// ---------- small parts ----------
const FAILED = 'This part could not load just now. Pull down to try again.';
const B = ({ children }: { children: ReactNode }) => <Text style={{ fontWeight: '600', color: C.ink2 }}>{children}</Text>;
const None = ({ text }: { text: string }) => <View style={r.group}><Text style={[r.none, { borderTopWidth: 0 }]}>{text}</Text></View>;
function Head({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Text accessibilityRole="header" style={{ fontFamily: F.semi, fontSize: 19, lineHeight: 25, color: C.ink }}>{title}</Text>
      <Text style={[s.muted, { fontSize: 13.5 }]}>{children}</Text>
    </View>
  );
}

/** The newest scores as small bars, oldest first. A bar opens that test. */
function LastScores({ tests }: { tests: MyTest[] }) {
  const list = tests.filter((t) => t.total > 0).slice(0, 10).reverse();
  if (!list.length) return null;
  return (
    <View style={r.group}>
      <View style={r.head}>
        <Text style={r.headText} accessibilityRole="header">{list.length === 1 ? 'Last score' : `Last ${list.length} scores`}</Text>
        <Text style={q.side}>{list.length === 1 ? shortDate(list[0].at) : `${shortDate(list[0].at)} to ${shortDate(list[list.length - 1].at)}`}</Text>
      </View>
      <View style={[q.bars, { height: 110 }]}>
        {list.map((t, i) => {
          const p = pct(t.score, t.total);
          return (
            <Pressable key={t.id} onPress={() => openTest(t)} accessibilityRole="button" accessibilityLabel={`${t.title}, ${shortDate(t.at)}, ${p}%`} style={q.bar1}>
              <Text style={q.barText} maxFontSizeMultiplier={1.1}>{p}</Text>
              <View style={{ width: '100%', maxWidth: 34, height: Math.max(2, Math.round(p * 0.7)), borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: i === list.length - 1 ? C.brand : C.brandLine }} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const WHAT: Record<MistakeTab, string> = { wrong: 'to revise', skipped: 'skipped', learned: 'learned', saved: 'saved' };
const NOTHING: Record<MistakeTab, string> = {
  wrong: 'No mistakes yet. Questions you get wrong in any test come here.',
  skipped: 'No skipped questions. The ones you leave out in a test come here.',
  learned: 'Nothing learned yet. Questions you clear or mark as learned come here.',
  saved: 'No saved questions. Tap Save on any question to keep it here.',
};

function Mistakes({ data, failed, nudge, relist, change }: {
  data: Lists | null; failed: boolean; nudge: (by: number) => void; relist: () => void; change: (f: (old: Lists) => Lists) => void;
}) {
  const [tab, setTab] = useState<MistakeTab>('wrong');
  const [open, setOpen] = useState<string | null>(null);
  const rowsAt = useRef(new Map<string, ComponentRef<typeof View>>());
  const pressed = useRef<{ id: string; y: number } | null>(null);
  const where = (id: string) => rowsAt.current.get(id)?.getBoundingClientRect?.().top;
  useLayoutEffect(() => {
    const was = pressed.current;
    pressed.current = null;
    const now = was ? where(was.id) : undefined;
    if (was && now !== undefined && Math.abs(now - was.y) > 1) nudge(now - was.y);
  }, [open, nudge]);

  if (!data) return <><Head title="Mistakes">Tap a question to see the answer and the rule.</Head><None text={failed ? FAILED : 'Loading your mistakes.'} /></>;
  const { counts } = data;
  if (counts.wrong + counts.skipped + counts.learned + counts.saved === 0) {
    return <><Head title="Mistakes">Questions you get wrong come here with the rule.</Head><None text={NOTHING.wrong} /></>;
  }
  const rows = data.rows[tab];
  const bySlug = new Map(data.papers.map((p) => [p.slug, p]));
  // The same question can stand in two lists (a saved mistake): change it in both.
  const edit = (id: string, c: Partial<MistakeItem>) => change((x) => ({
    ...x, rows: Object.fromEntries(Object.entries(x.rows).map(([k, l]) => [k, l.map((y) => (y.question_id === id ? { ...y, ...c } : y))])) as Lists['rows'],
  }));
  const drop = (id: string) => {
    setOpen(null);
    change((x) => ({ ...x, counts: { ...x.counts, [tab]: Math.max(0, x.counts[tab] - 1) }, rows: { ...x.rows, [tab]: x.rows[tab].filter((y) => y.question_id !== id) } }));
  };
  return (
    <>
      <Head title="Mistakes">Tap a question to see the answer and the rule.</Head>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 10 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 16 }}>
        {MISTAKE_TABS.map((t) => <Chip key={t.key} label={`${t.label} ${counts[t.key]}`} on={tab === t.key} onPress={() => { setTab(t.key); setOpen(null); }} />)}
      </ScrollView>
      {rows.length === 0 ? <None text={tab === 'wrong' && counts.learned > 0 ? 'Nothing left to revise. Every mistake is cleared.' : NOTHING[tab]} /> : (
        <View style={r.group}>
          {rows.map((i, n) => (
            <View key={`${tab}${i.question_id}`} collapsable={false} ref={(v) => { if (v) rowsAt.current.set(i.question_id, v); else rowsAt.current.delete(i.question_id); }}>
              <MistakeRow i={i} tab={tab} paper={bySlug.get(i.paper_slug)} open={open === i.question_id} first={n === 0}
                onPress={() => {
                  const y = where(i.question_id);
                  pressed.current = y === undefined ? null : { id: i.question_id, y };
                  setOpen(open === i.question_id ? null : i.question_id);
                }}
                onMoved={() => { drop(i.question_id); relist(); }}
                onSaved={(_, saved) => { if (!saved && tab === 'saved') drop(i.question_id); else edit(i.question_id, { saved }); relist(); }}
                onNote={(_, note) => edit(i.question_id, { note })} />
            </View>
          ))}
          {counts[tab] > rows.length && <SeeAll text={`See all ${fmt(counts[tab])} ${WHAT[tab]}`} onPress={() => router.push({ pathname: '/mistakes', params: { tab } })} />}
        </View>
      )}
    </>
  );
}

const SIZES = [10, 20, 30];

function RevisionTests({ data, failed }: { data: Revision | null; failed: boolean }) {
  const head = <Head title="Revision">Pick how many questions. No negative marks.</Head>;
  if (!data) return <>{head}<None text={failed ? FAILED : 'Loading your revision tests.'} /></>;
  const mistakes = data.open_wrong + data.open_skipped;
  const weak = data.weak_topics.length;
  const modes = [
    { mode: 'mistakes', box: 'Wrong', title: 'My mistakes', test: 'Revision: my mistakes', size: mistakes, sub: `${fmt(data.open_wrong)} wrong, ${fmt(data.open_skipped)} skipped`, none: 'No mistakes to revise yet.' },
    { mode: 'weak', box: 'Weak', title: 'Weak topics', test: 'Revision: weak topics', size: weak ? 50 : 0, sub: `${weak} ${weak === 1 ? 'topic' : 'topics'}`, none: 'Answer a few more questions first.' },
    { mode: 'mixed', box: 'Mixed', title: 'Mixed revision', test: 'Revision: mixed', size: mistakes || weak ? 50 : 0, sub: 'Both together', none: 'Take a practice test first.' },
    { mode: 'saved', box: 'Saved', title: 'Saved questions', test: 'Revision: saved questions', size: data.saved, sub: `${fmt(data.saved)} saved`, none: 'Save questions to revise them here.' },
  ];
  return (
    <View style={{ gap: 12 }}>
      <View style={{ marginBottom: -12 }}>{head}</View>
      <View style={r.group}>
        <View style={r.head}><Text style={r.headText} accessibilityRole="header">Start a revision test</Text><Text style={q.side}>Questions</Text></View>
        {modes.map((m) => (
          <View key={m.mode} style={[r.row, r.line, { minHeight: 54, gap: 8 }]}>
            <Short text={m.box} narrow />
            <View style={r.mid}>
              <Text style={r.title} numberOfLines={1}>{m.title}</Text>
              <Text style={r.sub} numberOfLines={2}>{m.size > 0 ? m.sub : m.none}</Text>
            </View>
            {m.size > 0 && (
              <View style={{ flexDirection: 'row', gap: 5 }}>
                {[...new Set(SIZES.map((n) => Math.max(5, Math.min(n, m.size))))].map((n) => (
                  <Pressable key={n} onPress={() => revise(m.mode, n, m.test)} accessibilityRole="button" accessibilityLabel={`${m.title}, ${n} questions`}
                    android_ripple={{ color: C.brandLine }} style={q.size}>
                    <Text style={{ fontSize: 13.5, fontWeight: '600', color: C.brand }} maxFontSizeMultiplier={1.2}>{n}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ))}
      </View>
      {weak > 0 && (
        <View style={r.group}>
          <View style={r.head}><Text style={r.headText} accessibilityRole="header">One weak topic</Text></View>
          {data.weak_topics.map((w) => {
            const p = pct(w.correct, w.answered);
            return (
              <View key={w.code} style={[r.row, r.line, { minHeight: 54, paddingRight: 6 }]}>
                <View style={r.mid}>
                  <Text style={r.title} numberOfLines={1}>{w.name}</Text>
                  <Text style={r.sub} numberOfLines={1}>{w.correct} of {w.answered} right, <Text style={{ fontWeight: '600', color: scoreColor(p) }}>{p}%</Text></Text>
                </View>
                <Pressable onPress={() => revise('mistakes', 10, `Revision: ${w.name}`, w.code)} accessibilityRole="button" accessibilityLabel={`Revise my mistakes in ${w.name}`} style={q.word}><Text style={r.goText}>Revise</Text></Pressable>
                <Pressable onPress={() => revise('weak', 20, `Practise: ${w.name}`, w.code)} accessibilityRole="button" accessibilityLabel={`Practise ${w.name}, 20 questions`} style={q.word}><Text style={r.goText}>Practise</Text></Pressable>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const SORTS = [['most', 'Most practised'], ['weak', 'Weakest first'], ['recent', 'Recent']] as const;
const level = (p: number, n: number): [string, string] =>
  n < 3 ? ['Too few to judge', C.muted] : p >= 75 ? ['Strong', C.ok] : p >= 50 ? ['Getting there', C.brand] : ['Needs work', C.bad];
/** Points gained or lost in the last two weeks, when there are enough answers to say. */
const changeOf = (t: Topic) => (t.recent_answered < 3 || t.earlier_answered < 3 ? 0 : pct(t.recent_correct, t.recent_answered) - pct(t.earlier_correct, t.earlier_answered));
const LIGHT = '#bccbf3', MIDDLE = '#7393e5';

function ProgressPart({ data, failed }: { data: ProgressData | null; failed: boolean }) {
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>('most');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  if (!data) return <><Head title="Progress">Your scores topic by topic.</Head><None text={failed ? FAILED : 'Loading your progress.'} /></>;
  const { p, sets } = data;
  const t = p.totals;
  if (t.answered + t.skipped === 0) {
    return <><Head title="Progress">Your scores topic by topic.</Head><None text="Nothing to show yet. Finish a practice test and your progress shows here." /></>;
  }
  const maxWeek = Math.max(1, ...p.weeks.map((w) => w.answered));
  const maxDay = Math.max(1, ...p.days.map((d) => d.answered));
  const active = p.days.filter((d) => d.answered > 0).length;
  const shade = (n: number) => (n === 0 ? C.line : n / maxDay < 0.34 ? LIGHT : n / maxDay < 0.67 ? MIDDLE : C.brand);
  const topics = p.topics.filter((x) => x.answered > 0 || x.skipped > 0);
  if (sort === 'weak') topics.sort((a, b) => pct(a.correct, a.answered) - pct(b.correct, b.answered) || b.answered - a.answered);
  if (sort === 'recent') topics.sort((a, b) => Date.parse(b.last_at) - Date.parse(a.last_at));
  const columns = Array.from({ length: Math.ceil(p.days.length / 7) }, (_, i) => p.days.slice(i * 7, i * 7 + 7));
  return (
    <View style={{ gap: 12 }}>
      <View style={{ marginBottom: -12 }}>
        <Head title="Progress"><B>{fmt(t.answered)}</B> answered, <B>{pct(t.correct, t.answered)}%</B> right. Practised <B>{active}</B> of {p.days.length} days.</Head>
      </View>
      <View style={r.group}>
        <View style={r.head}>
          <Text style={r.headText} accessibilityRole="header">Questions per week</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={[q.dot, { backgroundColor: C.brand }]} /><Text style={q.side}>Right</Text>
            <View style={[q.dot, { backgroundColor: LIGHT, marginLeft: 5 }]} /><Text style={q.side}>Wrong</Text>
          </View>
        </View>
        <View style={[q.bars, { height: 112 }]}>
          {p.weeks.map((w) => {
            const h = w.answered ? Math.max(4, Math.round((w.answered / maxWeek) * 74)) : 2;
            return (
              <View key={w.week} style={q.bar1} accessible accessibilityLabel={`Week of ${shortDate(w.week)}: ${w.answered} answered, ${pct(w.correct, w.answered)}% right`}>
                <Text style={q.barText} numberOfLines={1} maxFontSizeMultiplier={1}>{w.answered || ''}</Text>
                <View style={{ width: '100%', maxWidth: 34, height: h, justifyContent: 'flex-end', overflow: 'hidden', borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: LIGHT }}>
                  <View style={{ height: Math.round((h * pct(w.correct, w.answered)) / 100), backgroundColor: C.brand }} />
                </View>
              </View>
            );
          })}
        </View>
        <View style={q.axis}><Text style={q.axisText}>{p.weeks[0] ? shortDate(p.weeks[0].week) : ''}</Text><Text style={q.axisText}>This week</Text></View>
      </View>
      <View style={r.group}>
        <View style={r.head}><Text style={r.headText} accessibilityRole="header">Practice calendar</Text><Text style={q.side}>Last 12 weeks</Text></View>
        <View style={{ flexDirection: 'row', gap: 3, paddingHorizontal: 14, paddingTop: 8 }} accessible accessibilityLabel={`You practised on ${active} of the last ${p.days.length} days`}>
          {columns.map((c) => (
            <View key={c[0].day} style={{ flex: 1, gap: 3 }}>
              {c.map((d) => <View key={d.day} style={{ height: 11, borderRadius: 2, backgroundColor: shade(d.answered) }} />)}
            </View>
          ))}
        </View>
        <View style={q.axis}><Text style={q.axisText}>Darker means more questions that day</Text></View>
      </View>
      {topics.length > 0 && (
        <View style={r.group}>
          <View style={{ backgroundColor: C.mutedSoft, paddingTop: 9, paddingBottom: 10, gap: 7 }}>
            <Text style={[r.headText, { paddingHorizontal: 14 }]} accessibilityRole="header">By topic</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }}>
              {SORTS.map(([k, label]) => <Chip key={k} label={label} on={sort === k} onPress={() => { setSort(k); setOpen(null); }} />)}
            </ScrollView>
          </View>
          {(all ? topics : topics.slice(0, FIRST)).map((x) => {
            const score = pct(x.correct, x.answered);
            const [word, color] = level(score, x.answered);
            const on = open === x.code;
            const by = changeOf(x);
            const set = sets.find((y) => y.slug === x.set_slug);
            return (
              <View key={x.code}>
                <StudyRow title={x.name} open={on} onPress={() => setOpen(on ? null : x.code)}
                  label={`${x.name}, ${word}, ${x.correct} of ${x.answered} right, ${score}%`}
                  sub={<><Text style={{ fontWeight: '600', color }}>{word}</Text>, {x.correct} of {x.answered}</>}
                  end={(
                    <>
                      <View style={{ width: 64, height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' }}>
                        <View style={{ height: 6, borderRadius: 3, width: `${x.answered ? Math.max(2, score) : 0}%`, backgroundColor: color }} />
                      </View>
                      <Text style={[r.pct, { width: 38, color: C.ink }]}>{score}%</Text>
                      <Go text="" down={on} />
                    </>
                  )} />
                {on && (
                  <Under>
                    <Text style={{ fontSize: 13.5, lineHeight: 20, color: C.ink2 }}>
                      {by ? <Text style={{ fontWeight: '600', color: by > 0 ? C.ok : C.bad }}>{Math.abs(by)} points {by > 0 ? 'up' : 'down'} in the last 2 weeks. </Text> : null}
                      {x.skipped} skipped, last practised {shortDate(x.last_at)}.
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                      <Button title="Practise" style={q.btn} onPress={() => revise('weak', 20, `Practise: ${x.name}`, x.code)} />
                      <Button title="Mistakes" kind="ghost" style={q.btn} onPress={() => router.push({ pathname: '/mistakes', params: { topic: x.code } })} />
                      {set && <Button title="Topic test" kind="ghost" style={q.btn} onPress={() => router.push({ pathname: '/test', params: { kind: 'topic', set: set.code, title: set.title } })} />}
                    </View>
                  </Under>
                )}
              </View>
            );
          })}
          {!all && topics.length > FIRST && <SeeAll text={`See all ${topics.length} topics`} down onPress={() => setAll(true)} />}
        </View>
      )}
    </View>
  );
}

const q = StyleSheet.create({
  bar: { backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line },
  tab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 7, borderBottomWidth: 2, borderBottomColor: 'transparent', paddingTop: 2 },
  section: { borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 20 },
  side: { fontSize: 12.5, color: C.muted },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingHorizontal: 14, paddingTop: 10 },
  bar1: { flex: 1, minWidth: 0, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end', gap: 2 },
  barText: { fontSize: 11, lineHeight: 14, color: C.ink2, fontVariant: ['tabular-nums'] },
  axis: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 5, paddingBottom: 10 },
  axisText: { fontSize: 11.5, color: C.muted },
  dot: { width: 9, height: 9, borderRadius: 2 },
  size: { width: 38, height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.lineStrong, borderRadius: 999, backgroundColor: C.surface },
  word: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 7 },
  btn: { minHeight: 42, paddingHorizontal: 14 },
});
