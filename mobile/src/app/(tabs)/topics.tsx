import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import MostAsked from '../../components/MostAsked';
import { Button, Card, Icon, Loading, Notice, SectionTitle, Tag, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { isFresh, readCache, writeCache } from '../../lib/cache';
import { useMostAsked } from '../../lib/mostAsked';
import { questionText } from '../../lib/questionText';
import { rpcFlag, supabase } from '../../lib/supabase';
import { C, SOFT, fmt } from '../../lib/theme';
import { EXAM_MODELS, modelTotal } from '../../lib/mockTests';
import { chapterLabel, type Chapter, type TopicSet } from '../../lib/types';

type Hit = {
  question_id: string; paper_code: string; paper_slug: string; question: string;
  correct_text: string | null; explanation: string | null; topic_name: string | null;
  rule_citation: string | null; locked: boolean;
};

const SUGGESTIONS = ['FR 56', 'GFR 2017', 'Article 21A', 'Noting', 'CCS leave', 'LTC', 'RTI', 'Casual leave'];

export default function Topics() {
  const { session } = useAuth();
  const params = useLocalSearchParams<{ to?: string; at?: string }>();
  // "Mock tests" on Home opens this screen at its mock tests. The lists may still be loading, so it goes there once they are
  // in, and stays with them for a moment while the parts above settle. A scroll or a search by hand ends that.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const mockY = useRef<number | null>(null);
  const follow = useRef(0);
  const toMocks = () => { if (mockY.current !== null) scroll.current?.scrollTo({ y: Math.max(0, mockY.current - 8), animated: false }); };
  const [sets, setSets] = useState<TopicSet[]>([]);
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [visible, setVisible] = useState(true);
  const [mocksOn, setMocksOn] = useState(false);
  /** Whether Most asked is open to this person, and which half of the screen is showing. */
  const [askedOn, setAskedOn] = useState(false);
  const [half, setHalf] = useState<'tests' | 'asked'>('tests');
  const [cfg, setCfg] = useState({ questions: 25, minutes: 25 });
  const [openSet, setOpenSet] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (params.to !== 'mock') return;
    follow.current = Date.now() + (mockY.current === null ? 20_000 : 1_500);
    setHalf('tests');
    setHits(null);
    setQ('');
    toMocks();
  }, [params.to, params.at]);

  type Saved = {
    visible: boolean; mocksOn: boolean; askedOn?: boolean; sets: TopicSet[]; counts: [string, number][];
    cfg: { questions: number; minutes: number }; chapters: Chapter[];
  };
  const show = (d: Saved) => {
    setVisible(d.visible);
    setMocksOn(d.mocksOn);
    setAskedOn(Boolean(d.askedOn));
    setSets(d.sets);
    setCounts(new Map(d.counts));
    setCfg(d.cfg);
    setChapters(d.chapters);
  };

  // Show the last copy at once, then refresh it (never over fresher data).
  const gotFresh = useRef(false);
  useEffect(() => {
    void readCache<Saved>('topics').then((c) => { if (c && !gotFresh.current) show(c); });
  }, []);

  /** Topic lists change rarely, so they are refreshed at most every 5 minutes (or on pull-down). */
  const load = useCallback(async (force = false) => {
    if (!force && isFresh('topics', 300_000)) return;
    const [vis, mocks, asked, { data: setRows }, { data: c }, { data: conf }, { data: ch }] = await Promise.all([
      rpcFlag('topic_tests_visible'),
      rpcFlag('custom_tests_visible'),
      rpcFlag('most_asked_visible'),
      supabase.from('topic_sets').select('code,slug,title,description,sort_order,topic_codes').order('sort_order'),
      supabase.rpc('topic_set_counts'),
      supabase.rpc('topic_test_config'),
      supabase.rpc('concept_chapters'),
    ]);
    setOffline(!setRows && !ch);
    if (!setRows && !ch) return; // offline: keep what is already on screen
    const row = (Array.isArray(conf) ? conf[0] : conf) as { questions?: number; minutes?: number } | null;
    const d: Saved = {
      visible: vis,
      mocksOn: mocks,
      askedOn: asked,
      sets: (setRows ?? []) as TopicSet[],
      counts: ((c ?? []) as { code: string; questions: number }[]).map((r) => [r.code, Number(r.questions)]),
      cfg: { questions: Number(row?.questions ?? 25) || 25, minutes: Number(row?.minutes ?? 25) || 25 },
      chapters: (ch ?? []) as Chapter[],
    };
    gotFresh.current = true;
    show(d);
    writeCache('topics', d);
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function search(term: string) {
    follow.current = 0;
    const t = term.trim();
    setQ(term);
    if (!t) { setHits(null); return; }
    setSearching(true);
    const { data, error } = await supabase.rpc('search_concepts', { p_query: t, p_limit: 30 });
    setSearchError(Boolean(error));
    setHits((data ?? []) as Hit[]);
    setSearching(false);
  }

  // Each chapter sits inside the topic test that covers its concept.
  const bySet: Record<string, Chapter[]> = {};
  const loose: Chapter[] = [];
  for (const c of chapters) {
    const set = sets.find((x) => c.topic_code && (x.topic_codes ?? []).includes(c.topic_code));
    if (set) (bySet[set.code] ??= []).push(c); else loose.push(c);
  }

  const chapterRow = (c: Chapter) => {
    const [n, name] = chapterLabel(c.title);
    return (
      <Pressable key={c.code} onPress={() => session ? router.push({ pathname: '/test', params: { kind: 'chapter', slug: c.slug } }) : router.push('/login')}
        style={[s.row, { paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line }]}>
        <View style={{ minWidth: 30, height: 26, borderRadius: 999, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
          <Text style={{ color: C.teal, fontWeight: '800', fontSize: 12 }}>{n ? `Ch ${n}` : 'Ch'}</Text>
        </View>
        <Text style={[s.body, { flex: 1, fontSize: 14 }]}>{name}</Text>
        <Text style={[s.muted, { fontSize: 12 }]}>{c.question_count} Qs</Text>
        <Icon name="chevron-forward" size={16} color={C.muted} />
      </Pressable>
    );
  };

  const switcher = askedOn && (
    <View style={{ ...SOFT, borderRadius: 999, backgroundColor: C.surface, flexDirection: 'row', padding: 3, marginBottom: 14 }}>
      {([['tests', 'Topic tests'], ['asked', 'Most asked']] as const).map(([k, label]) => (
        <Pressable key={k} onPress={() => { follow.current = 0; setHalf(k); scroll.current?.scrollTo({ y: 0, animated: false }); }}
          accessibilityRole="tab" accessibilityState={{ selected: half === k }}
          style={{ flex: 1, minHeight: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: half === k ? C.brand : 'transparent' }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: half === k ? '#fff' : C.muted }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );

  if (askedOn && half === 'asked') return <Asked top={switcher} />;

  return (
    <ScrollView
      ref={scroll}
      onScrollBeginDrag={() => { follow.current = 0; }}
      style={s.screen}
      contentContainerStyle={s.pad}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(true); setRefreshing(false); }} colors={[C.brand]} />}
    >
      {switcher}
      <Card>
        <Text style={s.h3}>Search a rule or concept</Text>
        <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: C.bg, borderRadius: 999, borderWidth: 1, borderColor: C.line, paddingHorizontal: 13 }}>
          <Icon name="search" size={18} color={C.muted} />
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => search(q)} returnKeyType="search"
            placeholder="FR 56 or casual leave" placeholderTextColor={C.muted}
            style={{ flex: 1, fontSize: 16, paddingVertical: 10, paddingHorizontal: 8, color: C.ink }} />
          {q ? <Pressable onPress={() => search('')} hitSlop={10}><Icon name="close-circle" size={18} color={C.muted} /></Pressable> : null}
        </View>
        {hits === null && (
          <View style={[s.row, { flexWrap: 'wrap', gap: 6, marginTop: 10 }]}>
            {SUGGESTIONS.map((t) => (
              <Pressable key={t} onPress={() => search(t)} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: C.brandSoft }}>
                <Text style={{ color: C.brand, fontWeight: '600', fontSize: 13 }}>{t}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </Card>

      {searching && <ActivityIndicator color={C.brand} style={{ marginTop: 16 }} />}
      {hits !== null && !searching && (
        <>
          {searchError ? <Notice text="Could not search. Check your internet and try again." /> : (
            <>
              <SectionTitle title={hits.length ? `${hits.length} matching ${hits.length === 1 ? 'question' : 'questions'}` : 'No matches'} />
              {hits.length === 0 && <Text style={s.muted}>Try a shorter word, a rule number, or another spelling.</Text>}
            </>
          )}
          {hits.map((h) => (
            <Card key={h.question_id} style={{ marginBottom: 10 }}>
              <View style={[s.row, { gap: 6, flexWrap: 'wrap' }]}>
                {h.topic_name ? <Tag text={h.topic_name} tone="review" /> : null}
                <Tag text={h.paper_code} tone="muted" />
              </View>
              <Text style={[s.body, { marginTop: 8 }]}>{questionText(h.question)}</Text>
              {h.correct_text ? <Text style={[s.body, { marginTop: 8, color: C.ok, fontWeight: '700' }]}>Answer: {h.correct_text}</Text> : null}
              {h.locked ? <Text style={[s.muted, { marginTop: 6 }]}>The rule position is part of RuleDesk Pass.</Text> : (
                <>
                  {h.explanation ? <Text style={[s.muted, { marginTop: 6 }]}>{h.explanation}</Text> : null}
                  {h.rule_citation ? <Text style={[s.body, { marginTop: 6, fontSize: 14 }]}><Text style={{ fontWeight: '700' }}>Rule position: </Text>{h.rule_citation}</Text> : null}
                </>
              )}
            </Card>
          ))}
        </>
      )}

      {hits === null && (
        <>
          {visible && sets.length > 0 && (
            <>
              <SectionTitle title="Topic tests" />
              <Text style={[s.muted, { marginBottom: 10 }]}>{cfg.questions} random questions from one subject, in practice or exam mode.</Text>
              {sets.map((t) => {
                const n = counts.get(t.code) ?? 0;
                const chs = bySet[t.code] ?? [];
                const open = openSet === t.code;
                return (
                  <Card key={t.code} style={{ marginBottom: 10 }}>
                    <Text style={s.h3}>{t.title}</Text>
                    {t.description ? <Text style={[s.muted, { marginTop: 4, fontSize: 13 }]} numberOfLines={open ? undefined : 2}>{t.description}</Text> : null}
                    <Text style={[s.muted, { marginTop: 6, fontSize: 13 }]}>{fmt(n)} questions{chs.length ? ` · ${chs.length} chapter${chs.length === 1 ? '' : 's'}` : ''}</Text>
                    <View style={[s.row, { marginTop: 10, gap: 8 }]}>
                      <Button
                        title={n ? 'Start test' : 'No questions yet'}
                        disabled={!n}
                        style={{ flex: 1 }}
                        onPress={() => session
                          ? router.push({ pathname: '/test', params: { kind: 'topic', set: t.code, title: t.title } })
                          : router.push('/login')}
                      />
                      {chs.length > 0 && (
                        <Button title={open ? 'Hide chapters' : 'Chapters'} kind="ghost" style={{ flex: 1 }} onPress={() => setOpenSet(open ? null : t.code)} />
                      )}
                    </View>
                    {open && (
                      <View style={{ marginTop: 10 }}>
                        <Text style={[s.muted, { fontSize: 13, marginBottom: 6 }]}>With the questions that came in real exams.</Text>
                        {chs.map(chapterRow)}
                      </View>
                    )}
                  </Card>
                );
              })}
            </>
          )}
          {mocksOn && (
            <View onLayout={(e) => {
              mockY.current = e.nativeEvent.layout.y;
              if (Date.now() >= follow.current) return;
              toMocks();
              follow.current = Math.min(follow.current, Date.now() + 1_500);
            }}>
              <SectionTitle title="Mock tests" />
              <Text style={[s.muted, { marginBottom: 10 }]}>Full tests mixed from several subjects, in practice or exam mode. These follow the topic mix of past papers, not an official pattern.</Text>
              {EXAM_MODELS.map((m) => (
                <Card key={m.code} style={{ marginBottom: 10 }}>
                  <Text style={s.h3}>{m.title}</Text>
                  <Text style={[s.muted, { marginTop: 4, fontSize: 13 }]}>{m.forPosts}</Text>
                  <Text style={[s.muted, { marginTop: 6, fontSize: 13 }]}>{modelTotal(m)} questions · {m.minutes} minutes</Text>
                  <Button
                    title="Start mock test"
                    kind="outline"
                    style={{ marginTop: 10 }}
                    onPress={() => session
                      ? router.push({ pathname: '/test', params: { kind: 'mock', model: m.code } })
                      : router.push('/login')}
                  />
                </Card>
              ))}
            </View>
          )}
          {loose.length > 0 && (
            <>
              <SectionTitle title="Chapter practice" />
              <Card>{loose.map(chapterRow)}</Card>
            </>
          )}
          {offline && <Notice text="No internet connection. Pull down to try again." />}
          {!offline && !visible && sets.length === 0 && chapters.length === 0 && <Notice text="Topics are loading. Pull down to refresh." tone="brand" />}
        </>
      )}
    </ScrollView>
  );
}

/** The Most asked half of the screen, with the switch on top. */
function Asked({ top }: { top: ReactNode }) {
  const { data, failed, load } = useMostAsked();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(true); setRefreshing(false); }} colors={[C.brand]} />}>
      {top}
      {failed && <Notice tone={data ? 'warn' : 'bad'} text={data ? 'Could not refresh. Showing the last copy.' : 'Could not load the list. Check your internet and pull down to try again.'} />}
      {data ? <MostAsked data={data} /> : failed ? null : <Loading />}
    </ScrollView>
  );
}
