import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, View } from 'react-native';
import { MistakeRow } from '../components/MistakeRow';
import { FilterBox } from '../components/NeatList';
import { joined } from '../components/StudyRows';
import { Button, Chip, Empty, Notice, s } from '../components/ui';
import { useAuth } from '../lib/auth';
import { MISTAKE_TABS, loadMistakeFilters, loadMistakes, paperName, papersOf, type MistakeFilters, type MistakeItem, type MistakeTab } from '../lib/mistakes';
import type { PaperItem } from '../lib/paperList';
import { C } from '../lib/theme';

const PAGE = 20;

/** Every question of the student, with filters. My study shows the first few of each list. */
export default function Mistakes() {
  const { session } = useAuth();
  const params = useLocalSearchParams<{ tab?: string; topic?: string }>();
  const [tab, setTab] = useState<MistakeTab>(MISTAKE_TABS.find((t) => t.key === params.tab)?.key ?? 'wrong');
  const [topic, setTopic] = useState(params.topic ?? '');
  const [paper, setPaper] = useState('');
  const [filters, setFilters] = useState<MistakeFilters | null>(null);
  const [papers, setPapers] = useState<{ bySlug: Map<string, PaperItem>; byCode: Map<string, PaperItem> } | null>(null);
  const [items, setItems] = useState<MistakeItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPage = useCallback((offset: number) => loadMistakes(tab, { topic, paper, limit: PAGE, offset }), [tab, topic, paper]);

  // Which list is on screen: who, tab, topic and paper.
  const shown = useRef('');

  /** The counts on the tabs, and the topics and papers to choose from. */
  const loadFilters = useCallback(async () => {
    const now = shown.current;
    const f = await loadMistakeFilters(tab);
    if (f && now === shown.current) setFilters(f);
  }, [tab]);

  const load = useCallback(async (quiet = false) => {
    if (!session) { setLoading(false); return; }
    if (!quiet) setLoading(true);
    const now = shown.current; // another tab or filter may be pressed before this one arrives
    const [rows] = await Promise.all([fetchPage(0), loadFilters()]);
    // The institution's name of every question comes from the papers list.
    if (rows) {
      const list = await papersOf(rows);
      if (now !== shown.current) return;
      setPapers({ bySlug: new Map(list.map((x) => [x.slug, x])), byCode: new Map(list.map((x) => [x.code, x])) });
    }
    if (now !== shown.current) return;
    if (rows === null) {
      setError('Could not load your questions. Check your internet and pull down to try again.');
    } else {
      setError(null);
      setItems(rows);
      setTotal(Number(rows[0]?.total_count ?? 0));
    }
    setLoading(false);
  }, [fetchPage, loadFilters, session]);

  // Coming back to the same list refreshes it quietly instead of blanking it.
  useFocusEffect(useCallback(() => {
    const key = `${session?.user.id ?? ''}|${tab}|${topic}|${paper}`;
    const quiet = shown.current === key;
    shown.current = key;
    void load(quiet);
  }, [load, tab, topic, paper, session]));

  async function loadMore() {
    if (more || loading || items.length >= total) return;
    setMore(true);
    const now = shown.current;
    const rows = await fetchPage(items.length);
    // Questions may have moved up a page since: never list one twice.
    if (rows && now === shown.current) setItems((x) => [...x, ...rows.filter((y) => !x.some((z) => z.question_id === y.question_id))]);
    setMore(false);
  }

  const drop = (i: MistakeItem) => { setItems((x) => x.filter((y) => y.question_id !== i.question_id)); setTotal((n) => Math.max(0, n - 1)); };
  const change = (i: MistakeItem, c: Partial<MistakeItem>) => setItems((x) => x.map((y) => (y.question_id === i.question_id ? { ...y, ...c } : y)));

  if (!session) {
    return <Empty icon="book-outline" title="Your mistakes, kept for revision" body="Log in, take a test, and every wrong answer lands here to revise." action={<Button title="Log in" onPress={() => router.push('/login')} />} />;
  }

  const filtered = Boolean(topic || paper);
  const pickTab = (key: MistakeTab) => { setTab(key); setTopic(''); setPaper(''); setOpen(null); };
  const revise = tab !== 'learned' && total > 0 ? (
    <Button icon="refresh" style={{ minHeight: 44 }}
      title={topic ? 'Revise this topic' : paper ? 'Revise now' : `Revise ${Math.min(20, total)} now`}
      onPress={() => router.push({
        pathname: '/test',
        params: {
          kind: 'revision', mode: tab === 'saved' ? 'saved' : 'mistakes', count: String(Math.min(20, Math.max(5, total))),
          ...(topic ? { topic } : {}), ...(tab === 'saved' ? { title: 'Revision: saved questions' } : {}),
        },
      })} />
  ) : null;
  const nothing = filtered ? ['No question matches this', 'Try another topic or paper.'] : {
    wrong: filters?.counts.learned ? ['Nothing left to revise', 'Every mistake is cleared.'] : ['No mistakes yet', 'Questions you get wrong in any test come here.'],
    skipped: ['No skipped questions', 'Questions you leave out in a test come here.'],
    learned: ['Nothing learned yet', 'Questions you clear or mark as learned come here.'],
    saved: ['No saved questions', 'Tap Save on any question to keep it here with your own note.'],
  }[tab];

  return (
    <View style={s.screen}>
      <View style={{ backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
          {MISTAKE_TABS.map((t) => <Chip key={t.key} label={filters ? `${t.label} ${filters.counts[t.key]}` : t.label} on={tab === t.key} onPress={() => pickTab(t.key)} />)}
        </ScrollView>
      </View>
      {loading ? <ActivityIndicator size="large" color={C.brand} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={items}
          extraData={[open, papers]}
          keyExtractor={(i) => i.question_id}
          contentContainerStyle={[s.pad, { paddingTop: 12 }]}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(true); setRefreshing(false); }} colors={[C.brand]} />}
          ListHeaderComponent={
            <View style={{ gap: 10, marginBottom: 12 }}>
              {error ? <Notice text={error} /> : null}
              {filters && (filtered || filters.topics.length > 1 || filters.papers.length > 1) && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <FilterBox label="All topics" value={topic} onChange={(v) => { setTopic(v); setOpen(null); }}
                    options={filters.topics.map((t) => [t.code, `${t.name} (${t.n})`])} />
                  <FilterBox label="All papers" value={paper} onChange={(v) => { setPaper(v); setOpen(null); }}
                    options={filters.papers.map((p) => [p.id, `${paperName(papers?.byCode.get(p.code), p.code, p.title)} (${p.n})`])} />
                </View>
              )}
              {revise}
            </View>
          }
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={error ? undefined :
            <Empty icon="checkmark-done-outline" title={nothing[0]} body={nothing[1]}
              action={filtered ? <Button title="Clear filters" kind="outline" onPress={() => { setTopic(''); setPaper(''); }} /> : undefined} />
          }
          ListFooterComponent={more ? <ActivityIndicator color={C.brand} style={{ marginVertical: 16 }} /> : undefined}
          renderItem={({ item: i, index }) => {
            const isOpen = open === i.question_id;
            return (
              <View style={joined(index === 0, index === items.length - 1)}>
                <MistakeRow i={i} tab={tab} paper={papers?.bySlug.get(i.paper_slug)} open={isOpen} first={index === 0}
                  onPress={() => setOpen(isOpen ? null : i.question_id)}
                  onMoved={() => { drop(i); setOpen(null); void loadFilters(); }}
                  // On the Saved list a removed one leaves the list.
                  onSaved={(_, saved) => { void loadFilters(); if (!saved && tab === 'saved') drop(i); else change(i, { saved }); }}
                  onNote={(_, note) => change(i, { note })} />
              </View>
            );
          }}
        />
      )}
    </View>
  );
}
