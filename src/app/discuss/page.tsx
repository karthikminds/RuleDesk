import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Icon from '@/components/Icon';
import {
  THREAD_COLUMNS, discussionTopics, discussionsLive, discussionsVisible, isUuid, timeAgo, type Thread,
} from '@/lib/discuss';
import QuestionBox from './QuestionBox';

export const metadata = {
  title: 'Discussion Desk',
  description: 'Ask about a question or a rule and discuss it with other candidates preparing for central government recruitment exams.',
};

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const PAGE_SIZE = 20;

export default async function DiscussPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  if (!(await discussionsVisible(supabase))) notFound();

  const topic = (one(sp.topic) ?? '').toUpperCase();
  const question = isUuid(one(sp.q)) ? one(sp.q)! : null;
  const text = (one(sp.s) ?? '').trim().slice(0, 100);
  const page = Math.max(1, Number(one(sp.page)) || 1);

  // Only signed-in candidates may read the board (the database enforces this too).
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const back = new URLSearchParams();
    if (topic) back.set('topic', topic);
    if (question) back.set('q', question);
    if (text) back.set('s', text);
    const qs = back.toString();
    redirect(`/login?next=${encodeURIComponent(qs ? `/discuss?${qs}` : '/discuss')}`);
  }

  let query = supabase.from('discussion_threads').select(THREAD_COLUMNS, { count: 'exact' })
    .neq('status', 'deleted')
    .order('last_activity_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (topic) query = query.eq('topic', topic);
  if (question) query = query.eq('question_id', question);
  if (text) {
    // Characters that mean something to the filter syntax become spaces.
    const like = `"%${text.replace(/[%_,()\\"*]/g, ' ').trim()}%"`;
    query = query.or(`title.ilike.${like},body.ilike.${like}`);
  }

  const [{ data, count }, topics, live] = await Promise.all([
    query, discussionTopics(supabase), discussionsLive(supabase),
  ]);
  const threads = (data ?? []) as Thread[];
  const topicTitle = new Map(topics.map((t) => [t.code, t.title]));
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  const startHref = question ? `/discuss/new?q=${question}` : topic ? `/discuss/new?topic=${topic}` : '/discuss/new';
  const href = (p: number) => {
    const u = new URLSearchParams();
    if (topic) u.set('topic', topic);
    if (question) u.set('q', question);
    if (text) u.set('s', text);
    if (p > 1) u.set('page', String(p));
    const s = u.toString();
    return s ? `/discuss?${s}` : '/discuss';
  };

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-5xl px-4 pt-5 pb-6">
          {!live && (
            <p className="mb-4 rounded-lg border border-brand-line bg-surface px-4 py-3 text-sm">
              Preview: only admins can see the Discussion Desk. It opens for everyone once
              <code className="mx-1">discussions_live</code> is set to true.
            </p>
          )}
          <nav className="text-sm text-muted flex gap-2" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-brand">Home</Link><span aria-hidden>›</span>
            <span className="text-brand">Discussion Desk</span>
          </nav>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl">Discussion Desk</h1>
              <p className="text-muted mt-2 max-w-2xl">
                Ask about a question, a rule or an exam, and help other candidates with what you know.
              </p>
            </div>
            <Link href={startHref} className="btn btn-primary">
              Start a discussion
            </Link>
          </div>

          {!question && (
            <form action="/discuss" className="mt-5 flex flex-wrap gap-2">
              <select name="topic" defaultValue={topic} aria-label="Topic"
                className="rounded-full border border-line bg-input px-3 py-2 text-sm max-w-full">
                <option value="">All topics</option>
                {topics.map((t) => <option key={t.code} value={t.code}>{t.title}</option>)}
              </select>
              <div className="flex flex-1 min-w-56 items-center gap-2 rounded-full border border-line bg-input px-3 focus-within:border-brand">
                <Icon name="search" className="text-muted" />
                <input name="s" type="search" defaultValue={text} placeholder="Search discussions"
                  aria-label="Search discussions" className="w-full bg-transparent py-2 text-sm outline-none placeholder:text-muted" />
              </div>
              <button className="btn btn-ghost btn-sm">Show</button>
            </form>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-6">
        {question && (
          <div className="mb-5 space-y-3">
            <QuestionBox supabase={supabase} questionId={question} />
            <Link href="/discuss" className="text-sm text-brand font-semibold">← All discussions</Link>
          </div>
        )}

        {threads.length === 0 ? (
          <div className="card p-6 text-center">
            <p className="font-semibold">
              {question ? 'No one has started a discussion on this question yet.'
                : text || topic ? 'No discussions match.' : 'No discussions yet.'}
            </p>
            <Link href={startHref} className="btn btn-primary btn-sm mt-3">
              Start the first one
            </Link>
          </div>
        ) : (
          <ul className="card divide-y divide-line">
            {threads.map((t) => (
              <li key={t.id} className={`relative p-4 sm:p-5 hover:bg-bg first:rounded-t-xl last:rounded-b-xl ${t.status !== 'visible' ? 'opacity-60' : ''}`}>
                <div className="flex gap-3">
                  <div className="flex-1 min-w-0">
                    <h2 className="text-base font-semibold leading-snug">
                      <Link href={`/discuss/${t.id}`} className="after:absolute after:inset-0">{t.title}</Link>
                    </h2>
                    <p className="mt-1 text-sm text-muted line-clamp-2">{t.body}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <span className="tag tag-muted">{topicTitle.get(t.topic) ?? 'General'}</span>
                      {t.question_id && <span className="tag tag-brand">On a question</span>}
                      {t.status === 'hidden' && <span className="tag tag-bad">Hidden</span>}
                      <span>{t.author_name}{t.author_is_team && ' · RuleDesk'}</span>
                      <span aria-hidden>·</span>
                      <span>{t.reply_count > 0 ? `last reply ${timeAgo(t.last_activity_at)}` : timeAgo(t.created_at)}</span>
                    </p>
                  </div>
                  <div className="shrink-0 text-center">
                    <span className="block text-lg font-bold">{t.reply_count}</span>
                    <span className="text-xs text-muted">{t.reply_count === 1 ? 'reply' : 'replies'}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        {pages > 1 && (
          <nav className="mt-5 flex items-center justify-between text-sm" aria-label="Pages">
            {page > 1 ? <Link href={href(page - 1)} className="btn btn-outline btn-sm">Previous</Link> : <span />}
            <span className="text-muted">Page {page} of {pages}</span>
            {page < pages ? <Link href={href(page + 1)} className="btn btn-outline btn-sm">Next</Link> : <span />}
          </nav>
        )}
      </div>
    </>
  );
}
