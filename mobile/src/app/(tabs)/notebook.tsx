import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { OptionList, RuleBox, SaveButton, setSaved } from '../../components/AnswerCard';
import { FilterBox } from '../../components/NeatList';
import { StudyRow, Under, joined, r } from '../../components/StudyRows';
import { Button, Chip, Empty, Notice, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { knownPapers, shortDate } from '../../lib/myTests';
import { postLabel, type PaperItem } from '../../lib/paperList';
import { shortName } from '../../lib/shortName';
import { supabase } from '../../lib/supabase';
import { C } from '../../lib/theme';

type Item = {
  question_id: string; paper_slug: string; paper_title: string; paper_code: string; q_no: number; topic_name: string | null;
  question: string; option_a: string; option_b: string; option_c: string | null; option_d: string | null;
  chosen: string | null; correct: string; explanation: string | null; rule_citation: string | null;
  rule_notes: string | null; locked: boolean; times_wrong: number; last_answered: string; learned: boolean; saved: boolean; note: string | null; total_count: number;
};

type Filters = {
  counts: { wrong: number; skipped: number; learned: number; saved: number };
  topics: { code: string; name: string; n: number }[];
  papers: { id: string; title: string; code: string; n: number }[];
};

const TABS = [
  { key: 'wrong', view: 'open', kind: 'wrong', label: 'To revise' },
  { key: 'skipped', view: 'open', kind: 'skipped', label: 'Skipped' },
  { key: 'learned', view: 'learned', kind: 'all', label: 'Learned' },
  { key: 'saved', view: 'saved', kind: 'all', label: 'Saved' },
] as const;
type TabKey = (typeof TABS)[number]['key'];
const PAGE = 20;

export default function Notebook() {
  const { session } = useAuth();
  const params = useLocalSearchParams<{ tab?: string; at?: string }>();
  const [tab, setTab] = useState<TabKey>('wrong');
  const [note, setNote] = useState('');
  const [topic, setTopic] = useState('');
  const [paper, setPaper] = useState('');
  const [filters, setFilters] = useState<Filters | null>(null);
  const [papers, setPapers] = useState<{ bySlug: Map<string, PaperItem>; byCode: Map<string, PaperItem> } | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => { if (params.tab === 'saved') { setTab('saved'); setTopic(''); setPaper(''); setOpen(null); } }, [params.tab, params.at]);

  const fetchPage = useCallback(async (offset: number) => {
    const t = TABS.find((x) => x.key === tab)!;
    const { data, error: e } = await supabase.rpc('my_questions', { p_view: t.view, p_kind: t.kind, p_topic: topic || null, p_paper: paper || null, p_limit: PAGE, p_offset: offset });
    if (e) return null;
    return (data ?? []) as Item[];
  }, [tab, topic, paper]);

  // Which list is on screen: who, tab, topic and paper.
  const shown = useRef('');

  /** The counts on the tabs, and the topics and papers to choose from. */
  const loadFilters = useCallback(async () => {
    const t = TABS.find((x) => x.key === tab)!;
    const now = shown.current;
    const { data, error: e } = await supabase.rpc('my_question_filters', { p_view: t.view, p_kind: t.kind });
    if (!e && data && now === shown.current) setFilters(data as Filters);
  }, [tab]);

  const load = useCallback(async (quiet = false) => {
    if (!session) { setLoading(false); return; }
    if (!quiet) setLoading(true);
    const now = shown.current; // another tab or filter may be pressed before this one arrives
    const [rows] = await Promise.all([fetchPage(0), loadFilters()]);
    // The institution's name of every question comes from the papers list.
    if (rows) {
      const list = await knownPapers((l) => { const all = new Set(l.map((x) => x.slug)); return rows.every((x) => all.has(x.paper_slug) || /^RD-(HOLD|MCQ-CH)/.test(x.paper_code)); });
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

  async function markLearned(id: string, learned: boolean) {
    setBusy(id);
    const { error } = await supabase.rpc('mark_mistake_learned', { p_question: id, p_learned: learned });
    setBusy(null);
    if (!error) { setItems((x) => x.filter((i) => i.question_id !== id)); setTotal((n) => Math.max(0, n - 1)); setOpen(null); void loadFilters(); }
    else Alert.alert('Could not save that', 'Please check your internet and try again.');
  }

  /** Save or remove a question. On the Saved list a removed one leaves the list. */
  async function toggleSaved(i: Item) {
    setBusy(i.question_id);
    const now = await setSaved(i.question_id, !i.saved);
    setBusy(null);
    if (now === null) return;
    void loadFilters();
    if (!now && tab === 'saved') {
      setItems((x) => x.filter((y) => y.question_id !== i.question_id));
      setTotal((n) => Math.max(0, n - 1));
    } else setItems((x) => x.map((y) => (y.question_id === i.question_id ? { ...y, saved: now } : y)));
  }

  async function saveNote(i: Item) {
    const text = note.trim();
    setBusy(i.question_id);
    const ok = await setSaved(i.question_id, true, text);
    setBusy(null);
    if (ok) setItems((x) => x.map((y) => (y.question_id === i.question_id ? { ...y, note: text || null } : y)));
  }

  if (!session) {
    return <Empty icon="book-outline" title="Your mistakes, kept for revision" body="Log in, take a test, and every wrong answer lands here to revise." action={<Button title="Log in" onPress={() => router.push('/login')} />} />;
  }

  const filtered = Boolean(topic || paper);
  const pickTab = (key: TabKey) => { setTab(key); setTopic(''); setPaper(''); setOpen(null); };
  const paperName = (code: string, title: string) => {
    const p = papers?.byCode.get(code);
    return p ? `${p.org}: ${postLabel(p.post)} ${p.year}` : code === 'RD-HOLD' ? 'Being corrected' : title;
  };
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
          {TABS.map((t) => <Chip key={t.key} label={filters ? `${t.label} ${filters.counts[t.key]}` : t.label} on={tab === t.key} onPress={() => pickTab(t.key)} />)}
        </ScrollView>
      </View>
      {loading ? <ActivityIndicator size="large" color={C.brand} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={items}
          extraData={[open, busy, note, papers]}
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
                    options={filters.papers.map((p) => [p.id, `${paperName(p.code, p.title)} (${p.n})`])} />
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
            const p = papers?.bySlug.get(i.paper_slug);
            const held = i.paper_code === 'RD-HOLD';
            const times = i.times_wrong > 1 ? `Wrong ${i.times_wrong} times` : '';
            const state = tab === 'learned' ? (i.learned ? 'Marked learned' : 'Got it right later') : times;
            return (
              <View style={joined(index === 0, index === items.length - 1)}>
                <StudyRow box={p ? shortName(p.org) : /^RD-MCQ-CH/.test(i.paper_code) ? 'Chapter' : held ? 'Held' : 'Paper'}
                  title={i.question.replace(/\s+/g, ' ')} light first={index === 0} open={isOpen} label={i.question}
                  sub={[tab === 'wrong' ? times : '', i.topic_name].filter(Boolean).join(', ')}
                  end={<Text style={r.end}>{shortDate(i.last_answered)}</Text>}
                  onPress={() => { setOpen(isOpen ? null : i.question_id); setNote(i.note ?? ''); }} />
                {isOpen && (
                  <Under>
                    <Text style={r.meta}>{[i.topic_name, state, `Last seen ${shortDate(i.last_answered)}`].filter(Boolean).join(', ')}</Text>
                    <Text style={r.question}>{i.question}</Text>
                    <OptionList q={i} correct={i.correct} chosen={i.chosen} words />
                    <RuleBox r={{ ...i, similar_example: null }} />
                    {held ? <Text style={[r.meta, { marginTop: 10 }]}>This question is being corrected</Text> : (
                      <Pressable disabled={!p} onPress={() => router.push(`/paper/${i.paper_slug}`)} accessibilityRole={p ? 'link' : 'text'} hitSlop={6} style={{ marginTop: 10 }}>
                        <Text style={{ fontSize: 12.5, lineHeight: 18, fontWeight: '500', color: p ? C.brand : C.muted }}>{paperName(i.paper_code, i.paper_title)}, Q{i.q_no}</Text>
                      </Pressable>
                    )}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16, marginTop: 12 }}>
                      {(tab === 'wrong' || tab === 'skipped' || (tab === 'learned' && i.learned)) && (
                        <Button title={tab === 'learned' ? 'Move back to revise' : 'Mark as learned'} kind="ghost" icon={tab === 'learned' ? 'arrow-undo' : 'checkmark'}
                          busy={busy === i.question_id} style={{ minHeight: 44 }} onPress={() => void markLearned(i.question_id, tab !== 'learned')} />
                      )}
                      <SaveButton on={i.saved} onPress={() => void toggleSaved(i)} />
                    </View>
                    {tab === 'saved' && (
                      <View style={{ marginTop: 10 }}>
                        <TextInput value={note} onChangeText={setNote} multiline maxLength={2000} placeholder="Your own note" placeholderTextColor={C.muted}
                          accessibilityLabel="Your own note" style={[s.input, { minHeight: 72, fontSize: 15, textAlignVertical: 'top' }]} />
                        {note.trim() !== (i.note ?? '') && (
                          <Button title="Save note" busy={busy === i.question_id} style={{ marginTop: 8 }} onPress={() => void saveNote(i)} />
                        )}
                      </View>
                    )}
                  </Under>
                )}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}
