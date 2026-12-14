import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Button, Card, Empty, Icon, Notice, Tag, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { C } from '../../lib/theme';

type Item = {
  question_id: string; paper_title: string; paper_code: string; q_no: number; topic_name: string | null;
  question: string; option_a: string; option_b: string; option_c: string | null; option_d: string | null;
  chosen: string | null; correct: string; explanation: string | null; rule_citation: string | null;
  locked: boolean; times_wrong: number; learned: boolean; total_count: number;
};

const TABS = [
  { key: 'wrong', view: 'open', kind: 'wrong', label: 'To revise' },
  { key: 'skipped', view: 'open', kind: 'skipped', label: 'Skipped' },
  { key: 'learned', view: 'learned', kind: 'all', label: 'Learned' },
] as const;
type TabKey = (typeof TABS)[number]['key'];
const PAGE = 20;

export default function Notebook() {
  const { session } = useAuth();
  const [tab, setTab] = useState<TabKey>('wrong');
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

  if (!session) {
    return <Empty icon="book-outline" title="Your mistakes, kept for revision" body="Log in, take a test, and every wrong answer lands here to revise." action={<Button title="Log in" onPress={() => router.push('/login')} />} />;
  }

  return (
    <View style={s.screen}>
      <View style={[s.row, { gap: 8, padding: 12, backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line }]}>
        {TABS.map((t) => (
          <Pressable key={t.key} onPress={() => setTab(t.key)}
            style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: tab === t.key ? C.brand : C.line, backgroundColor: tab === t.key ? C.brand : C.surface }}>
            <Text style={{ color: tab === t.key ? '#fff' : C.ink2, fontWeight: '600', fontSize: 13 }}>{t.label}</Text>
          </Pressable>
        ))}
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
          ) : undefined}
          ListEmptyComponent={error ? undefined :
            <Empty icon="checkmark-done-outline"
              title={tab === 'wrong' ? 'Nothing to revise' : tab === 'skipped' ? 'No skipped questions' : 'Nothing marked as learned'}
              body={tab === 'wrong' ? 'Questions you get wrong in any test appear here.' : undefined} />
          }
          ListFooterComponent={more ? <ActivityIndicator color={C.brand} style={{ marginVertical: 16 }} /> : undefined}
          renderItem={({ item: i }) => {
            const isOpen = open === i.question_id;
            const opts = ([['A', i.option_a], ['B', i.option_b], ['C', i.option_c], ['D', i.option_d]] as [string, string | null][]).filter(([, t]) => t);
            return (
              <Card style={{ marginBottom: 10 }} onPress={() => setOpen(isOpen ? null : i.question_id)}>
                <View style={[s.row, { flexWrap: 'wrap', gap: 6 }]}>
                  {i.topic_name ? <Tag text={i.topic_name} tone="review" /> : null}
                  <Tag text={`${i.paper_code} · Q${i.q_no}`} tone="muted" />
                  {i.times_wrong > 1 ? <Tag text={`Wrong ${i.times_wrong} times`} tone="bad" /> : null}
                </View>
                <Text style={[s.body, { marginTop: 8 }]} numberOfLines={isOpen ? undefined : 3}>{i.question}</Text>
                {isOpen && (
                  <>
                    {opts.map(([l, t]) => (
                      <View key={l} style={{ flexDirection: 'row', gap: 8, marginTop: 6, padding: 8, borderRadius: 8, backgroundColor: l === i.correct ? C.okSoft : l === i.chosen ? C.badSoft : 'transparent' }}>
                        <Text style={{ fontWeight: '800', color: l === i.correct ? C.ok : l === i.chosen ? C.bad : C.muted }}>{l}</Text>
                        <Text style={[s.body, { flex: 1, fontSize: 14 }]}>{t}</Text>
                      </View>
                    ))}
                    {i.explanation ? <Text style={[s.body, { marginTop: 10, fontSize: 14 }]}><Text style={{ fontWeight: '700' }}>Explanation: </Text>{i.explanation}</Text> : null}
                    {i.locked ? null : i.rule_citation ? <Text style={[s.body, { marginTop: 6, fontSize: 14 }]}><Text style={{ fontWeight: '700' }}>Rule position: </Text>{i.rule_citation}</Text> : null}
                    {tab !== 'skipped' && (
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
