export type PaperType = 'objective' | 'descriptive' | 'skill_test';

export type PaperRowT = {
  id: string;
  code: string;
  slug: string;
  title: string;
  post: string;
  exam_year: number;
  exam_date_text: string | null;
  paper_type: PaperType;
  question_count: number;
  duration_min: number | null;
  organisations?: { name: string; slug?: string } | null;
};

export const PAPER_TYPE_LABEL: Record<PaperType, string> = {
  objective: 'Objective',
  descriptive: 'Descriptive',
  skill_test: 'Skill test',
};

export type TestQuestion = {
  id: string;
  q_no: number;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string | null;
  option_d: string | null;
  topic_code: string | null;
  difficulty: string | null;
};

export type Graded = {
  question_id: string;
  q_no: number;
  chosen: string | null;
  correct: string;
  is_correct: boolean;
  explanation: string | null;
  rule_citation: string | null;
  rule_notes: string | null;
  similar_example: string | null;
  locked: boolean;
};

export type TopicSet = {
  code: string;
  slug: string;
  title: string;
  description: string | null;
  sort_order: number;
  topic_codes: string[] | null;
};

export type Chapter = {
  code: string;
  slug: string;
  title: string;
  question_count: number;
  topic_code: string | null;
  topic_name: string | null;
  topic_sort: number;
};

/** "RuleDesk Chapter Practice - Chapter 5: CCS (Leave) Rules" -> ["5", "CCS (Leave) Rules"]. */
export function chapterLabel(title: string): [string, string] {
  const m = title.match(/Chapter\s+(\d+)\s*:\s*(.+)$/);
  return m ? [m[1], m[2].trim()] : ['', title];
}

/** "RuleDesk Chapter Practice - Chapter 5: CCS (Leave) Rules" -> "Chapter 5: CCS (Leave) Rules", as chapter tests are named. */
export const chapterTitle = (title: string) => title.replace(/^.*?(Chapter \d+)/, '$1').slice(0, 120);
export const isChapterTitle = (title: string | null | undefined) => /^Chapter \d+\b/.test(title ?? '');
