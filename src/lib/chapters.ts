import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Chapter practice papers (RD-MCQ-CH01, CH02, ...) live on the Concepts page,
 * grouped by concept, and are kept out of the question papers library.
 */
export const CHAPTER_CODE_LIKE = 'RD-MCQ-CH%';

export const isChapterCode = (code: string) => code.startsWith(CHAPTER_CODE_LIKE.replace('%', ''));

/** A chapter's own questions, and the questions on it that came in the exam papers. */
export type ChapterInfo = { own: number; exam: number };

export async function chapterInfo(db: SupabaseClient, slug: string): Promise<ChapterInfo | null> {
  const { data, error } = await db.rpc('chapter_info', { p_slug: slug });
  if (error || !data) return null;
  return { own: Number(data.own) || 0, exam: Number(data.exam) || 0 };
}

/** Test lengths offered for a chapter: 25, 50, 100, then all of it, or 200 when that is too long for one sitting. */
export function chapterSizes(total: number): number[] {
  return [25, 50, 100].filter((n) => n < total).concat(total <= 300 ? total : 200);
}

/** "RuleDesk Chapter Practice - Chapter 5: CCS (Leave) Rules" -> "Chapter 5: CCS (Leave) Rules", the name start_chapter_test saves. */
export const chapterTestTitle = (title: string) => title.replace(/^.*?(Chapter \d+)/, '$1').slice(0, 120);

export type Chapter = {
  code: string; slug: string; title: string;
  /** Its own questions and the exam questions of the chapter together. */
  question_count: number;
  topic_code: string | null; topic_name: string | null; topic_sort: number;
};

/** Chapters that share one concept (a chapter's concept is the topic most of its questions carry). */
export type ChapterGroup = {
  name: string; topic_code: string | null; chapters: Chapter[]; questions: number;
};

/** "RuleDesk Chapter Practice - Chapter 5: CCS (Leave) Rules" -> ["5", "CCS (Leave) Rules"]. */
export function chapterLabel(title: string): [string, string] {
  const m = title.match(/Chapter\s+(\d+)\s*:\s*(.+)$/);
  return m ? [m[1], m[2].trim()] : ['', title];
}
