import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { discussionTopics, discussionsVisible, isUuid } from '@/lib/discuss';
import QuestionBox from '../QuestionBox';
import NewThreadForm from './NewThreadForm';

export const metadata = { title: 'Start a discussion' };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function NewDiscussionPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  if (!(await discussionsVisible(supabase))) notFound();

  const question = isUuid(one(sp.q)) ? one(sp.q)! : null;
  const topicParam = (one(sp.topic) ?? '').toUpperCase();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const back = question ? `/discuss/new?q=${question}` : topicParam ? `/discuss/new?topic=${topicParam}` : '/discuss/new';
    redirect(`/login?next=${encodeURIComponent(back)}`);
  }

  const topics = await discussionTopics(supabase);
  const initialTopic = question ? '' : topics.some((t) => t.code === topicParam) ? topicParam : 'GENERAL';

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Link href={question ? `/discuss?q=${question}` : '/discuss'} className="text-sm text-brand font-semibold">
        ← Discussion board
      </Link>
      <h1 className="mt-3 text-2xl sm:text-3xl">Start a discussion</h1>
      {question && <div className="mt-4"><QuestionBox supabase={supabase} questionId={question} /></div>}
      <NewThreadForm topics={topics} initialTopic={initialTopic} questionId={question} />
    </div>
  );
}
