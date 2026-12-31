import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { chapterInfo, chapterSizes, chapterTestTitle, isChapterCode } from '@/lib/chapters';
import PracticeRunner, { type TestQuestion } from './PracticeRunner';

export const metadata = { title: 'Practice test' };

export default async function PracticePage({
  params, searchParams,
}: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  // A practice test always needs an account, also during the trial run, so
  // every attempt is recorded against a user.
  if (!user) redirect(`/login?next=/paper/${slug}/practice`);

  const { data: paper } = await supabase
    .from('papers')
    .select('id,code,title,slug,paper_type,duration_min,access')
    .eq('slug', slug)
    .maybeSingle();

  if (!paper) notFound();

  const { data: canOpen } = await supabase.rpc('can_open_paper', { p_paper: paper.id });
  if (!canOpen) redirect(`/paper/${slug}`);

  // A chapter test is drawn when it starts: the chapter's own questions and the
  // exam questions of that chapter, the ones not answered yet first.
  if (isChapterCode(paper.code)) {
    const info = await chapterInfo(supabase, slug);
    const total = info ? info.own + info.exam : 0;
    if (total > 0) {
      const sizes = chapterSizes(total);
      const raw = (await searchParams).n;
      const asked = Number(Array.isArray(raw) ? raw[0] : raw);
      const count = sizes.includes(asked) ? asked : sizes[0];
      return (
        <PracticeRunner
          key={count}
          paperTitle={chapterTestTitle(paper.title)}
          chapter={{ slug, count, total, sizes }}
          plannedCount={count}
          minutes={count}
          questions={[]}
          backHref={`/paper/${slug}`}
          backLabel="Back to the chapter"
        />
      );
    }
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

  // A paper's own exam time (papers.duration_min) wins. A paper loaded without
  // one gets about a minute a question, rounded up to 5 minutes, never under 10,
  // so a long paper is never squeezed into a short fixed clock.
  const minutes = paper.duration_min ?? Math.max(10, Math.ceil(questions.length / 5) * 5);

  return (
    <PracticeRunner
      paperId={paper.id}
      paperTitle={paper.title}
      slug={slug}
      minutes={minutes}
      questions={questions}
    />
  );
}
