import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OptionList, RuleBox, SaveButton, setSaved, type ReviewItem } from '../components/AnswerCard';
import { StudyRow, Under, joined, r } from '../components/StudyRows';
import { Button, Chip, Empty, Loading, s } from '../components/ui';
import { useAuth } from '../lib/auth';
import { pct, scoreColor } from '../lib/myTests';
import { questionText } from '../lib/questionText';
import { supabase } from '../lib/supabase';
import { C, F } from '../lib/theme';

const SHOW = [['', 'All'], ['right', 'Right'], ['wrong', 'Wrong'], ['skipped', 'Skipped']] as const;
type Show = (typeof SHOW)[number][0];
const END = { right: ['Right', C.ok], wrong: ['Wrong', C.bad], skipped: ['Skipped', C.muted] } as const;
const result = (q: ReviewItem) => (q.is_correct ? 'right' : q.chosen ? 'wrong' : 'skipped');

/** A test from My tests, opened again with your answers. The database only ever returns your own. */
export default function Review() {
  const p = useLocalSearchParams<{ kind?: string; id?: string; title?: string; line?: string; slug?: string }>();
  const { session, ready } = useAuth();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [saved, setSavedIds] = useState<Set<string>>(new Set());
  const [show, setShow] = useState<Show>('');
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const uid = session?.user.id;

  const load = useCallback(async () => {
    if (!uid || !p.id) return;
    setError(null);
    const [{ data, error: e }, { data: kept }] = await Promise.all([
      supabase.rpc('test_review', { p_kind: p.kind === 'revision' ? 'revision' : 'attempt', p_id: p.id }),
      supabase.from('saved_questions').select('question_id').eq('user_id', uid).limit(1000),
    ]);
    if (e) {
      setError(e.message.includes('TEST_NOT_FOUND') ? 'This test could not be found in your account.'
        : 'Could not load this test. Check your internet and try again.');
      return;
    }
    if (kept) setSavedIds(new Set(kept.map((x) => x.question_id as string)));
    setItems((data ?? []) as ReviewItem[]);
  }, [uid, p.kind, p.id]);
  useEffect(() => { void load(); }, [load]);

  async function toggleSaved(id: string) {
    const now = await setSaved(id, !saved.has(id));
    if (now === null) return;
    setSavedIds((old) => { const n = new Set(old); if (now) n.add(id); else n.delete(id); return n; });
  }

  if (!ready) return <Loading />;
  if (!session) {
    return <Empty icon="log-in-outline" title="Log in to see your tests" action={<Button title="Log in" onPress={() => router.push('/login')} />} />;
  }
  if (error) return <Empty icon="cloud-offline-outline" title={error} action={<Button title="Try again" onPress={() => void load()} />} />;
  if (!items) return <Loading />;
  if (items.length === 0) {
    return <Empty title="No answers were kept for this test" body="Tests you take from now on can be opened again here." />;
  }
  const count = (k: Show) => (k ? items.filter((q) => result(q) === k).length : items.length);
  const list = show ? items.filter((q) => result(q) === show) : items;
  const right = count('right');
  const score = pct(right, items.length);
  return (
    <>
      <Stack.Screen options={{ title: 'Your answers' }} />
      <FlatList
        style={s.screen}
        data={list}
        extraData={[open, saved]}
        keyExtractor={(q) => q.question_id}
        initialNumToRender={20}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <>
            <View style={{ backgroundColor: C.brandSoft, borderBottomWidth: 1, borderBottomColor: C.line, paddingHorizontal: 16, paddingVertical: 12 }}>
              <Text style={{ fontFamily: F.semi, fontSize: 20, lineHeight: 26, color: C.ink }}>{p.title ?? 'Test'}</Text>
              {p.line ? <Text style={[s.muted, { fontSize: 13.5 }]}>{p.line}</Text> : null}
              <Text style={{ marginTop: 4, fontSize: 15, fontWeight: '600', color: scoreColor(score) }}>{right} of {items.length} right, {score}%</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
              {SHOW.map(([k, label]) => <Chip key={k} label={`${label} ${count(k)}`} on={show === k} onPress={() => { setShow(k); setOpen(null); }} />)}
            </ScrollView>
          </>
        }
        ListEmptyComponent={<Text style={[s.muted, { textAlign: 'center', marginTop: 12 }]}>None in this test.</Text>}
        ListFooterComponent={p.slug ? <Button title="Open this paper" kind="outline" style={{ marginHorizontal: 16, marginTop: 14 }} onPress={() => router.push(`/paper/${p.slug}`)} /> : undefined}
        renderItem={({ item: q, index }) => {
          const [end, color] = END[result(q)];
          const isOpen = open === q.question_id;
          return (
            <View style={[{ marginHorizontal: 16 }, joined(index === 0, index === list.length - 1)]}>
              <StudyRow box={`Q${q.q_no}`} title={q.question.replace(/\s+/g, ' ')} light first={index === 0} open={isOpen}
                label={`Question ${q.q_no}, ${end}. ${q.question}`}
                end={<Text style={[r.end, { color, fontWeight: '600' }]}>{end}</Text>} onPress={() => setOpen(isOpen ? null : q.question_id)} />
              {isOpen && (
                <Under>
                  <Text style={r.question}>{questionText(q.question)}</Text>
                  <OptionList q={q} correct={q.correct} chosen={q.chosen} words />
                  <RuleBox r={q} />
                  <View style={{ marginTop: 12, flexDirection: 'row' }}><SaveButton on={saved.has(q.question_id)} onPress={() => void toggleSaved(q.question_id)} /></View>
                </Under>
              )}
            </View>
          );
        }}
      />
    </>
  );
}
