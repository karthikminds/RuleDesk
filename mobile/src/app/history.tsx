import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { Button, Card, Empty, Loading, Tag, s } from '../components/ui';
import { supabase } from '../lib/supabase';
import { C } from '../lib/theme';

type Row = {
  id: string; submitted_at: string | null; score: number | null; total: number | null; attempted: number | null;
  seconds_taken: number | null; custom_title: string | null; mode: string | null;
  papers: { slug: string; title: string } | null; topic_sets: { slug: string; title: string } | null;
};

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function History() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useFocusEffect(useCallback(() => {
    supabase.from('attempts')
      .select('id,submitted_at,score,total,attempted,seconds_taken,custom_title,mode,papers(slug,title),topic_sets(slug,title)')
      .not('submitted_at', 'is', null)
      .order('submitted_at', { ascending: false }).limit(100)
      .then(({ data }) => setRows((data ?? []) as unknown as Row[]));
  }, []));

  if (!rows) return <Loading />;
  if (rows.length === 0) {
    return <Empty icon="stats-chart-outline" title="No finished tests yet" body="Take any paper or topic test and your score shows here." action={<Button title="Browse papers" onPress={() => router.navigate('/papers')} />} />;
  }
  return (
    <FlatList
      style={s.screen}
      data={rows}
      keyExtractor={(r) => r.id}
      contentContainerStyle={s.pad}
      renderItem={({ item: r }) => {
        const pct = r.total ? Math.round((100 * (r.score ?? 0)) / r.total) : 0;
        const title = r.papers?.title ?? r.topic_sets?.title ?? r.custom_title ?? 'Test';
        return (
          <Card style={{ marginBottom: 10 }} onPress={r.papers ? () => router.push(`/paper/${r.papers!.slug}`) : undefined}>
            <View style={[s.row, { alignItems: 'flex-start' }]}>
              <View style={{ flex: 1 }}>
                <Text style={[s.h3, { fontSize: 15 }]} numberOfLines={2}>{title}</Text>
                <Text style={[s.muted, { fontSize: 13, marginTop: 3 }]}>{when(r.submitted_at!)}</Text>
                <View style={[s.row, { gap: 6, marginTop: 6 }]}>
                  <Tag text={r.topic_sets ? 'Topic test' : r.custom_title ? 'Mock test' : 'Paper'} tone="muted" />
                  {r.mode === 'practice' ? <Tag text="Practice mode" tone="teal" /> : null}
                </View>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontSize: 20, fontWeight: '800', color: pct >= 60 ? C.ok : pct >= 40 ? C.warn : C.bad }}>{r.score ?? 0}/{r.total ?? 0}</Text>
                <Text style={s.muted}>{pct}%</Text>
              </View>
            </View>
          </Card>
        );
      }}
    />
  );
}
