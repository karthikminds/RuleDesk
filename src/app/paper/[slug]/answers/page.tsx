import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Model answers' };

/**
 * A descriptive paper answers in prose, so there is nothing to grade and no
 * practice runner. This is a reading view.
 *
 * Every field comes from `descriptive_paper()`. The answer columns are not
 * granted to `anon` or `authenticated`, so they cannot be selected from the
 * table directly — the function is the only route, and it nulls them and sets
 * `locked` for a reader without access.
 */
type Answer = {
  id: string;
  q_no: number;
  sub_part: string;
  q_label: string;
  question: string;
  marks: number | null;
  word_limit: number | null;
  topic_code: string | null;
  topic_name: string | null;
  core_thesis: string | null;
  model_answer: string | null;
  rule_citation: string | null;
  rule_notes: string | null;
  locked: boolean;
};

function Notes({ notes }: { notes: string }) {
  const items = notes
    .split('\n')
    .map((n) => n.replace(/^[*•]\s*/, '').trim())
    .filter(Boolean);
  if (items.length === 0) return null;
  return (
    <ul className="mt-2 list-disc pl-5 text-sm text-muted space-y-0.5">
      {items.map((n, i) => <li key={i}>{n}</li>)}
    </ul>
  );
}

export default async function AnswersPage({
  params,
}: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();

  // Model answers need an account, so every reader is counted on /admin.
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/paper/${slug}/answers`);

  const { data: paper } = await supabase
    .from('papers')
    .select('id,title,slug,code,post,exam_year,exam_date_text,paper_type')
    .eq('slug', slug)
    .maybeSingle();

  if (!paper) notFound();

  const { data, error } = await supabase.rpc('descriptive_paper', {
    p_paper: paper.id,
  });

  // The function raises when the paper is not published, which is also what a
  // signed-out visitor hitting a draft paper sees.
  if (error) redirect(`/paper/${slug}`);

  const answers = (data ?? []) as Answer[];

  if (answers.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <h1 className="text-2xl font-bold">No model answers yet</h1>
        <p className="text-muted mt-2">
          This paper has no written answers loaded.
        </p>
        <Link href={`/paper/${slug}`} className="inline-block mt-4 text-brand font-semibold">
          ← Back to the paper
        </Link>
      </div>
    );
  }

  const totalMarks = answers.reduce((sum, a) => sum + (a.marks ?? 0), 0);
  const lockedCount = answers.filter((a) => a.locked).length;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href={`/paper/${slug}`} className="text-sm text-brand font-semibold">
        ← Back to the paper
      </Link>

      <h1 className="mt-3 text-2xl font-bold">{paper.title}</h1>
      <p className="text-muted mt-1">
        Model answers · {answers.length} question{answers.length === 1 ? '' : 's'}
        {totalMarks > 0 && <> · {totalMarks} marks</>}
      </p>

      {lockedCount > 0 && (
        <div className="mt-5 bg-surface border border-line rounded-2xl p-5">
          <span className="rounded-md bg-warn/15 text-warn px-2 py-0.5 text-xs font-bold">
            RuleDesk Pass
          </span>
          <h2 className="font-bold mt-2">
            {lockedCount} of {answers.length} answers need the Pass
          </h2>
          <p className="text-muted text-sm mt-1">
            The questions and mark allocation are free to read. The model answers
            and rule positions are part of the Pass.
          </p>
          <Link href="/pass" className="inline-block mt-3 rounded-xl bg-brand text-white font-semibold px-5 py-2.5">
            See plans
          </Link>
        </div>
      )}

      <ol className="mt-6 space-y-5">
        {answers.map((a) => (
          <li key={a.id} className="bg-surface border border-line rounded-2xl p-5">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-bold">{a.q_label}</span>
              {a.marks !== null && (
                <span className="text-xs font-semibold rounded-md bg-bg border border-line px-2 py-0.5">
                  {a.marks} marks
                </span>
              )}
              {a.word_limit !== null && (
                <span className="text-xs text-muted">~{a.word_limit} words</span>
              )}
              {a.topic_name && (
                <span className="text-xs text-muted">· {a.topic_name}</span>
              )}
            </div>

            <p className="mt-2 font-medium">{a.question}</p>

            {a.locked ? (
              <p className="mt-3 text-sm text-muted">
                The model answer and rule position for this question are part of
                the Pass.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {a.core_thesis && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
                      Core thesis
                    </h3>
                    <p className="mt-1 text-sm">{a.core_thesis}</p>
                  </div>
                )}
                {a.model_answer && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
                      Model answer
                    </h3>
                    <p className="mt-1 whitespace-pre-line">{a.model_answer}</p>
                  </div>
                )}
                {a.rule_citation && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
                      Rule position
                    </h3>
                    <p className="mt-1 text-sm">{a.rule_citation}</p>
                  </div>
                )}
                {a.rule_notes && <Notes notes={a.rule_notes} />}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
