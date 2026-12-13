/**
 * Chapter practice papers (RD-MCQ-CH01, CH02, ...) live on the Concepts page,
 * grouped by concept, and are kept out of the question papers library.
 */
export const CHAPTER_CODE_LIKE = 'RD-MCQ-CH%';

export type Chapter = {
  code: string; slug: string; title: string; question_count: number;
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
