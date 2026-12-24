import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { Button, Card, Empty, Loading, Notice, SectionTitle, Tag, s } from '../components/ui';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { C } from '../lib/theme';
import { PausedTests } from '../components/PausedTests';
import { isChapterTitle } from '../lib/types';

type Attempt = {
  id: string; submitted_at: string; score: number | null; total: number | null;
  custom_title: string | null; mode: string | null;
  papers: { slug: string; title: string } | null; topic_sets: { slug: string; title: string } | null;
};
type Revision = { id: string; submitted_at: string; score: number | null; total: number | null; mode: string; test_mode: string | null };
type Row = {
  id: string; at: string; score: number; total: number; title: string;
  kind: 'Paper' | 'Topic test' | 'Mock test' | 'Chapter' | 'Revision'; practice: boolean; slug: string | null;
};

const REVISION_TITLE: Record<string, string> = {
  mistakes: 'Revision: my mistakes', weak: 'Revision: weak topics', mixed: 'Revision: mixed', saved: 'Revision: saved questions',
};

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function History() {
  const { session } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!session) { setRows([]); return; }
    const uid = session.user.id;
    // Always filter to this account: the admin account can read everyone's attempts.
    const [a, r] = await Promise.all([
      supabase.from('attempts')
        .select('id,submitted_at,score,total,custom_title,mode,papers(slug,title),topic_sets(slug,title)')
        .eq('user_id', uid).not('submitted_at', 'is', null)
        .order('submitted_at', { ascending: false }).limit(100),
      supabase.from('revision_sessions')
        .select('id,submitted_at,score,total,mode,test_mode')
        .eq('user_id', uid).not('submitted_at', 'is', null).neq('mode', 'daily')
        .order('submitted_at', { ascending: false }).limit(100),
    ]);
    if (a.error || r.error) {
      setError('Could not load your tests. Check your internet and pull down to try again.');
      setRows((old) => old ?? []);
      return;
    }
    setError(null);
    const list: Row[] = [
      ...((a.data ?? []) as unknown as Attempt[]).map((x): Row => ({
        id: x.id, at: x.submitted_at, score: x.score ?? 0, total: x.total ?? 0,
        title: x.papers?.title ?? x.topic_sets?.title ?? x.custom_title ?? 'Test',
        kind: x.topic_sets ? 'Topic test' : isChapterTitle(x.custom_title) ? 'Chapter' : x.custom_title ? 'Mock test' : 'Paper',
        practice: x.mode === 'practice', slug: x.papers?.slug ?? null,
      })),
      ...((r.data ?? []) as Revision[]).map((x): Row => ({
        id: x.id, at: x.submitted_at, score: x.score ?? 0, total: x.total ?? 0,
        title: REVISION_TITLE[x.mode] ?? 'Revision test', kind: 'Revision', practice: x.test_mode === 'practice', slug: null,
      })),
    ].sort((p, q) => Date.parse(q.at) - Date.parse(p.at)).slice(0, 100);
    setRows(list);
  }, [session]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (!session) {
    return <Empty icon="log-in-outline" title="Log in to see your tests" body="Your scores are saved to your account." action={<Button title="Log in" onPress={() => router.push('/login')} />} />;
  }
  if (!rows) return <Loading />;
  return (
    <FlatList
      style={s.screen}
      data={rows}
      keyExtractor={(r) => `${r.kind}-${r.id}`}
      contentContainerStyle={s.pad}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} colors={[C.brand]} />}
      ListHeaderComponent={
        <>
          {error ? <Notice text={error} /> : null}
          <PausedTests />
          {rows.length > 0 ? (
            <>
              <SectionTitle title="Finished tests" />
              <Text style={[s.muted, { marginTop: -4, marginBottom: 10 }]}>Tap a test to see your answers and the right ones.</Text>
            </>
          ) : null}
        </>
      }
      ListEmptyComponent={error ? undefined : (
        <Empty icon="stats-chart-outline" title="No finished tests yet" body="Take any paper or topic test and your score shows here." action={<Button title="Browse papers" onPress={() => router.navigate('/papers')} />} />
      )}
      renderItem={({ item: r }) => {
        const pct = r.total ? Math.round((100 * r.score) / r.total) : 0;
        return (
          <Card style={{ marginBottom: 10 }} onPress={() => router.push({
            pathname: '/review',
            params: { kind: r.kind === 'Revision' ? 'revision' : 'attempt', id: r.id, title: r.title, when: when(r.at), ...(r.slug ? { slug: r.slug } : {}) },
          })}>
            <View style={[s.row, { alignItems: 'flex-start' }]}>
              <View style={{ flex: 1 }}>
                <Text style={[s.h3, { fontSize: 15 }]} numberOfLines={2}>{r.title}</Text>
                <Text style={[s.muted, { fontSize: 13, marginTop: 3 }]}>{when(r.at)}</Text>
                <View style={[s.row, { gap: 6, marginTop: 6 }]}>
                  <Tag text={r.kind} tone="muted" />
                  {r.practice ? <Tag text="Practice mode" tone="teal" /> : null}
                </View>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontSize: 20, fontWeight: '800', color: pct >= 60 ? C.ok : pct >= 40 ? C.warn : C.bad }}>{r.score}/{r.total}</Text>
                <Text style={s.muted}>{pct}%</Text>
              </View>
            </View>
          </Card>
        );
      }}
    />
  );
}
