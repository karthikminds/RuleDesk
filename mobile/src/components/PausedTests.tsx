import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { isDailyTitle } from '../lib/dailyQuiz';
import { isMostAskedTitle } from '../lib/mostAsked';
import { supabase } from '../lib/supabase';
import { C } from '../lib/theme';
import { isChapterTitle } from '../lib/types';
import { Card, Icon, SectionTitle, s } from './ui';

export type PausedTest = {
  kind: 'attempt' | 'revision'; id: string; title: string; mode: 'exam' | 'practice';
  seconds_left: number | null; limit_seconds: number | null;
  answered: number; total: number;
  paper_slug: string | null; topic_set: string | null; custom: boolean;
  revision_mode: string | null; updated_at: string;
};

/** Which paused tests a test's start card should offer. */
export type PausedMatch = { paperSlug: string } | { topicSet: string } | { mock: true } | { chapter: string } | { daily: string } | { asked: string } | { revision: true };

function matches(t: PausedTest, m?: PausedMatch) {
  if (!m) return true;
  if ('paperSlug' in m) return t.paper_slug === m.paperSlug;
  if ('topicSet' in m) return t.topic_set === m.topicSet;
  if ('mock' in m) return t.custom && !isChapterTitle(t.title) && !isDailyTitle(t.title) && !isMostAskedTitle(t.title);
  if ('chapter' in m) return t.custom && t.title === m.chapter;
  if ('daily' in m) return t.custom && t.title === m.daily;
  if ('asked' in m) return t.custom && t.title === m.asked;
  return t.kind === 'revision';
}

const timeLeft = (sec: number) => {
  const m = Math.floor(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m left` : `${m}m ${String(sec % 60).padStart(2, '0')}s left`;
};

export const openPaused = (t: Pick<PausedTest, 'kind' | 'id'>, replace = false) => {
  const to = { pathname: '/test' as const, params: { resume: t.kind, id: t.id } };
  if (replace) router.replace(to); else router.push(to);
};

/**
 * The student's paused tests with Resume and Discard. Reloads each time its
 * screen comes into view, and shows nothing when there are none.
 */
export function PausedTests({ match, title = 'Paused tests', replace = false }: {
  match?: PausedMatch; title?: string; replace?: boolean;
}) {
  const { session } = useAuth();
  const [rows, setRows] = useState<PausedTest[]>([]);
  const matchKey = JSON.stringify(match ?? null);

  useFocusEffect(useCallback(() => {
    if (!session) { setRows([]); return; }
    const m = JSON.parse(matchKey) as PausedMatch | null;
    let live = true;
    supabase.rpc('my_paused_tests').then(({ data, error }) => {
      if (live && !error) setRows(((data ?? []) as PausedTest[]).filter((t) => matches(t, m ?? undefined)));
    });
    return () => { live = false; };
  }, [session, matchKey]));

  function discard(t: PausedTest) {
    Alert.alert('Discard this paused test?', `"${t.title}" and your answers in it will not be kept.`, [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Discard', style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('discard_paused_test', { p_kind: t.kind, p_id: t.id });
          if (error) { Alert.alert('Could not discard', 'Please check your internet and try again.'); return; }
          setRows((r) => r.filter((x) => x.id !== t.id));
        },
      },
    ]);
  }

  if (rows.length === 0) return null;

  return (
    <View>
      <SectionTitle title={title} />
      <View style={{ gap: 8 }}>
        {rows.map((t) => (
          <Card key={t.id} onPress={() => openPaused(t, replace)}>
            <View style={[s.row, { gap: 12 }]}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.warnSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="pause" size={20} color={C.warn} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.h3, { fontSize: 15 }]} numberOfLines={2}>{t.title}</Text>
                <Text style={[s.muted, { fontSize: 13, marginTop: 2 }]}>
                  {t.mode === 'practice' ? 'Practice' : 'Exam'} · {t.answered} of {t.total} answered
                  {t.mode === 'exam' && t.seconds_left != null && !isDailyTitle(t.title) ? ` · ${timeLeft(t.seconds_left)}` : ''}
                </Text>
              </View>
            </View>
            <View style={[s.row, { marginTop: 12, gap: 10 }]}>
              <View style={[s.row, { flex: 1, justifyContent: 'center', gap: 6, backgroundColor: C.brand, paddingVertical: 10, borderRadius: 999 }]}>
                <Icon name="play" size={15} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '700' }}>Resume</Text>
              </View>
              <Pressable onPress={() => discard(t)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Discard this paused test"
                style={[s.row, { gap: 6, paddingHorizontal: 12, paddingVertical: 10 }]}>
                <Icon name="trash-outline" size={17} color={C.muted} />
                <Text style={{ color: C.muted, fontWeight: '600' }}>Discard</Text>
              </Pressable>
            </View>
          </Card>
        ))}
      </View>
    </View>
  );
}
