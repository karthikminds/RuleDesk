import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { topicSetCounts, topicSettings, topicTestsVisible } from '@/lib/topicTests';
import PracticeRunner from '@/app/paper/[slug]/practice/PracticeRunner';

export const metadata = { title: 'Topic-wise exam' };

export default async function TopicTestPage({
  params,
}: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/topic-tests/${slug}`);

  if (!(await topicTestsVisible(supabase))) notFound();

  const { data: set } = await supabase
    .from('topic_sets').select('code,slug,title').eq('slug', slug).maybeSingle();
  if (!set) notFound();

  const [counts, settings] = await Promise.all([topicSetCounts(supabase), topicSettings(supabase)]);
  const available = counts.get(set.code) ?? 0;

  if (available === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <h1 className="text-2xl sm:text-3xl">No questions yet</h1>
        <p className="text-muted mt-2">
          There are no published questions on this topic yet, so there is nothing to practise.
        </p>
        <Link href="/concepts#topic-tests" className="inline-block mt-4 text-brand font-semibold">
          ← All topics
        </Link>
      </div>
    );
  }

  return (
    <PracticeRunner
      paperTitle={set.title}
      topicSet={set.code}
      plannedCount={Math.min(settings.questions, available)}
      minutes={settings.minutes}
      questions={[]}
      backHref="/concepts#topic-tests"
      backLabel="All topics"
    />
  );
}
