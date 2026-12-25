import type { SupabaseClient } from '@supabase/supabase-js';
import type { PausedRow } from '@/components/PausedRows';
import type { PausedTest } from '@/components/PausedTests';
import { testName } from './myTests';
import type { PaperItem } from './paperList';

/** The student's paused tests, named the way the lists name them. */
export async function loadPausedRows(db: SupabaseClient, papers: Map<string, PaperItem>): Promise<PausedRow[]> {
  const { data } = await db.rpc('my_paused_tests');
  return ((data ?? []) as PausedTest[]).map((t) => {
    const n = t.kind === 'revision' ? { box: 'Revise', title: t.title } : testName({
      paperSlug: t.paper_slug, paperTitle: t.title,
      topicTitle: t.topic_set ? t.title : null, customTitle: t.custom ? t.title : null,
    }, papers);
    return {
      kind: t.kind, id: t.id, mode: t.mode, answered: t.answered, total: t.total, seconds_left: t.seconds_left,
      box: n.box, title: n.title,
    };
  });
}
