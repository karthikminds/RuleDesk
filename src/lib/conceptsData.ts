import type { SupabaseClient } from '@supabase/supabase-js';
import type { Chapter } from './chapters';
import { anonClient, publicCached } from './publicCache';
import type { TopicSet } from './topicTests';

/** Topic tests and chapters, as the Topics page and the search show them. */
export type ConceptsData = {
  chapters: Chapter[]; sets: TopicSet[]; counts: [string, number][];
  live: boolean; questions: number; minutes: number;
};

async function loadConcepts(db: SupabaseClient, strict: boolean): Promise<ConceptsData> {
  const check = <T,>(r: { data: unknown; error: unknown }, empty: T): T => {
    if (r.error && strict) throw r.error;
    return r.error ? empty : (r.data as T | null) ?? empty;
  };
  const [chapters, sets, counts, config] = await Promise.all([
    db.rpc('concept_chapters').then((r) => check<Chapter[]>(r, [])),
    db.from('topic_sets').select('code,slug,title,description,sort_order,topic_codes').order('sort_order')
      .then((r) => check<TopicSet[]>(r, [])),
    db.rpc('topic_set_counts').then((r) => check<{ code: string; questions: number }[]>(r, [])),
    db.rpc('topic_test_config').then((r) => check<unknown>(r, null)),
  ]);
  const row = (Array.isArray(config) ? config[0] : config) as { live?: boolean; questions?: number; minutes?: number } | null;
  return {
    chapters, sets,
    counts: counts.map((c) => [c.code, Number(c.questions)] as [string, number]),
    live: Boolean(row?.live),
    questions: Number(row?.questions ?? 25) || 25,
    minutes: Number(row?.minutes ?? 25) || 25,
  };
}

/** The same for every visitor, so it comes from a copy kept for a minute (see publicCache). */
export const conceptsData = (db: SupabaseClient): Promise<ConceptsData> =>
  publicCached('concepts', () => loadConcepts(anonClient(), true)).catch(() => loadConcepts(db, false));
