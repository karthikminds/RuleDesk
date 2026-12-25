import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Go, Group, PausedRow, StudyRow, TestRow, r } from '../../components/StudyRows';
import { HomePaperRow, VacancyRow } from '../../components/NeatList';
import { Button, Card, Chip, Icon, Logo, Notice, s, type IconName } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { isFresh, readCache, writeCache } from '../../lib/cache';
import { CHAPTER_CODE_LIKE, supabase } from '../../lib/supabase';
import { C, F, fmt } from '../../lib/theme';
import { freshVacancies, savedVacancies, todayIST, vacancyItems, type VacancyData } from '../../lib/vacancies';
import { DailyQuestion } from '../../components/DailyQuestion';
import { daysUntil, loadMyTests, loadPaused, pct, type MyTest, type PausedRowT } from '../../lib/myTests';

type Dash = {
  tests_done: number; answered: number; correct: number; answered_today: number;
  streak: number; best_streak: number; open_wrong: number; saved: number;
  weak_topics?: { code: string; name: string; answered: number; correct: number }[];
  goal: { target_exam?: string | null; exam_date?: string | null; daily_goal: number | null } | null;
};

type Tile = { title: string; body: string; icon: IconName; tone: [string, string]; go: () => void };
const TILES: Tile[] = [
  { title: 'Question papers', body: 'Real exam papers', icon: 'document-text', tone: [C.brandSoft, C.brand], go: () => router.navigate('/papers') },
  { title: 'Topic & mock tests', body: 'Rules, by subject', icon: 'layers', tone: [C.reviewSoft, C.review], go: () => router.navigate('/topics') },
  { title: 'My mistakes', body: 'Revise what you missed', icon: 'book', tone: [C.badSoft, C.bad], go: () => router.navigate('/notebook') },
  { title: 'My tests', body: 'Scores and history', icon: 'stats-chart', tone: [C.okSoft, C.ok], go: () => router.push('/history') },
  { title: 'Vacancies', body: 'From Employment News', icon: 'briefcase', tone: [C.tealSoft, C.teal], go: () => router.push('/vacancies') },
  { title: 'Pay calculator', body: '8th CPC estimate', icon: 'calculator', tone: [C.warnSoft, C.warn], go: () => router.push('/pay-calculator') },
];

/** Posts people look for most (the "Popular" words on the website's home page). */
const POPULAR = ['Junior Assistant', 'Superintendent', 'Section Officer', 'Stenographer', 'Assistant Registrar'];

/** Rows in the short list under the search box, for each tab. */
const LIST_ROWS = 6;
/** Finished tests shown on Home. */
const RECENT = 6;
type NewPaper = { slug: string; post: string; org: string; year: number };

