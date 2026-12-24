import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Chip, Empty, Loading, Notice, SectionTitle, s } from '../components/ui';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { C, fmt } from '../lib/theme';

type Topic = { code: string; name: string; answered: number; correct: number; skipped: number; last_at: string | null };
type Week = { week: string; answered: number; correct: number };
type Progress = {
  topics: Topic[]; weeks: Week[];
  totals: { answered: number; correct: number; skipped: number; questions_seen: number };
};
type Streak = { streak: number; best_streak: number };
type Sort = 'most' | 'weak' | 'recent';

const pct = (a: number, b: number) => (b > 0 ? Math.round((100 * a) / b) : 0);
const tone = (p: number) => (p >= 60 ? C.ok : p >= 40 ? C.warn : C.bad);
const day = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};
const BAR = 110;

export default function ProgressScreen() {
  const { session, ready } = useAuth();
  const insets = useSafeAreaInsets();
  const uid = session?.user.id;
  const [data, setData] = useState<Progress | null>(null);
  const [streak, setStreak] = useState<Streak | null>(null);
  const [error, setError] = useState(false);
  const [sort, setSort] = useState<Sort>('most');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!uid) return;
    const [p, d] = await Promise.all([supabase.rpc('my_progress'), supabase.rpc('my_dashboard')]);
    setError(Boolean(p.error));
    if (!p.error) setData(p.data as Progress);
    if (!d.error) setStreak(d.data as Streak);
  }, [uid]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (!ready) return <Loading />;
  if (!session) {
    return <Empty icon="trending-up-outline" title="Log in to see your progress" body="Your scores and topics are saved to your account." action={<Button title="Log in" onPress={() => router.push('/login')} />} />;
  }
  if (!data) {
    return error
      ? <Empty icon="cloud-offline-outline" title="Could not load your progress" body="Check your internet and try again." action={<Button title="Try again" onPress={() => void load()} />} />
      : <Loading />;
  }
  if (data.totals.answered === 0) {
    return <Empty icon="trending-up-outline" title="Nothing to show yet" body="Answer a few questions and your progress shows here." action={<Button title="Browse topics" onPress={() => router.navigate('/topics')} />} />;
  }

  const topics = [...data.topics];
  if (sort === 'weak') topics.sort((a, b) => pct(a.correct, a.answered) - pct(b.correct, b.answered) || b.answered - a.answered);
  if (sort === 'recent') topics.sort((a, b) => Date.parse(b.last_at ?? '1970-01-01') - Date.parse(a.last_at ?? '1970-01-01'));
  const top = Math.max(1, ...data.weeks.map((w) => w.answered));
  const tiles: [string, string][] = [
    ['Answered', fmt(data.totals.answered)],
    ['Accuracy', `${pct(data.totals.correct, data.totals.answered)}%`],
    ['Streak', `${streak?.streak ?? 0} ${streak?.streak === 1 ? 'day' : 'days'}`],
    ['Best streak', `${streak?.best_streak ?? 0} ${streak?.best_streak === 1 ? 'day' : 'days'}`],
  ];

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={[s.pad, { paddingBottom: insets.bottom + 24 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} colors={[C.brand]} />}
    >
      {error ? <View style={{ marginBottom: 12 }}><Notice text="Could not refresh. Showing the last copy." tone="warn" /></View> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {tiles.map(([k, v]) => (
          <Card key={k} style={{ width: '47%', flexGrow: 1, padding: 14 }}>
            <Text style={[s.muted, { fontSize: 13 }]}>{k}</Text>
            <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink, marginTop: 2 }}>{v}</Text>
          </Card>
        ))}
      </View>

      <SectionTitle title="Questions answered each week" />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: BAR + 18 }}>
          {data.weeks.map((w) => (
            <View key={w.week} accessible accessibilityLabel={`Week of ${day(w.week)}: ${w.answered} answered, ${w.correct} right`} style={{ flex: 1, alignItems: 'center' }}>
              <Text numberOfLines={1} style={{ fontSize: 10, color: C.muted, marginBottom: 2 }}>{w.answered > 0 ? w.answered : ''}</Text>
              <View style={{ alignSelf: 'stretch', height: w.answered > 0 ? Math.max(4, Math.round((BAR * w.answered) / top)) : 2, backgroundColor: w.answered > 0 ? C.brand : C.line, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
            </View>
          ))}
        </View>
        <View style={[s.row, { justifyContent: 'space-between', marginTop: 6 }]}>
          <Text style={[s.muted, { fontSize: 12 }]}>{data.weeks[0] ? day(data.weeks[0].week) : ''}</Text>
          <Text style={[s.muted, { fontSize: 12 }]}>This week</Text>
        </View>
      </Card>

      <SectionTitle title="By topic" />
      <View style={[s.row, { flexWrap: 'wrap', marginBottom: 10 }]}>
        <Chip label="Most practised" on={sort === 'most'} onPress={() => setSort('most')} />
        <Chip label="Weakest first" on={sort === 'weak'} onPress={() => setSort('weak')} />
        <Chip label="Recent" on={sort === 'recent'} onPress={() => setSort('recent')} />
      </View>
      {topics.map((t) => {
        const p = pct(t.correct, t.answered);
        return (
          <Card key={t.code} style={{ marginBottom: 10 }}>
            <View style={[s.row, { alignItems: 'flex-start' }]}>
              <Text style={[s.h3, { flex: 1, fontSize: 15 }]}>{t.name}</Text>
              <Text style={{ fontWeight: '800', fontSize: 16, color: t.answered ? tone(p) : C.muted }}>{t.answered ? `${p}%` : 'Skipped'}</Text>
            </View>
            <View style={{ height: 6, backgroundColor: C.mutedSoft, borderRadius: 3, marginTop: 8, overflow: 'hidden' }}>
              <View style={{ height: 6, width: `${p}%`, backgroundColor: tone(p), borderRadius: 3 }} />
            </View>
            <View style={[s.row, { marginTop: 8, justifyContent: 'space-between' }]}>
              <Text style={[s.muted, { fontSize: 13, flex: 1 }]}>{fmt(t.correct)} right of {fmt(t.answered)} answered</Text>
              <Text accessibilityRole="button" suppressHighlighting style={{ color: C.brand, fontWeight: '700', paddingVertical: 4 }}
                onPress={() => router.push({ pathname: '/test', params: { kind: 'revision', mode: 'weak', topic: t.code, count: '20', title: `Practise: ${t.name}` } })}>
                Practise
              </Text>
            </View>
          </Card>
        );
      })}
    </ScrollView>
  );
}
