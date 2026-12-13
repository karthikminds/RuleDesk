import type { SupabaseClient } from '@supabase/supabase-js';
import { rpcFlag } from './rpcFlag';

export type TopicSet = {
  code: string; slug: string; title: string;
  description: string | null; sort_order: number;
  topic_codes?: string[] | null;
};

/** True when the topic-wise exams are live, or when an admin is looking (preview). */
export async function topicTestsVisible(supabase: SupabaseClient): Promise<boolean> {
  return rpcFlag(supabase, 'topic_tests_visible');
}

type Config = { live: boolean; questions: number; minutes: number };

/** Live switch and test size, read through a function so visitors can see them too. */
async function topicConfig(supabase: SupabaseClient): Promise<Config> {
  const { data } = await supabase.rpc('topic_test_config');
  const row = (Array.isArray(data) ? data[0] : data) as Partial<Config> | null;
  return {
    live: Boolean(row?.live),
    questions: Number(row?.questions ?? 25) || 25,
    minutes: Number(row?.minutes ?? 25) || 25,
  };
}

/** True only when the tab is switched on for everyone. */
export async function topicTestsLive(supabase: SupabaseClient): Promise<boolean> {
  return (await topicConfig(supabase)).live;
}

/** Published MCQs available to each topic set, keyed by set code. */
export async function topicSetCounts(supabase: SupabaseClient): Promise<Map<string, number>> {
  const { data } = await supabase.rpc('topic_set_counts');
  return new Map(((data ?? []) as { code: string; questions: number }[])
    .map((r) => [r.code, Number(r.questions)]));
}

export async function topicSettings(supabase: SupabaseClient) {
  const { questions, minutes } = await topicConfig(supabase);
  return { questions, minutes };
}
