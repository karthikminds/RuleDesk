import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import PracticeRunner, { type TestQuestion } from './PracticeRunner';
import { isOpenAccess } from '@/lib/trial';

export const metadata = { title: 'Practice test' };

export default async function PracticePage({
  params,
}: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  // During the trial run a visitor may practise without an account; the test is
  // graded but not saved. Otherwise a test needs a signed-in user.
  const openAccess = await isOpenAccess(supabase);
  if (!user && !openAccess) redirect(`/login?next=/paper/${slug}/practice`);

  const { data: paper } = await supabase
    .from('papers')
    .select('id,title,slug,paper_type,duration_min,access')
    .eq('slug', slug)
    .maybeSingle();

  if (!paper) notFound();

  if (!openAccess) {
    const { data: canOpen } = await supabase.rpc('can_open_paper', { p_paper: paper.id });
    if (!canOpen) redirect(`/paper/${slug}`);
  }

  // `correct` is not granted to this role, so it cannot be requested here.
  const { data: rows } = await supabase
    .from('questions')
    .select('id,q_no,question,option_a,option_b,option_c,option_d,topic_code,difficulty')
    .eq('paper_id', paper.id)
    .order('q_no');

  const questions = (rows ?? []) as TestQuestion[];

  if (questions.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <h1 className="text-2xl font-bold">No questions yet</h1>
        <p className="text-muted mt-2">
          This paper has no questions loaded, so there is nothing to practise.
        </p>
        <Link href={`/paper/${slug}`} className="inline-block mt-4 text-brand font-semibold">
          ← Back to the paper
        </Link>
      </div>
    );
  }

  const { data: setting } = await supabase
    .from('app_settings').select('value').eq('key', 'practice_minutes_default').maybeSingle();

  const minutes = paper.duration_min ?? Number(setting?.value ?? 15);

  return (
    <PracticeRunner
      paperId={paper.id}
      paperTitle={paper.title}
      slug={slug}
      minutes={minutes}
      questions={questions}
      signedIn={Boolean(user)}
    />
  );
}
