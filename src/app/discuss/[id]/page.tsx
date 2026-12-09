import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import PostText from '@/components/PostText';
import {
  REPLY_COLUMNS, THREAD_COLUMNS, discussionTopics, discussionsLive, discussionsVisible, isUuid, timeAgo,
  type Reply, type Thread,
} from '@/lib/discuss';
import PostActions from '../PostActions';
import QuestionBox from '../QuestionBox';
import ReplyForm from './ReplyForm';

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id)) return { title: 'Discussion' };
  const supabase = await createClient();
  const { data } = await supabase.from('discussion_threads').select('title').eq('id', id).maybeSingle();
  return { title: data?.title ? `${data.title} · Discussion` : 'Discussion' };
}

function Byline({ name, team, at, status }: { name: string; team: boolean; at: string; status: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      <span className="font-semibold text-ink-2">{name}</span>
      {team && <span className="tag tag-brand">RuleDesk</span>}
      <span aria-hidden>·</span>
      <time dateTime={at}>{timeAgo(at)}</time>
      {status === 'hidden' && <span className="tag tag-bad">Hidden from visitors</span>}
      {status === 'deleted' && <span className="tag tag-muted">Deleted</span>}
    </p>
  );
}

export default async function DiscussionPage({ params }: Params) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  if (!(await discussionsVisible(supabase))) notFound();

  const [{ data: t }, { data: replyRows }, { data: { user } }, live, topics] = await Promise.all([
    supabase.from('discussion_threads').select(THREAD_COLUMNS).eq('id', id).maybeSingle(),
    supabase.from('discussion_replies').select(REPLY_COLUMNS).eq('thread_id', id)
      .neq('status', 'deleted').order('created_at').limit(500),
    supabase.auth.getUser(),
    discussionsLive(supabase),
    discussionTopics(supabase),
  ]);
  const thread = t as Thread | null;
  if (!thread || thread.status === 'deleted') notFound();
  const replies = (replyRows ?? []) as Reply[];

  let admin = false;
  if (user) {
    const { data: p } = await supabase.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
    admin = Boolean(p?.is_admin);
  }
  const loginHref = `/login?next=${encodeURIComponent(`/discuss/${id}`)}`;
  const topicTitle = topics.find((x) => x.code === thread.topic)?.title ?? 'General';

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      {!live && (
        <p className="mb-4 rounded-lg border border-brand-line bg-surface px-4 py-3 text-sm">
          Preview: only admins can see the discussion board.
        </p>
      )}
      <nav className="text-sm text-muted flex flex-wrap gap-2" aria-label="Breadcrumb">
        <Link href="/discuss" className="hover:text-brand">Discussion board</Link><span aria-hidden>›</span>
        <Link href={`/discuss?topic=${thread.topic}`} className="hover:text-brand">{topicTitle}</Link>
      </nav>

      <article className={`mt-3 card p-5 sm:p-6 ${thread.status !== 'visible' ? 'opacity-70' : ''}`}>
        <h1 className="text-xl sm:text-2xl leading-snug">{thread.title}</h1>
        <div className="mt-2">
          <Byline name={thread.author_name} team={thread.author_is_team} at={thread.created_at} status={thread.status} />
        </div>
        {thread.question_id && (
          <div className="mt-4"><QuestionBox supabase={supabase} questionId={thread.question_id} /></div>
        )}
        <PostText text={thread.body} className="mt-4 text-[0.95rem] leading-relaxed" />
        <div className="mt-4 border-t border-line pt-3">
          <PostActions kind="thread" id={thread.id} status={thread.status} mine={user?.id === thread.user_id}
            admin={admin} signedIn={Boolean(user)} loginHref={loginHref} afterDelete="/discuss" />
        </div>
      </article>

      <h2 className="mt-6 text-lg">
        {replies.length === 0 ? 'No replies yet' : `${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`}
      </h2>
      {replies.length > 0 && (
        <ol className="mt-3 space-y-3">
          {replies.map((r) => (
            <li key={r.id} id={`r-${r.id}`} className={`card p-4 sm:p-5 ${r.status !== 'visible' ? 'opacity-70' : ''}`}>
              <Byline name={r.author_name} team={r.author_is_team} at={r.created_at} status={r.status} />
              <PostText text={r.body} className="mt-2 text-[0.95rem] leading-relaxed" />
              <div className="mt-3">
                <PostActions kind="reply" id={r.id} status={r.status} mine={user?.id === r.user_id}
                  admin={admin} signedIn={Boolean(user)} loginHref={loginHref} />
              </div>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-5">
        {thread.status !== 'visible' ? (
          <p className="text-sm text-muted">This discussion is hidden, so it takes no new replies.</p>
        ) : user ? (
          <ReplyForm threadId={thread.id} />
        ) : (
          <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">Log in to reply or start your own discussion.</p>
            <Link href={loginHref} className="btn btn-primary btn-sm">Log in to reply</Link>
          </div>
        )}
      </div>
    </div>
  );
}
