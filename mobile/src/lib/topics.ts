import { rpcFlag, supabase } from './supabase';
import { readCache, writeCache } from './cache';
import { EXAM_MODELS } from './mockTests';
import { searchAny, searchText } from './searchWords';
import { fmt } from './theme';
import { chapterLabel, type Chapter, type TopicSet } from './types';

/** Topic tests, chapters and which of them are switched on, as kept on the phone. */
export type TopicsData = {
  visible: boolean; mocksOn: boolean; askedOn?: boolean; sets: TopicSet[]; counts: [string, number][];
  cfg: { questions: number; minutes: number }; chapters: Chapter[];
};
export const TOPICS_KEY = 'topics';
export const savedTopics = () => readCache<TopicsData>(TOPICS_KEY);

/** The latest lists, also kept on the phone. Null when they can't be read. */
export async function freshTopics(): Promise<TopicsData | null> {
  const [vis, mocks, asked, { data: setRows }, { data: c }, { data: conf }, { data: ch }] = await Promise.all([
    rpcFlag('topic_tests_visible'),
    rpcFlag('custom_tests_visible'),
    rpcFlag('most_asked_visible'),
    supabase.from('topic_sets').select('code,slug,title,description,sort_order,topic_codes').order('sort_order'),
    supabase.rpc('topic_set_counts'),
    supabase.rpc('topic_test_config'),
    supabase.rpc('concept_chapters'),
  ]);
  if (!setRows && !ch) return null;
  const row = (Array.isArray(conf) ? conf[0] : conf) as { questions?: number; minutes?: number } | null;
  const d: TopicsData = {
    visible: vis,
    mocksOn: mocks,
    askedOn: asked,
    sets: (setRows ?? []) as TopicSet[],
    counts: ((c ?? []) as { code: string; questions: number }[]).map((r) => [r.code, Number(r.questions)]),
    cfg: { questions: Number(row?.questions ?? 25) || 25, minutes: Number(row?.minutes ?? 25) || 25 },
    chapters: (ch ?? []) as Chapter[],
  };
  writeCache(TOPICS_KEY, d);
  return d;
}

/** A test found by its name: a topic test, a chapter or a mock test, and what opens it. */
export type TestItem = { key: string; kind: string; title: string; sub: string; params: Record<string, string> };

const qs = (n: number) => `${fmt(n)} ${n === 1 ? 'question' : 'questions'}`;

/** Topic tests, chapters and mock tests whose name, subject or posts have the words typed (src/lib/testSearch.ts on the site). */
export function findTests(d: TopicsData, q: string): TestItem[] {
  const counts = new Map(d.counts);
  const all: (TestItem & { text: string })[] = [];
  if (d.visible) {
    for (const t of d.sets) {
      const n = counts.get(t.code) ?? 0;
      if (n > 0) {
        all.push({
          key: t.code, kind: 'Topic test', title: t.title, sub: `${qs(n)} in the bank`, text: searchText(t.title, t.description ?? ''),
          params: { kind: 'topic', set: t.code, title: t.title },
        });
      }
    }
  }
  for (const c of d.chapters) {
    const [no, name] = chapterLabel(c.title);
    all.push({
      key: c.code, kind: no ? `Chapter ${no}` : 'Chapter', title: name, sub: qs(c.question_count), text: searchText(c.title, c.topic_name ?? ''),
      params: { kind: 'chapter', slug: c.slug },
    });
  }
  if (d.mocksOn) {
    for (const m of EXAM_MODELS) {
      all.push({
        key: m.code, kind: 'Mock test', title: m.title, sub: `For ${m.forPosts}`, text: searchText(m.title, m.forPosts),
        params: { kind: 'mock', model: m.code },
      });
    }
  }
  return searchAny(all, (e) => e.text, q);
}
