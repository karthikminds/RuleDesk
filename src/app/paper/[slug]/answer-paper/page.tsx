import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isOpenAccess } from '@/lib/trial';
import { driveConfigured } from '@/lib/drive';
import ViewerLoader from '../view/ViewerLoader';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from('papers').select('title').eq('slug', slug).maybeSingle();
  return { title: data?.title ? `${data.title} (answer paper)` : 'Answer paper', robots: { index: false } };
}

/**
 * The answer / solution paper, shown page by page inside RuleDesk, view only.
 * Same rules as the question paper: signed-in visitors only, and only those
 * who may read the paper; anyone else goes back to the paper page.
 */
export default async function AnswerPaperPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/paper/${slug}/answer-paper`);

  const { data: paper } = await supabase
    .from('papers')
    .select('id,code,slug,title,post,access,has_answer_pdf,organisations(name)')
    .eq('slug', slug)
    .maybeSingle();
  if (!paper) notFound();

  const [{ data: opened }, { data: premium }, openAccess] = await Promise.all([
    supabase.from('paper_views').select('paper_id').eq('paper_id', paper.id).maybeSingle(),
    supabase.rpc('is_premium'),
    isOpenAccess(supabase),
  ]);
  const canRead = openAccess || Boolean(premium) || Boolean(opened) || paper.access === 'free_sample';
  if (!canRead || !paper.has_answer_pdf || !driveConfigured()) redirect(`/paper/${slug}`);

  const org = (paper.organisations as unknown as { name: string } | null)?.name;

  return (
    <div className="mx-auto max-w-5xl px-3 sm:px-4 pt-4 pb-10">
      <div className="flex items-center gap-3 flex-wrap">
        <Link href={`/paper/${slug}`} className="btn btn-ghost btn-sm">← Back to paper</Link>
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg leading-tight">{paper.title || paper.post}</h1>
          <p className="text-xs sm:text-sm text-muted">
            {org}{org && ' · '}<span className="code">{paper.code}</span> · Reference answer / solution paper
          </p>
        </div>
      </div>
      <ViewerLoader src={`/paper/${slug}/answer-paper/file`} label="answer paper" />
    </div>
  );
}
