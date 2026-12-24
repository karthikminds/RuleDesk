import { shortName } from './shortName';
import { CHAPTER_CODE_LIKE, supabase } from './supabase';
import type { PaperType } from './types';

/** One question paper as the lists show it (the website's list has the same fields). */
export type PaperItem = {
  code: string; slug: string; title: string; post: string;
  year: number; when: string; type: PaperType; focus: string;
  questions: number; minutes: number; org: string; orgSlug: string;
};

type Row = {
  code: string; slug: string; title: string | null; post: string | null; exam_year: number;
  exam_date_text: string | null; paper_type: PaperType; focus: string;
  question_count: number | null; duration_min: number | null;
  organisations: { name: string; slug: string } | null;
};

const STEP = 1000;

/**
 * Every published paper, organisations mixed together as on the website, so
 * the SSC CGL shifts don't fill the first screens. Null when it can't be read.
 */
export async function loadPapers(): Promise<PaperItem[] | null> {
  const rows: Row[] = [];
  for (let from = 0; ; from += STEP) {
    const { data, error } = await supabase.from('papers')
      .select('code,slug,title,post,exam_year,exam_date_text,paper_type,focus,question_count,duration_min,organisations(name,slug)')
      .eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE)
      .order('mix_order', { ascending: true, nullsFirst: false }).order('code', { ascending: false })
      .range(from, from + STEP - 1);
    if (error) return null;
    rows.push(...((data ?? []) as unknown as Row[]));
    if ((data ?? []).length < STEP) break;
  }
  return rows.map((r) => ({
    code: r.code, slug: r.slug, title: r.title ?? '', post: r.post || r.title || r.code,
    year: r.exam_year, when: r.exam_date_text ?? '', type: r.paper_type, focus: r.focus,
    questions: r.question_count ?? 0, minutes: r.duration_min ?? 0,
    org: r.organisations?.name ?? '', orgSlug: r.organisations?.slug ?? '',
  }));
}

/** 'CGL Tier 1 2026 Shift 01' -> 'CGL Tier 1, Shift 1' (the year has its own place). */
export const postLabel = (post: string) => post.replace(/ 20\d\d Shift 0?/, ', Shift ');

/** Papers matching the words typed: the whole phrase if any paper has it, else every word. */
export function searchPapers(list: PaperItem[], q: string): PaperItem[] {
  const phrase = q.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!phrase) return list;
  const text = new Map(list.map((p) => [p,
    `${p.org} ${p.post} ${p.year} ${p.title} ${p.code} ${p.when} ${shortName(p.org)}`.toLowerCase()]));
  const exact = list.filter((p) => text.get(p)!.includes(phrase));
  if (exact.length > 0) return exact;
  const words = phrase.split(/[\s,]+/).filter(Boolean);
  return list.filter((p) => words.every((w) => text.get(p)!.includes(w)));
}

export type PaperGroup = { label: string; papers: PaperItem[] };

/** The name shared by all shifts or sets of one exam. */
const examName = (post: string) => post.replace(/(?: 20\d\d)? Shift \d+$/, '').replace(/\s*\(Set [A-Z]\)$/, '').replace(/\s*-$/, '');

/** One entry per exam: the shifts and sets of the same exam are kept together. */
export function groupPapers(list: PaperItem[]): PaperGroup[] {
  const groups = new Map<string, PaperGroup>();
  for (const p of list) {
    const label = examName(p.post);
    const key = [p.orgSlug, label, p.year, p.type].join('|');
    const g = groups.get(key);
    if (g) g.papers.push(p);
    else groups.set(key, { label, papers: [p] });
  }
  return [...groups.values()];
}