export default function Home() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [recent, setRecent] = useState<NewPaper[]>([]);
  const [tab, setTab] = useState<'v' | 'p'>('v');
  const [dash, setDash] = useState<Dash | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [tests, setTests] = useState<MyTest[] | null>(null);
  const [paused, setPaused] = useState<PausedRowT[]>([]);
  const [counts, setCounts] = useState<{ papers: number; questions: number } | null>(null);
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [jobs, setJobs] = useState<VacancyData | null>(null);

  const uid = session?.user.id ?? null;
  type Pub = { recent: NewPaper[]; counts: { papers: number; questions: number } };
  type Mine = { dash: Dash | null; name: string | null; tests?: MyTest[] | null; paused?: PausedRowT[] };

  // Show the last copy at once, then refresh it.
  useEffect(() => {
    void readCache<Pub>('home:lists').then((c) => {
      if (c) { setRecent((r) => (r.length ? r : c.recent)); setCounts((x) => x ?? c.counts); }
    });
  }, []);
  useEffect(() => {
    if (!uid) { setDash(null); setName(null); setTests(null); setPaused([]); return; }
    void readCache<Mine>(`u:${uid}:home`).then((c) => {
      if (!c) return;
      setDash((d) => d ?? c.dash);
      setName((n) => n ?? c.name);
      setTests((t) => t ?? c.tests ?? null);
      setPaused((p) => (p.length ? p : c.paused ?? []));
    });
  }, [uid]);

  /** Papers list and totals: the same for everyone, so refreshed at most every 5 minutes. */
  const loadPublic = useCallback(async (force: boolean) => {
    if (!force && isFresh('home:lists', 300_000)) return;
    const { data, error } = await supabase.from('papers')
      .select('slug,title,post,exam_year,org_id,paper_type,question_count,organisations(name)')
      .eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE)
      .order('created_at', { ascending: false }).order('code').range(0, 9999);
    setOffline(Boolean(error));
    if (error || !data) return;
    const all = data as unknown as {
      slug: string; title: string | null; post: string | null; exam_year: number; org_id: string;
      paper_type: string; question_count: number | null; organisations: { name: string } | null;
    }[];
    // The newest paper of each organisation, so the list isn't one series.
    const seen = new Set<string>();
    const newest = all.filter((p) => !seen.has(p.org_id) && Boolean(seen.add(p.org_id))).slice(0, LIST_ROWS)
      .map((p) => ({ slug: p.slug, post: p.post || p.title || '', org: p.organisations?.name ?? '', year: p.exam_year }));
    const c = {
      papers: all.length,
      questions: all.filter((r) => r.paper_type === 'objective').reduce((t, r) => t + (r.question_count ?? 0), 0),
    };
    setRecent(newest);
    setCounts(c);
    writeCache('home:lists', { recent: newest, counts: c });
  }, []);

  /** Your progress: changes after every test, so loaded each time Home is shown. */
  const loadMine = useCallback(async () => {
    if (!uid) return;
    const [{ data: d, error: e }, { data: prof }, done, waiting] = await Promise.all([
      supabase.rpc('my_dashboard'),
      supabase.from('profiles').select('full_name').eq('id', uid).maybeSingle(),
      loadMyTests(uid, RECENT),
      loadPaused(),
    ]);
    if (e) return;
    const mine: Mine = { dash: (d ?? null) as Dash | null, name: prof?.full_name?.trim().split(/\s+/)[0] || null, tests: done, paused: waiting ?? [] };
    setDash(mine.dash);
    setName(mine.name);
    setTests((t) => done ?? t ?? []);
    if (waiting) setPaused(waiting);
    writeCache(`u:${uid}:home`, mine);
  }, [uid]);

  const loadJobs = useCallback(async (force: boolean) => {
    const fresh = await freshVacancies(force);
    if (fresh) setJobs(fresh);
  }, []);
  useEffect(() => { void savedVacancies().then((d) => setJobs((x) => x ?? d)); }, []);

  const load = useCallback(async (force = false) => {
    await Promise.all([loadPublic(force), loadMine(), loadJobs(force)]);
  }, [loadPublic, loadMine, loadJobs]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const onRefresh = async () => { setRefreshing(true); await load(true); setRefreshing(false); };
  const search = (text: string) => {
    const term = text.trim();
    if (term) router.navigate({ pathname: '/papers', params: { q: term, at: String(Date.now()) } });
  };

  const today = todayIST();
  const openJobs = useMemo(() => (jobs ? vacancyItems(jobs, today) : []).filter((v) => v.bucket !== 'closed'), [jobs, today]);
  // The ones with a fixed last date, closing soonest first.
  const closing = openJobs.filter((v) => v.left !== null).slice(0, LIST_ROWS);
  const goal = dash?.goal?.daily_goal || 20;
  const todayPct = dash ? Math.min(100, pct(dash.answered_today, goal)) : 0;
  const isNew = dash?.tests_done === 0;
  const weak = dash?.weak_topics?.[0];
  const left = daysUntil(dash?.goal?.exam_date ?? null);
  const goalLine = !dash?.goal ? (isNew ? 'Your tests, scores and mistakes will show here.' : 'Here is where your preparation stands.')
    : `${left === null ? '' : left > 0 ? `, ${left} ${left === 1 ? 'day' : 'days'} to go` : left === 0 ? ', exam today' : ', exam date has passed'}`;
  const numbers: [string, string, () => void][] = !dash || isNew ? [] : [
    [String(dash.streak), 'day streak', () => router.push('/progress')],
    [fmt(dash.tests_done), dash.tests_done === 1 ? 'test' : 'tests', () => router.push('/history')],
    [fmt(dash.answered), 'answered', () => router.push('/progress')],
    [`${pct(dash.correct, dash.answered)}%`, 'right', () => router.push('/progress')],
    [fmt(dash.open_wrong), dash.open_wrong === 1 ? 'mistake' : 'mistakes', () => router.navigate('/notebook')],
  ];

  return (
    <ScrollView
      style={s.screen}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.brand]} />}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[s.row, { backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line, paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 10 }]}>
        <Logo size={32} />
        <Text style={{ fontFamily: F.bold, fontSize: 21, color: C.ink }}>RuleDesk<Text style={{ color: C.brand }}>.in</Text></Text>
      </View>
      <View style={{ backgroundColor: C.brandSoft, borderBottomWidth: 1, borderBottomColor: C.line, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 14 }}>
        <Text style={{ fontFamily: F.semi, fontSize: 21, lineHeight: 28, color: C.ink }}>
          Question papers for central government jobs, with the rule behind every answer
        </Text>
        <View style={[s.search, { marginTop: 14 }]}>
          <Icon name="search" size={18} color={C.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            onSubmitEditing={() => search(q)}
            returnKeyType="search"
            placeholder="Junior Assistant, IIT, RD-204…"
            placeholderTextColor={C.muted}
            accessibilityLabel="Search papers"
            style={s.searchInput}
          />
          {q ? <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear search"><Icon name="close-circle" size={18} color={C.muted} /></Pressable> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          style={{ marginHorizontal: -16, marginTop: 10 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {POPULAR.map((t) => <Chip key={t} label={t} onPress={() => search(t)} />)}
        </ScrollView>
      </View>

      <View style={s.pad}>
        <View style={[s.card, { padding: 0, overflow: 'hidden', marginBottom: 16 }]}>
          <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line }}>
            {([['v', 'Vacancies', 'briefcase-outline'], ['p', 'Question papers', 'document-text-outline']] as const).map(([k, title, icon]) => {
              const on = tab === k;
              return (
                <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                  style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderBottomWidth: 3, borderBottomColor: on ? C.brand : 'transparent', paddingTop: 3 }}>
                  <Icon name={icon} size={18} color={on ? C.brand : C.muted} />
                  <Text style={{ fontSize: 15, fontWeight: '600', color: on ? C.brand : C.muted }}>{title}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ minHeight: 44 * LIST_ROWS }}>
            {tab === 'v'
              ? closing.map((v, i) => <VacancyRow key={v.a.href} v={v} first={i === 0} />)
              : recent.map((p, i) => <HomePaperRow key={p.slug} p={p} first={i === 0} />)}
          </View>
          <View style={{ padding: 12, borderTopWidth: 1, borderTopColor: C.line }}>
            {tab === 'v'
              ? <Button title={openJobs.length ? `See all ${openJobs.length} vacancies` : 'See all vacancies'} kind="outline" onPress={() => router.push('/vacancies')} />
              : <Button title={counts ? `See all ${fmt(counts.papers)} papers` : 'See all papers'} kind="outline" onPress={() => router.navigate('/papers')} />}
          </View>
        </View>
        {offline && <View style={{ marginBottom: 12 }}><Notice text="No internet connection. Pull down to try again." /></View>}
        {session && dash ? (
          <View style={{ gap: 12 }}>
            <View style={{ marginHorizontal: -16, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, backgroundColor: C.brandSoft, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line }}>
              <Text style={{ fontFamily: F.semi, fontSize: 20, lineHeight: 26, color: C.ink }}>Hello{name ? `, ${name}` : ''}</Text>
              <Text style={[s.muted, { fontSize: 13.5 }]}>
                {dash.goal ? <Text style={{ fontWeight: '600', color: C.ink2 }}>{dash.goal.target_exam || 'No exam set'}</Text> : null}{goalLine}
              </Text>
              <View style={{ marginTop: 10, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: 8, overflow: 'hidden' }}>
                <View accessible accessibilityLabel={`Today ${dash.answered_today} of ${goal} questions`}
                  style={[s.row, { gap: 10, minHeight: 36, paddingHorizontal: 12 }]}>
                  <Text style={{ fontSize: 13, color: C.muted }}>Today</Text>
                  <View style={{ flex: 1, height: 7, backgroundColor: C.line, borderRadius: 4, overflow: 'hidden' }}>
                    <View style={{ height: 7, width: `${todayPct}%`, backgroundColor: todayPct >= 100 ? C.ok : C.brand, borderRadius: 4 }} />
                  </View>
                  <Text style={{ fontSize: 13, color: C.muted }}><Text style={{ fontFamily: F.semi, fontSize: 15.5, color: C.ink }}>{dash.answered_today}</Text> of {goal}</Text>
                </View>
                {numbers.length > 0 && (
                  <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line }}>
                    {numbers.map(([v, k, go], i) => (
                      <Pressable key={k} onPress={go} accessibilityRole="button" accessibilityLabel={`${v} ${k}`} android_ripple={{ color: C.brandLine }}
                        style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderLeftWidth: i ? 1 : 0, borderLeftColor: C.line }}>
                        <Text style={{ fontFamily: F.semi, fontSize: 15.5, lineHeight: 20, color: C.ink }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{v}</Text>
                        <Text style={{ fontSize: 11.5, lineHeight: 16, color: C.muted }} numberOfLines={1} maxFontSizeMultiplier={1.1}>{k}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            </View>

            <Group title="What to do now">
              {paused.map((t) => <PausedRow key={t.id} t={t} onGone={() => setPaused((p) => p.filter((x) => x.id !== t.id))} />)}
              {isNew && <StudyRow box="Paper" title="Take your first test" sub="Pick any paper" end={<Go text="Papers" />} onPress={() => router.navigate('/papers')} />}
              {dash.open_wrong > 0 && (
                <StudyRow box="Revise" title={`Your ${fmt(dash.open_wrong)} ${dash.open_wrong === 1 ? 'mistake' : 'mistakes'}`} sub="A short test from them" end={<Go text="Start" />}
                  onPress={() => router.push({ pathname: '/test', params: { kind: 'revision', mode: 'mistakes', count: String(Math.min(20, Math.max(5, dash.open_wrong))) } })} />
              )}
              {weak && (
                <StudyRow box="Topic" title={weak.name} sub={`${weak.correct} of ${weak.answered} right so far`} end={<Go text="Practise" />}
                  onPress={() => router.push({ pathname: '/test', params: { kind: 'revision', mode: 'weak', topic: weak.code, count: '20', title: `Practise: ${weak.name}` } })} />
              )}
              <DailyQuestion hint={dash.streak > 0 ? 'Keeps your streak going' : 'Starts your streak'} onAnswered={() => void loadMine()} />
              {!isNew && <StudyRow box="Paper" title="Take a full paper" sub="Under exam time" end={<Go text="Papers" />} onPress={() => router.navigate('/papers')} />}
            </Group>

            <Group title="Recent tests" right={isNew ? undefined : { label: `See all ${fmt(dash.tests_done)}`, onPress: () => router.push('/history') }}>
              {tests?.length ? tests.map((t) => <TestRow key={t.id} t={t} />)
                : <Text style={r.none}>{isNew ? 'Finish a test and your score shows here.' : !tests ? 'Loading your tests.' : 'Your tests could not load just now. Pull down to try again.'}</Text>}
            </Group>

            {!isNew && (
              <Pressable onPress={() => router.push('/progress')} accessibilityRole="button" style={[s.row, { gap: 4, minHeight: 36 }]}>
                <Text style={{ color: C.brand, fontWeight: '600', fontSize: 14 }}>See my progress by topic</Text>
                <Icon name="chevron-forward" size={15} color={C.brand} />
              </Pressable>
            )}
          </View>
        ) : !session ? (
          <Card style={{ backgroundColor: C.brandSoft, borderColor: C.brandLine }}>
            <Text style={s.h2}>Practise with real exam papers</Text>
            <Text style={[s.muted, { marginTop: 6 }]}>
              Log in free to take tests, see the rule behind every answer and keep your mistakes to revise.
            </Text>
            <Button title="Log in or sign up" style={{ marginTop: 14 }} onPress={() => router.push('/login')} />
          </Card>
        ) : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
          {TILES.map((t) => (
            <Pressable key={t.title} onPress={t.go} style={({ pressed }) => [s.card, { width: '48%', flexGrow: 1, padding: 14 }, pressed && { opacity: 0.85 }]}>
              <View style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: t.tone[0], alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={t.icon} size={20} color={t.tone[1]} />
              </View>
              <Text style={[s.h3, { marginTop: 10 }]}>{t.title}</Text>
              <Text style={[s.muted, { fontSize: 13 }]}>{t.body}</Text>
            </Pressable>
          ))}
        </View>

        {counts && (
          <Text style={[s.muted, { marginTop: 14, textAlign: 'center' }]}>
            {fmt(counts.papers)} papers · {fmt(counts.questions)} questions
          </Text>
        )}
      </View>
    </ScrollView>
  );
}
