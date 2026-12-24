import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ResultList, type ReviewItem } from '../components/AnswerCard';
import { Button, Empty, Loading } from '../components/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';

/** A test from My tests, opened again with your answers. The database only ever returns your own. */
export default function Review() {
  const p = useLocalSearchParams<{ kind?: string; id?: string; title?: string; when?: string; slug?: string }>();
  const { session, ready } = useAuth();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const uid = session?.user.id;

  const load = useCallback(async () => {
    if (!uid || !p.id) return;
    setError(null);
    const { data, error: e } = await supabase.rpc('test_review', { p_kind: p.kind === 'revision' ? 'revision' : 'attempt', p_id: p.id });
    if (e) {
      setError(e.message.includes('TEST_NOT_FOUND') ? 'This test could not be found in your account.'
        : 'Could not load this test. Check your internet and try again.');
      return;
    }
    setItems((data ?? []) as ReviewItem[]);
  }, [uid, p.kind, p.id]);
  useEffect(() => { void load(); }, [load]);

  if (!ready) return <Loading />;
  if (!session) {
    return <Empty icon="log-in-outline" title="Log in to see your tests" action={<Button title="Log in" onPress={() => router.push('/login')} />} />;
  }
  if (error) return <Empty icon="cloud-offline-outline" title={error} action={<Button title="Try again" onPress={() => void load()} />} />;
  if (!items) return <Loading />;
  if (items.length === 0) {
    return <Empty title="No answers were kept for this test" body="Tests you take from now on can be opened again here." />;
  }
  return (
    <>
      <Stack.Screen options={{ title: 'Your answers' }} />
      <ResultList
        title={[p.title, p.when].filter(Boolean).join('\n')}
        items={items}
        bottom={insets.bottom + 24}
        action={p.slug ? <Button title="Open this paper" kind="ghost" onPress={() => router.push(`/paper/${p.slug}`)} /> : undefined}
      />
    </>
  );
}
