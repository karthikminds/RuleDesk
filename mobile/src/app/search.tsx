import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pager, PaperGroupRow, VacancyRow } from '../components/NeatList';
import { QuestionHitCard, WrittenHitCard } from '../components/SearchHits';
import { Chip, Empty, Icon, Notice, Tag, s } from '../components/ui';
import { useAuth } from '../lib/auth';
import { isFresh, readCache, writeCache } from '../lib/cache';
import type { Kind } from '../lib/openSearch';
import { PAPERS_KEY, groupPapers, loadPapers, searchPapersMore, type PaperItem } from '../lib/paperList';
import { findQuestions, findWritten, type Found, type QuestionHit, type WrittenHit } from '../lib/questionSearch';
import { searchAny, searchWords } from '../lib/searchWords';
import { C, F, fmt } from '../lib/theme';
import { TOPICS_KEY, findTests, freshTopics, savedTopics, type TestItem, type TopicsData } from '../lib/topics';
import { freshVacancies, savedVacancies, vacancyItems, vacancyText, type VacancyData } from '../lib/vacancies';

const SUGGESTIONS = ['NIT', 'Stenographer', 'Junior Assistant', 'Disability', 'Casual leave', 'GFR', 'Pension', 'RTI'];
const KINDS: [Kind, string][] = [
  ['questions', 'Questions'], ['papers', 'Question papers'], ['vacancies', 'Vacancies'],
  ['tests', 'Tests and chapters'], ['written', 'Written questions'],
];
/** Entries to a page of one kind, and how many of each the first view shows. */
const PAGE: Record<Kind, number> = { questions: 15, papers: 15, vacancies: 15, tests: 60, written: 15 };
const FIRST: Record<Kind, number> = { questions: 4, papers: 5, vacancies: 4, tests: 4, written: 3 };

/** What was typed, or nothing when it holds no word ("?"). */
const clean = (text: string) => (searchWords(text).length ? text.replace(/\s+/g, ' ').trim() : '');

type Hits = { key: string; questions: Found<QuestionHit> | null; written: Found<WrittenHit> | null };

/**
 * The one search of the app, as ruledesk.in/search: a word, an organisation or
 * a post brings every question, paper, vacancy and test that has it. Questions
 * are found in the database; the other lists are already on the phone.
 */
