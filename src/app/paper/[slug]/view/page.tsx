import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isOpenAccess } from '@/lib/trial';
import { driveConfigured } from '@/lib/drive';
import ShareButtons from '@/components/ShareButtons';
import { paperShareText } from '@/lib/paperShare';
import type { PaperType } from '@/lib/types';
import ViewerLoader from './ViewerLoader';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from('papers').select('title').eq('slug', slug).maybeSingle();
  return { title: data?.title ? `${data.title} (question paper)` : 'Question paper', robots: { index: false } };
}

/**
 * The question paper itself, shown page by page inside RuleDesk.
 * Signed-in visitors only; beyond that, who may open it is the same as on the
 * paper page, and anyone else goes back there.
 */
export default async function PaperViewPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();

  // Question papers are for signed-in visitors only, even during the trial.
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/paper/${slug}/view`);

  const { data: paper } = await supabase
    .from('papers')
    .select('id,code,slug,title,post,access,has_pdf,status,paper_type,organisations(name)')
    .eq('slug', slug)
    .maybeSingle();
  if (!paper) notFound();

  const [{ data: opened }, { data: premium }, openAccess] = await Promise.all([
    supabase.from('paper_views').select('paper_id').eq('paper_id', paper.id).maybeSingle(),
    supabase.rpc('is_premium'),
    isOpenAccess(supabase),
  ]);
  const canRead = openAccess || Boolean(premium) || Boolean(opened) || paper.access === 'free_sample';
  if (!canRead || !paper.has_pdf || !driveConfigured()) redirect(`/paper/${slug}`);

  const org = (paper.organisations as unknown as { name: string } | null)?.name;

  return (
    <div className="mx-auto max-w-5xl px-3 sm:px-4 pt-4 pb-10">
      <div className="flex items-center gap-3 flex-wrap">
        <Link href={`/paper/${slug}`} className="btn btn-ghost btn-sm">← Back to paper</Link>
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg leading-tight">{paper.title || paper.post}</h1>
          <p className="text-xs sm:text-sm text-muted">
            {org}{org && ' · '}<span className="code">{paper.code}</span> · Reference question paper
          </p>
        </div>
        {/* Shares the paper's own page, which opens without a log in. */}
        {paper.status === 'published' && (
          <div className="sm:ml-auto">
            <ShareButtons
              title={paper.title || paper.post}
              text={paperShareText({ title: paper.title || paper.post, paper_type: paper.paper_type as PaperType, count: 0 })}
              path={`/paper/${slug}`}
              apps
            />
          </div>
        )}
      </div>
      <ViewerLoader src={`/paper/${slug}/file`} />
    </div>
  );
}
