export type PaperType = 'objective' | 'descriptive' | 'skill_test';
export type PaperFocus = 'office' | 'technical' | 'general';
export type AccessLevel = 'free_sample' | 'free_quota' | 'premium';
export type PaperStatus = 'draft' | 'published' | 'hidden';

export type Organisation = {
  id: string;
  slug: string;
  name: string;
  ministry: string | null;
  category: string | null;
};

export type Paper = {
  id: string;
  code: string;
  slug: string;
  org_id: string;
  title: string;
  post: string;
  exam_year: number;
  exam_date_text: string | null;
  paper_type: PaperType;
  focus: PaperFocus;
  access: AccessLevel;
  language: string | null;
  has_answer_key: boolean;
  pdf_key: string | null;
  source_url: string | null;
  source_note: string | null;
  // Not readable by visitors (column not granted to anon/authenticated).
  // Pages use has_pdf; the file itself comes from /paper/<slug>/file.
  drive_url?: string | null;
  // True when a question paper file is stored (Drive or R2).
  has_pdf?: boolean;
  // Link to the solved/answer PDF. Not readable by visitors either.
  answer_drive_url?: string | null;
  // True when an answer / solution paper file is stored; shown from
  // /paper/<slug>/answer-paper.
  has_answer_pdf?: boolean;
  duration_min: number | null;
  question_count: number;
  status: PaperStatus;
  organisations?: Organisation | null;
};

export type Question = {
  id: string;
  paper_id: string;
  q_no: number;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string | null;
  option_d: string | null;
  correct: 'A' | 'B' | 'C' | 'D';
  explanation: string | null;
  topic_code: string | null;
  rule_code: string | null;
  similar_example: string | null;
  similar_answer: string | null;
  difficulty: 'Easy' | 'Medium' | 'Hard' | null;
  language: string | null;
  is_free: boolean;
};

export type Topic = {
  code: string;
  name: string;
  topic_group: string | null;
  description: string | null;
};

export type Rule = {
  code: string;
  name: string;
  citation: string;
  plain_statement: string | null;
  source_url: string | null;
  verified_on: string | null;
};

export const PAPER_TYPE_LABEL: Record<PaperType, string> = {
  objective: 'Objective',
  descriptive: 'Descriptive',
  skill_test: 'Skill test',
};

export const FOCUS_LABEL: Record<PaperFocus, string> = {
  office: 'Office and clerical',
  technical: 'Technical and domain',
  general: 'General (all posts)',
};
