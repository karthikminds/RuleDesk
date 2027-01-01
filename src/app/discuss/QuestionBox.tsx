import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { QuestionRef } from '@/lib/discuss';
import { questionText } from '@/lib/questionText';

type Q = { question: string; option_a: string | null; option_b: string | null; option_c: string | null; option_d: string | null };

/**
 * The question a discussion is about. The paper and question number always
 * show; the question and its options show when the reader may see them under
 * the usual paper access rules. The answer is never shown here.
 */
export default async function QuestionBox({ supabase, questionId }: { supabase: SupabaseClient; questionId: string }) {
  const [{ data: refs }, { data: q }] = await Promise.all([
    supabase.rpc('discussion_question_ref', { p_question: questionId }),
    supabase.from('questions').select('question,option_a,option_b,option_c,option_d').eq('id', questionId).maybeSingle(),
  ]);
  const ref = ((refs ?? []) as QuestionRef[])[0];
  if (!ref) return null;
  const question = q as Q | null;
  const options = question
    ? ([['A', question.option_a], ['B', question.option_b], ['C', question.option_c], ['D', question.option_d]] as const)
        .filter(([, t]) => t)
    : [];

  return (
    <div className="rounded-xl border border-brand-line bg-brand-soft/40 p-4 text-sm">
      <p className="text-xs font-semibold text-brand">
        About question {ref.q_no} of <span className="code">{ref.paper_code}</span>
      </p>
      {question && <p className="mt-2 font-medium whitespace-pre-line">{questionText(question.question)}</p>}
      {options.length > 0 && (
        <ol className="mt-2 grid gap-1 sm:grid-cols-2">
          {options.map(([l, t]) => <li key={l}><span className="font-semibold">{l}.</span> {t}</li>)}
        </ol>
      )}
      <Link href={`/paper/${ref.paper_slug}`} className="inline-block mt-2 text-brand font-semibold">
        {ref.paper_title} →
      </Link>
    </div>
  );
}
