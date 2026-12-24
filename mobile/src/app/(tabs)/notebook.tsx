import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { OptionList, RuleBox, SaveButton, setSaved } from '../../components/AnswerCard';
import { Button, Card, Chip, Empty, Icon, Notice, Tag, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { C } from '../../lib/theme';

type Item = {
  question_id: string; paper_title: string; paper_code: string; q_no: number; topic_name: string | null;
  question: string; option_a: string; option_b: string; option_c: string | null; option_d: string | null;
  chosen: string | null; correct: string; explanation: string | null; rule_citation: string | null;
  rule_notes: string | null; locked: boolean; times_wrong: number; learned: boolean; saved: boolean; note: string | null; total_count: number;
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
  useEffect(() => { if (params.tab === 'saved') setTab('saved'); }, [params.tab, params.at]);
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPage = useCallback(async (offset: number) => {
    const t = TABS.find((x) => x.key === tab)!;
    const { data, error: e } = await supabase.rpc('my_questions', { p_view: t.view, p_kind: t.kind, p_limit: PAGE, p_offset: offset });
    if (e) return null;
    return (data ?? []) as Item[];
  }, [tab]);

  const load = useCallback(async (quiet = false) => {
    if (!session) { setLoading(false); return; }
    if (!quiet) setLoading(true);
    const rows = await fetchPage(0);
    if (rows === null) {
      setError('Could not load your questions. Check your internet and pull down to try again.');
    } else {
      setError(null);
      setItems(rows);
      setTotal(Number(rows[0]?.total_count ?? 0));
    }
    setLoading(false);
  }, [fetchPage, session]);

  // Coming back to the same list refreshes it quietly instead of blanking it.
  const shown = useRef('');
  useFocusEffect(useCallback(() => {
    const key = `${session?.user.id ?? ''}|${tab}`;
    const quiet = shown.current === key;
    shown.current = key;
    void load(quiet);
  }, [load, tab, session]));

  async function loadMore() {
    if (more || loading || items.length >= total) return;
    setMore(true);
    const rows = await fetchPage(items.length);
    if (rows) setItems((x) => [...x, ...rows]);
    setMore(false);
  }

  async function markLearned(id: string, learned: boolean) {
    setBusy(id);
    const { error } = await supabase.rpc('mark_mistake_learned', { p_question: id, p_learned: learned });
    setBusy(null);
    if (!error) { setItems((x) => x.filter((i) => i.question_id !== id)); setTotal((n) => Math.max(0, n - 1)); }
    else Alert.alert('Could not save that', 'Please check your internet and try again.');
  }

  /** Save or remove a question. On the Saved list a removed one leaves the list. */
  async function toggleSaved(i: Item) {
    setBusy(i.question_id);
    const now = await setSaved(i.question_id, !i.saved);
    setBusy(null);
    if (now === null) return;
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

  return (
    <View style={s.screen}>
      <View style={{ backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 12 }}>
          {TABS.map((t) => <Chip key={t.key} label={t.label} on={tab === t.key} onPress={() => { setTab(t.key); setOpen(null); }} />)}
        </ScrollView>
      </View>
      {loading ? <ActivityIndicator size="large" color={C.brand} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.question_id}
          contentContainerStyle={s.pad}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(true); setRefreshing(false); }} colors={[C.brand]} />}
          ListHeaderComponent={error ? <Notice text={error} /> : tab === 'wrong' && total > 0 ? (
            <Card style={{ backgroundColor: C.brandSoft, borderColor: C.brandLine, marginBottom: 12 }}>
              <Text style={s.h3}>{total} {total === 1 ? 'question' : 'questions'} to revise</Text>
              <Text style={[s.muted, { marginTop: 4 }]}>Take a short test from your mistakes. Get one right and it leaves this list.</Text>
              <Button title="Start revision test" icon="refresh" style={{ marginTop: 10 }}
                onPress={() => router.push({ pathname: '/test', params: { kind: 'revision', mode: 'mistakes', count: String(Math.min(20, Math.max(5, total))) } })} />
            </Card>
          ) : tab === 'saved' && total >= 5 ? (
            <Button title="Take a test from my saved questions" icon="bookmark" kind="ghost" style={{ marginBottom: 12 }}
              onPress={() => router.push({ pathname: '/test', params: { kind: 'revision', mode: 'saved', count: String(Math.min(20, total)), title: 'Revision: saved questions' } })} />
          ) : undefined}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={error ? undefined :
            <Empty icon="checkmark-done-outline"
              title={tab === 'wrong' ? 'Nothing to revise' : tab === 'skipped' ? 'No skipped questions' : tab === 'saved' ? 'No saved questions yet' : 'Nothing marked as learned'}
              body={tab === 'wrong' ? 'Questions you get wrong in any test appear here.' : tab === 'saved' ? 'After a test, tap Save on a question to keep it here with your own note.' : undefined} />
          }
          ListFooterComponent={more ? <ActivityIndicator color={C.brand} style={{ marginVertical: 16 }} /> : undefined}
          renderItem={({ item: i }) => {
            const isOpen = open === i.question_id;
            return (
              <Card style={{ marginBottom: 10 }} onPress={() => { setOpen(isOpen ? null : i.question_id); setNote(i.note ?? ''); }}>
                <View style={[s.row, { flexWrap: 'wrap', gap: 6 }]}>
                  {i.topic_name ? <Tag text={i.topic_name} tone="review" /> : null}
                  <Tag text={i.paper_code === 'RD-HOLD' ? 'Being corrected' : `${i.paper_code} · Q${i.q_no}`} tone="muted" />
                  {i.times_wrong > 1 ? <Tag text={`Wrong ${i.times_wrong} times`} tone="bad" /> : null}
                </View>
                <Text style={[s.body, { marginTop: 8 }]} numberOfLines={isOpen ? undefined : 3}>{i.question}</Text>
                {!isOpen && i.note && tab === 'saved' ? <Text style={[s.muted, { marginTop: 6 }]} numberOfLines={2}>Note: {i.note}</Text> : null}
                {isOpen && (
                  <>
                    <OptionList q={i} correct={i.correct} chosen={i.chosen} />
                    <RuleBox r={{ ...i, similar_example: null }} />
                    <View style={{ marginTop: 12, flexDirection: 'row' }}><SaveButton on={i.saved} onPress={() => void toggleSaved(i)} /></View>
                    {tab === 'saved' && (
                      <View style={{ marginTop: 10 }}>
                        <TextInput value={note} onChangeText={setNote} multiline maxLength={2000} placeholder="Your own note" placeholderTextColor={C.muted}
                          accessibilityLabel="Your own note" style={[s.input, { minHeight: 72, fontSize: 15, textAlignVertical: 'top' }]} />
                        {note.trim() !== (i.note ?? '') && (
                          <Button title="Save note" busy={busy === i.question_id} style={{ marginTop: 8 }} onPress={() => void saveNote(i)} />
                        )}
                      </View>
                    )}
                    {(tab === 'wrong' || tab === 'learned') && (
                      <Button
                        title={tab === 'learned' ? 'Move back to revise' : 'I have learned this'}
                        kind="ghost" icon={tab === 'learned' ? 'arrow-undo' : 'checkmark'}
                        busy={busy === i.question_id} style={{ marginTop: 12 }}
                        onPress={() => markLearned(i.question_id, tab !== 'learned')}
                      />
                    )}
                  </>
                )}
                {!isOpen && <View style={[s.row, { marginTop: 6 }]}><Text style={{ color: C.brand, fontWeight: '600', fontSize: 13 }}>Show answer</Text><Icon name="chevron-down" size={14} color={C.brand} /></View>}
              </Card>
            );
          }}
        />
      )}
    </View>
  );
}
