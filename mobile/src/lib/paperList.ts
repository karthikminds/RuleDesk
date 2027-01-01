import { searchList, searchText } from './searchWords';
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

/** Where the whole list is kept on the phone, for the Papers tab and the search. */
export const PAPERS_KEY = 'papers:all';

/** 'CGL Tier 1 2026 Shift 01' -> 'CGL Tier 1, Shift 1' (the year has its own place). */
export const postLabel = (post: string) => post.replace(/ 20\d\d Shift 0?/, ', Shift ');

const TEXT = new WeakMap<PaperItem, string>();
function paperText(p: PaperItem): string {
  let t = TEXT.get(p);
  if (!t) TEXT.set(p, t = searchText(p.org, p.post, p.year, p.title, p.code, p.when, shortName(p.org)));
  return t;
}

/** Papers matching the words typed: with the words together if any paper has them so, else with every word. */
export const searchPapers = (list: PaperItem[], q: string): PaperItem[] => searchList(list, paperText, q).found;
/** The same, and the other papers that have every word, apart from each other. */
export const searchPapersMore = (list: PaperItem[], q: string) => searchList(list, paperText, q);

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
