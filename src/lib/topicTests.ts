import type { SupabaseClient } from '@supabase/supabase-js';

export type TopicSet = {
  code: string; slug: string; title: string;
  description: string | null; sort_order: number;
};

/** True when the topic-wise exams are live, or when an admin is looking (preview). */
export async function topicTestsVisible(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.rpc('topic_tests_visible');
  if (error) return false;
  return Boolean(data);
}

/** True only when the tab is switched on for everyone. */
export async function topicTestsLive(supabase: SupabaseClient): Promise<boolean> {
  const { data } = await supabase
    .from('app_settings').select('value').eq('key', 'topic_tests_live').maybeSingle();
  return (data?.value ?? '').toLowerCase() === 'true';
}

/** Published MCQs available to each topic set, keyed by set code. */
export async function topicSetCounts(supabase: SupabaseClient): Promise<Map<string, number>> {
  const { data } = await supabase.rpc('topic_set_counts');
  return new Map(((data ?? []) as { code: string; questions: number }[])
    .map((r) => [r.code, Number(r.questions)]));
}

export async function topicSettings(supabase: SupabaseClient) {
  const { data } = await supabase
    .from('app_settings').select('key,value')
    .in('key', ['topic_test_questions', 'topic_test_minutes']);
  const get = (k: string) => data?.find((r) => r.key === k)?.value;
  return {
    questions: Number(get('topic_test_questions') ?? 25) || 25,
    minutes: Number(get('topic_test_minutes') ?? 25) || 25,
  };
}
