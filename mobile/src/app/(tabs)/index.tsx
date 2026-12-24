import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PaperRow from '../../components/PaperRow';
import { Button, Card, Chip, Icon, Logo, Notice, SectionTitle, s, type IconName } from '../../components/ui';
import VacancyRow from '../../components/VacancyRow';
import { useAuth } from '../../lib/auth';
import { isFresh, readCache, writeCache } from '../../lib/cache';
import { CHAPTER_CODE_LIKE, supabase } from '../../lib/supabase';
import { C, F, fmt } from '../../lib/theme';
import { closingSoonest, freshVacancies, savedVacancies, todayIST, type VacancyData } from '../../lib/vacancies';
import type { PaperRowT } from '../../lib/types';
import { DailyQuestion } from '../../components/DailyQuestion';
import { PausedTests } from '../../components/PausedTests';

type Dash = {
  tests_done: number; answered: number; correct: number; answered_today: number;
  streak: number; best_streak: number; open_wrong: number; saved: number;
  goal: { daily_goal: number | null } | null;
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

export default function Home() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [recent, setRecent] = useState<PaperRowT[]>([]);
  const [dash, setDash] = useState<Dash | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [counts, setCounts] = useState<{ papers: number; questions: number } | null>(null);
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [jobs, setJobs] = useState<VacancyData | null>(null);

  const uid = session?.user.id ?? null;
  type Pub = { recent: PaperRowT[]; counts: { papers: number; questions: number } };
  type Mine = { dash: Dash | null; name: string | null };

  // Show the last copy at once, then refresh it.
  useEffect(() => {
    void readCache<Pub>('home').then((c) => {
      if (c) { setRecent((r) => (r.length ? r : c.recent)); setCounts((x) => x ?? c.counts); }
    });
  }, []);
  useEffect(() => {
    if (!uid) { setDash(null); setName(null); return; }
    void readCache<Mine>(`u:${uid}:home`).then((c) => {
      if (c) { setDash((d) => d ?? c.dash); setName((n) => n ?? c.name); }
    });
  }, [uid]);

  /** Papers list and totals: the same for everyone, so refreshed at most every 5 minutes. */
  const loadPublic = useCallback(async (force: boolean) => {
    if (!force && isFresh('home', 300_000)) return;
    const [{ data: rows, error: e1 }, { data: all }] = await Promise.all([
      supabase.from('papers')
        .select('id,code,slug,title,post,exam_year,exam_date_text,paper_type,question_count,duration_min,organisations(name)')
        .eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE)
        .order('created_at', { ascending: false }).limit(5),
      supabase.from('papers').select('paper_type,question_count')
        .eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE).range(0, 9999),
    ]);
    setOffline(Boolean(e1));
    if (e1) return;
    const recentRows = (rows ?? []) as unknown as PaperRowT[];
    setRecent(recentRows);
    if (all) {
      const c = {
        papers: all.length,
        questions: all.filter((r) => r.paper_type === 'objective').reduce((t, r) => t + (r.question_count ?? 0), 0),
      };
      setCounts(c);
      writeCache('home', { recent: recentRows, counts: c });
    }
  }, []);

  /** Your progress: changes after every test, so loaded each time Home is shown. */
  const loadMine = useCallback(async () => {
    if (!uid) return;
    const [{ data: d, error: e }, { data: prof }] = await Promise.all([
      supabase.rpc('my_dashboard'),
      supabase.from('profiles').select('full_name').eq('id', uid).maybeSingle(),
    ]);
    if (e) return;
    const mine = { dash: (d ?? null) as Dash | null, name: prof?.full_name?.split(' ')[0] ?? null };
    setDash(mine.dash);
    setName(mine.name);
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
  const closing = jobs ? closingSoonest(jobs, 3, today) : [];
  const goal = dash?.goal?.daily_goal || 20;
  const todayPct = dash ? Math.min(100, Math.round((100 * dash.answered_today) / goal)) : 0;
  const accuracy = dash && dash.answered ? Math.round((100 * dash.correct) / dash.answered) : null;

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
        {offline && <View style={{ marginBottom: 12 }}><Notice text="No internet connection. Pull down to try again." /></View>}
        {session && dash ? (
          <Card>
            <Text style={s.h2}>Hello{name ? `, ${name}` : ''}</Text>
            <View style={[s.row, { marginTop: 10, justifyContent: 'space-between' }]}>
              <Text style={s.muted}>Today: <Text style={{ color: C.ink, fontWeight: '700' }}>{dash.answered_today}</Text> of {goal} questions</Text>
              <View style={[s.row, { gap: 4 }]}>
                <Icon name="flame" size={16} color={C.warn} />
                <Text style={[s.muted, { fontWeight: '700', color: C.warn }]}>{dash.streak} {dash.streak === 1 ? 'day' : 'days'}</Text>
              </View>
            </View>
            <View style={{ height: 8, backgroundColor: C.mutedSoft, borderRadius: 4, marginTop: 8, overflow: 'hidden' }}>
              <View style={{ height: 8, width: `${todayPct}%`, backgroundColor: todayPct >= 100 ? C.ok : C.brand, borderRadius: 4 }} />
            </View>
            <View style={[s.row, { marginTop: 14, gap: 8 }]}>
              {[
                ['Tests', String(dash.tests_done)],
                ['Answered', fmt(dash.answered)],
                ['Accuracy', accuracy === null ? '—' : `${accuracy}%`],
                ['Mistakes', String(dash.open_wrong)],
              ].map(([k, v]) => (
                <View key={k} style={{ flex: 1, backgroundColor: C.bg, borderRadius: 10, paddingVertical: 10, alignItems: 'center' }}>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: C.ink }}>{v}</Text>
                  <Text style={{ fontSize: 12, color: C.muted }}>{k}</Text>
                </View>
              ))}
            </View>
            <Pressable onPress={() => router.push('/progress')} accessibilityRole="button" hitSlop={6} style={[s.row, { marginTop: 12, gap: 4 }]}>
              <Text style={{ color: C.brand, fontWeight: '700' }}>See my progress by topic</Text>
              <Icon name="chevron-forward" size={15} color={C.brand} />
            </Pressable>
            {dash.open_wrong > 0 && (
              <Button
                title={`Revise my ${dash.open_wrong} ${dash.open_wrong === 1 ? 'mistake' : 'mistakes'}`}
                icon="refresh"
                kind="ghost"
                style={{ marginTop: 14 }}
                onPress={() => router.push({ pathname: '/test', params: { kind: 'revision', mode: 'mistakes', count: String(Math.min(20, Math.max(5, dash.open_wrong))) } })}
              />
            )}
          </Card>
        ) : !session ? (
          <Card style={{ backgroundColor: C.brandSoft, borderColor: C.brandLine }}>
            <Text style={s.h2}>Practise with real exam papers</Text>
            <Text style={[s.muted, { marginTop: 6 }]}>
              Log in free to take tests, see the rule behind every answer and keep your mistakes to revise.
            </Text>
            <Button title="Log in or sign up" style={{ marginTop: 14 }} onPress={() => router.push('/login')} />
          </Card>
        ) : null}

        {session && <PausedTests />}
        <DailyQuestion onAnswered={() => void loadMine()} />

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

        {closing.length > 0 && (
          <>
            <SectionTitle
              title="Vacancies closing soon"
              right={<Pressable onPress={() => router.push('/vacancies')} hitSlop={8}><Text style={{ color: C.brand, fontWeight: '700' }}>See all</Text></Pressable>}
            />
            {closing.map((a) => <VacancyRow key={a.href} a={a} today={today} />)}
          </>
        )}

        <SectionTitle
          title="Recently added papers"
          right={<Pressable onPress={() => router.navigate('/papers')} hitSlop={8}><Text style={{ color: C.brand, fontWeight: '700' }}>See all</Text></Pressable>}
        />
        {recent.map((p) => <PaperRow key={p.id} p={p} />)}
      </View>
    </ScrollView>
  );
}
