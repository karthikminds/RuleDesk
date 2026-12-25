import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text } from 'react-native';
import { Group, PausedRow, TestRow } from '../components/StudyRows';
import { Button, Empty, Loading, Notice, s } from '../components/ui';
import { useAuth } from '../lib/auth';
import { readCache, writeCache } from '../lib/cache';
import { loadMyTests, loadPaused, pct, type MyTest, type PausedRowT } from '../lib/myTests';
import { C } from '../lib/theme';

const LIMIT = 100;
const STEP = 15;
type Saved = { tests: MyTest[]; paused: PausedRowT[] };

/** My tests: the paused ones, then every finished test in small rows. */
export default function History() {
  const { session } = useAuth();
  const uid = session?.user.id;
  const [tests, setTests] = useState<MyTest[] | null>(null);
  const [paused, setPaused] = useState<PausedRowT[]>([]);
  const [shown, setShown] = useState(STEP);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!uid) return;
    const key = `u:${uid}:history`;
    // The last copy at once, then the fresh one.
    const old = await readCache<Saved>(key);
    if (old) { setTests((t) => t ?? old.tests); setPaused((p) => (p.length ? p : old.paused)); }
    const [t, p] = await Promise.all([loadMyTests(uid, LIMIT), loadPaused()]);
    if (p) setPaused(p);
    if (!t) {
      setError('Could not load your tests. Check your internet and pull down to try again.');
      setTests((x) => x ?? []);
      return;
    }
    setError(null);
    setTests(t);
    writeCache(key, { tests: t, paused: p ?? [] } satisfies Saved);
  }, [uid]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (!session) {
    return <Empty icon="log-in-outline" title="Log in to see your tests" body="Your scores are saved to your account." action={<Button title="Log in" onPress={() => router.push('/login')} />} />;
  }
  if (!tests) return <Loading />;
  const n = tests.length;
  const right = pct(tests.reduce((t, x) => t + x.score, 0), tests.reduce((t, x) => t + x.attempted, 0));
  const strong = { fontWeight: '600', color: C.ink2 } as const;
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { paddingTop: 12, gap: 12 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} colors={[C.brand]} />}>
      {error ? <Notice text={error} /> : null}
      {n > 0 && (
        <Text style={s.muted}>
          {n === LIMIT ? 'Your last ' : ''}<Text style={strong}>{n}</Text> {n === 1 ? 'test' : 'tests'}, <Text style={strong}>{right}%</Text> right. Tap a test to see your answers.
        </Text>
      )}
      {paused.length > 0 && (
        <Group title="Paused tests">
          {paused.map((t) => <PausedRow key={t.id} t={t} onGone={() => setPaused((p) => p.filter((x) => x.id !== t.id))} />)}
        </Group>
      )}
      {n > 0 ? (
        <>
          <Group title="Finished tests">
            {tests.slice(0, shown).map((t) => <TestRow key={t.id} t={t} />)}
          </Group>
          {n > shown && <Button title={`Show ${Math.min(STEP, n - shown)} more`} kind="outline" onPress={() => setShown(shown + STEP)} />}
        </>
      ) : error ? null : (
        <Empty icon="stats-chart-outline" title="No finished tests yet" body="Take any paper or topic test and your score shows here." action={<Button title="Browse papers" onPress={() => router.navigate('/papers')} />} />
      )}
    </ScrollView>
  );
}