export default function Search() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const params = useLocalSearchParams<{ q?: string; in?: string; at?: string }>();
  const asked = KINDS.find(([k]) => k === params.in)?.[0] ?? null;
  const [typed, setTyped] = useState(params.q ?? '');
  const [q, setQ] = useState(clean(params.q ?? ''));
  const [kind, setKind] = useState<Kind | null>(asked);
  const [page, setPage] = useState(1);
  const [every, setEvery] = useState(false);
  const [hits, setHits] = useState<Hits | null>(null);
  const [papers, setPapers] = useState<PaperItem[] | null>(null);
  const [jobs, setJobs] = useState<VacancyData | null>(null);
  const [topics, setTopics] = useState<TopicsData | null>(null);
  const [failed, setFailed] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  // The lists the phone already has, then the latest ones.
  useEffect(() => {
    let live = true;
    void readCache<PaperItem[]>(PAPERS_KEY).then((c) => { if (live && c?.length) setPapers((x) => x ?? c); });
    void savedVacancies().then((d) => { if (live) setJobs((x) => x ?? d); });
    void savedTopics().then((d) => { if (live && d) setTopics((x) => x ?? d); });
    if (!isFresh(PAPERS_KEY, 300_000)) {
      void loadPapers().then((d) => { if (live && d) { setPapers(d); writeCache(PAPERS_KEY, d); } else if (live) setFailed(true); });
    }
    void freshVacancies().then((d) => { if (live && d) setJobs(d); });
    if (!isFresh(TOPICS_KEY, 300_000)) void freshTopics().then((d) => { if (live && d) setTopics(d); });
    return () => { live = false; };
  }, []);

  /** Only the kind on screen needs its rows; the others, only their count. */
  const key = `${q}|${kind ?? ''}|${kind === 'questions' || kind === 'written' ? page : 1}`;
  const now = useRef('');
  const load = useCallback(async () => {
    if (!q) return;
    now.current = key;
    const rows = (k: Kind) => (kind === null ? FIRST[k] : kind === k ? PAGE[k] : 0);
    const skip = (k: Kind) => (kind === k ? (page - 1) * PAGE[k] : 0);
    const [questions, written] = await Promise.all([
      findQuestions(q, rows('questions'), skip('questions')), findWritten(q, rows('written'), skip('written')),
    ]);
    if (now.current === key) setHits({ key, questions, written });
  }, [q, kind, page, key]);
  useEffect(() => { void load(); }, [load]);

  const toTop = () => scroll.current?.scrollTo({ y: 0, animated: false });
  const search = (text: string) => {
    setTyped(text); setQ(clean(text)); setKind(null); setPage(1); setEvery(false);
    Keyboard.dismiss(); toTop();
  };
  const show = (k: Kind | null) => { setKind(k); setPage(1); toTop(); };

  const paperHits = useMemo(() => (q && papers ? searchPapersMore(papers, q) : { found: [], more: [] }), [papers, q]);
  const paperList = useMemo(() => (every ? [...paperHits.found, ...paperHits.more] : paperHits.found), [paperHits, every]);
  const entries = useMemo(() => groupPapers(paperList), [paperList]);
  const jobHits = useMemo(() => (q && jobs ? searchAny(vacancyItems(jobs), vacancyText, q) : []), [jobs, q]);
  const tests = useMemo(() => (q && topics ? findTests(topics, q) : []), [topics, q]);

  const ready = hits?.key === key;
  // While the next page loads, the counts stay those of the same words.
  const same = hits !== null && hits.key.startsWith(`${q}|`) ? hits : null;
  const total: Record<Kind, number> = {
    questions: same?.questions?.total ?? 0, papers: paperList.length, vacancies: jobHits.length, tests: tests.length, written: same?.written?.total ?? 0,
  };
  const sum = Object.values(total).reduce((a, b) => a + b, 0);
  const broken = ready && (!hits.questions || !hits.written);
  const waiting = Boolean(q) && !ready;

  const pages: Record<Kind, number> = { ...total, papers: entries.length };
  const cut = <T,>(k: Kind, list: T[]) => (kind === k ? list.slice((page - 1) * PAGE[k], page * PAGE[k]) : list.slice(0, FIRST[k]));
  // A name of an organisation or a post brings its papers first; any other word, its questions.
  const order: Kind[] = total.papers > 0
    ? ['papers', 'vacancies', 'tests', 'questions', 'written']
    : ['questions', 'vacancies', 'tests', 'written', 'papers'];

  const openTest = (t: TestItem) => (session ? router.push({ pathname: '/test', params: t.params }) : router.push('/login'));
  const body: Record<Kind, () => ReactNode> = {
    questions: () => (ready ? hits.questions?.rows.map((h) => <QuestionHitCard key={h.question_id} h={h} q={q} loose={Boolean(hits.questions?.loose)} />) : <Wait />),
    written: () => (ready ? hits.written?.rows.map((h) => <WrittenHitCard key={h.question_id} h={h} q={q} loose={Boolean(hits.written?.loose)} />) : <Wait />),
    papers: () => cut('papers', entries).map((g) => <PaperGroupRow key={g.papers[0].code} g={g} />),
    vacancies: () => (
      <View style={[s.card, { padding: 0, overflow: 'hidden' }]}>
        {cut('vacancies', jobHits).map((v, i) => <VacancyRow key={v.a.href} v={v.bucket === 'closed' ? { ...v, date: 'Closed' } : v} first={i === 0} />)}
      </View>
    ),
    tests: () => (
      <View style={[s.card, { padding: 0, overflow: 'hidden' }]}>
        {cut('tests', tests).map((t, i) => (
          <Pressable key={t.key} onPress={() => openTest(t)} accessibilityRole="button" android_ripple={{ color: C.brandLine }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 12, paddingVertical: 7, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13.5, lineHeight: 18, fontWeight: '600', color: C.ink }}>{t.title}</Text>
              <Text style={{ fontSize: 12, lineHeight: 17, color: C.muted }} numberOfLines={2}>{t.sub}</Text>
            </View>
            <Tag text={t.kind} />
          </Pressable>
        ))}
      </View>
    ),
  };

  return (
    <View style={s.screen}>
      <View style={{ backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10 }}>
        <View style={s.search}>
          <Icon name="search" size={18} color={C.muted} />
          <TextInput value={typed} onChangeText={setTyped} onSubmitEditing={() => search(typed)} autoFocus={!params.q} returnKeyType="search"
            autoCorrect={false} maxLength={80} placeholder="A word, an organisation or a post" placeholderTextColor={C.muted}
            accessibilityLabel="Search RuleDesk" style={s.searchInput} />
          {typed ? <Pressable onPress={() => { setTyped(''); setQ(''); setHits(null); setKind(null); setPage(1); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search"><Icon name="close-circle" size={18} color={C.muted} /></Pressable> : null}
          {typed.trim() ? (
            <Pressable onPress={() => search(typed)} hitSlop={8} accessibilityRole="button" style={{ paddingLeft: 12, paddingVertical: 8 }}>
              <Text style={{ fontSize: 14.5, fontWeight: '700', color: C.brand }}>Search</Text>
            </Pressable>
          ) : null}
        </View>
        {q && sum > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginTop: 10, marginHorizontal: -14 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}>
            <Chip label="All" on={!kind} onPress={() => show(null)} />
            {KINDS.filter(([k]) => total[k] > 0 || k === kind).map(([k, label]) => (
              <Chip key={k} label={`${label} ${fmt(total[k])}`} on={kind === k} onPress={() => show(k)} />
            ))}
          </ScrollView>
        ) : null}
      </View>

      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: insets.bottom + 28 }}>
        {!q ? (
          <View style={{ paddingTop: 16 }}>
            <Text style={s.muted}>One search finds the questions, question papers, vacancies and tests that have your words. Try one of these:</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {SUGGESTIONS.map((t) => <Chip key={t} label={t} onPress={() => search(t)} />)}
            </View>
          </View>
        ) : null}
        {broken ? <Notice text="Could not search the questions. Check your internet and try again." /> : null}
        {failed && !papers && q ? <Notice tone="warn" text="The list of papers could not be loaded." /> : null}
        {same?.questions?.loose && (!kind || kind === 'questions') ? (
          <Text style={[s.muted, { paddingTop: 12 }]}>No question has the whole word “{q}”. These have words that begin with it.</Text>
        ) : null}
        {ready && !broken && papers && sum === 0 ? <Empty icon="search-outline" title={`Nothing found for “${q}”`} body="Check the spelling, or try fewer words." /> : null}

        {q ? order.filter((k) => (kind ? k === kind : true) && total[k] > 0).map((k) => (
          <View key={k} style={{ paddingTop: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 46 }}>
              <Text accessibilityRole="header" style={{ flexShrink: 1, fontFamily: F.semi, fontSize: 17.5, color: C.ink }}>
                {KINDS.find(([x]) => x === k)?.[1]} <Text style={{ color: C.brand }}>{fmt(total[k])}</Text>
              </Text>
              {!kind && pages[k] > FIRST[k] ? (
                <Pressable onPress={() => show(k)} hitSlop={12} accessibilityRole="button" accessibilityLabel={`See all ${total[k]}`}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: C.brand }}>See all {fmt(total[k])}</Text>
                </Pressable>
              ) : null}
            </View>
            {body[k]()}
            {k === 'papers' && paperHits.more.length > 0 ? (
              <Pressable onPress={() => { setEvery(!every); if (!kind) show('papers'); else setPage(1); }} accessibilityRole="button" hitSlop={6} style={{ paddingVertical: 8 }}>
                <Text style={{ fontSize: 13.5, lineHeight: 19, fontWeight: '600', color: C.brand }}>
                  {every ? `Only “${q}”` : `${fmt(paperHits.more.length)} more ${paperHits.more.length === 1 ? 'paper has' : 'papers have'} these words, but not together`}
                </Text>
              </Pressable>
            ) : null}
            {kind ? <Pager page={page} pages={Math.ceil(pages[k] / PAGE[k])} onPage={(p) => { setPage(p); toTop(); }} /> : null}
          </View>
        )) : null}
        {waiting && total.questions === 0 ? <ActivityIndicator size="large" color={C.brand} style={{ marginTop: 28 }} /> : null}
      </ScrollView>
    </View>
  );
}

const Wait = () => <ActivityIndicator color={C.brand} style={{ marginVertical: 20 }} />;
