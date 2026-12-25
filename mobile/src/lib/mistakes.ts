import { knownPapers } from './myTests';
import { postLabel, type PaperItem } from './paperList';
import { supabase } from './supabase';

/** One question the student got wrong, skipped, cleared or saved. */
export type MistakeItem = {
  question_id: string; paper_slug: string; paper_title: string; paper_code: string; q_no: number; topic_name: string | null;
  question: string; option_a: string; option_b: string; option_c: string | null; option_d: string | null;
  chosen: string | null; correct: string; explanation: string | null; rule_citation: string | null;
  rule_notes: string | null; locked: boolean; times_wrong: number; last_answered: string; learned: boolean; saved: boolean; note: string | null; total_count: number;
};

export type MistakeFilters = {
  counts: { wrong: number; skipped: number; learned: number; saved: number };
  topics: { code: string; name: string; n: number }[];
  papers: { id: string; title: string; code: string; n: number }[];
};

export const MISTAKE_TABS = [
  { key: 'wrong', view: 'open', kind: 'wrong', label: 'To revise' },
  { key: 'skipped', view: 'open', kind: 'skipped', label: 'Skipped' },
  { key: 'learned', view: 'learned', kind: 'all', label: 'Learned' },
  { key: 'saved', view: 'saved', kind: 'all', label: 'Saved' },
] as const;
export type MistakeTab = (typeof MISTAKE_TABS)[number]['key'];
const byKey = (tab: MistakeTab) => MISTAKE_TABS.find((x) => x.key === tab)!;

/** One page of a list. Null when it can't be read. */
export async function loadMistakes(tab: MistakeTab, o: { topic?: string; paper?: string; limit: number; offset?: number }): Promise<MistakeItem[] | null> {
  const t = byKey(tab);
  const { data, error } = await supabase.rpc('my_questions', { p_view: t.view, p_kind: t.kind, p_topic: o.topic || null, p_paper: o.paper || null, p_limit: o.limit, p_offset: o.offset ?? 0 });
  return error ? null : (data ?? []) as MistakeItem[];
}

/** The counts on the tabs, and the topics and papers to choose from. */
export async function loadMistakeFilters(tab: MistakeTab): Promise<MistakeFilters | null> {
  const t = byKey(tab);
  const { data, error } = await supabase.rpc('my_question_filters', { p_view: t.view, p_kind: t.kind });
  return error || !data ? null : data as MistakeFilters;
}

/** The papers list, which gives the institution's name of every question. */
export const papersOf = (rows: MistakeItem[]) =>
  knownPapers((l) => { const all = new Set(l.map((x) => x.slug)); return rows.every((x) => all.has(x.paper_slug) || /^RD-(HOLD|MCQ-CH)/.test(x.paper_code)); });

/** "IIT Tirupati: Deputy Registrar 2024" */
export const paperName = (p: PaperItem | undefined, code: string, title: string) =>
  p ? `${p.org}: ${postLabel(p.post)} ${p.year}` : code === 'RD-HOLD' ? 'Being corrected' : title;
