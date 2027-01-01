import type { SupabaseClient } from '@supabase/supabase-js';

/** One question as search_questions() returns it (db/20270101_master_search.sql). */
export type QuestionHit = {
  question_id: string; q_no: number; paper_code: string; paper_slug: string; chapter: boolean;
  org: string | null; post: string; year: number; question: string;
  correct: string | null; correct_text: string | null; options: (string | null)[] | null;
  explanation: string | null; topic_name: string | null;
  rule: string | null; notes: string | null; similar: string | null; locked: boolean;
  /** False when only its options, explanation or rule have the words. */
  in_question: boolean;
};

export type WrittenHit = {
  question_id: string; paper_code: string; paper_slug: string; org: string | null; post: string; year: number;
  q_label: string | null; question: string; marks: number | null; topic_name: string | null;
  /** The words are in the model answer, not in the question. */
  in_answer: boolean;
};

export type Found<T> = { total: number; /** Nothing has the whole words; these begin with them. */ loose: boolean; rows: T[] };

/** One page of the questions with the words typed, and how many there are in all. Null when it can't be read. */
async function find<T>(db: SupabaseClient, kind: 'mcq' | 'written', q: string, limit: number, offset: number): Promise<Found<T> | null> {
  const read = () => db.rpc('search_questions', { p_query: q, p_kind: kind, p_limit: limit, p_offset: offset });
  let { data, error } = await read();
  // The first search after a quiet hour can run out of time while the index is read from disk; the second finds it in memory.
  if (error) ({ data, error } = await read());
  if (error || !data) {
    console.error('search:', error?.message);
    return null;
  }
  return data as Found<T>;
}

export const findQuestions = (db: SupabaseClient, q: string, limit: number, offset = 0) => find<QuestionHit>(db, 'mcq', q, limit, offset);
export const findWritten = (db: SupabaseClient, q: string, limit: number, offset = 0) => find<WrittenHit>(db, 'written', q, limit, offset);
