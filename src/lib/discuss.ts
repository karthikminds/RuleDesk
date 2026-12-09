import type { SupabaseClient } from '@supabase/supabase-js';
import { rpcFlag } from './rpcFlag';

/** Discussion board helpers. The rules themselves live in db/20261209_discussions.sql. */

export type PostStatus = 'visible' | 'hidden' | 'deleted';

export type Thread = {
  id: string; user_id: string; author_name: string; author_is_team: boolean;
  title: string; body: string; topic: string; question_id: string | null;
  status: PostStatus; reply_count: number; created_at: string; last_activity_at: string;
};

export type Reply = {
  id: string; thread_id: string; user_id: string; author_name: string; author_is_team: boolean;
  body: string; status: PostStatus; created_at: string;
};

export type QuestionRef = { paper_code: string; paper_slug: string; paper_title: string; q_no: number };

export const THREAD_COLUMNS =
  'id,user_id,author_name,author_is_team,title,body,topic,question_id,status,reply_count,created_at,last_activity_at';
export const REPLY_COLUMNS = 'id,thread_id,user_id,author_name,author_is_team,body,status,created_at';

/** Topics a discussion can sit under: the topic-test subjects plus two of our own. */
export const EXTRA_TOPICS = [
  { code: 'EXAMS', title: 'Exams, notifications & strategy' },
  { code: 'GENERAL', title: 'General' },
];

export async function discussionTopics(supabase: SupabaseClient) {
  const { data } = await supabase.from('topic_sets').select('code,title').order('sort_order');
  return [...EXTRA_TOPICS.slice(0, 1), ...((data ?? []) as { code: string; title: string }[]), EXTRA_TOPICS[1]];
}

/** The board is live for everyone, or this is an admin preview. */
export const discussionsVisible = (s: SupabaseClient) => rpcFlag(s, 'discussions_visible');
export const discussionsLive = (s: SupabaseClient) => rpcFlag(s, 'discussions_live');

const ERRORS: Record<string, string> = {
  NOT_SIGNED_IN: 'Please log in first.',
  DISCUSSIONS_OFF: 'The discussion board is not open yet.',
  BLOCKED: 'Your account can no longer post on the discussion board.',
  TOO_FAST: 'Please wait a few seconds before posting again.',
  HOURLY_LIMIT: 'You have posted a lot in the last hour. Please try again later.',
  TITLE_SHORT: 'Please write a title of at least 8 characters.',
  TITLE_LONG: 'Please keep the title under 150 characters.',
  BODY_SHORT: 'Please write a little more.',
  BODY_LONG: 'Please keep it under 5,000 characters.',
  NO_QUESTION: 'That question could not be found.',
  NO_THREAD: 'This discussion is no longer open.',
  NO_POST: 'This post is no longer on the board.',
  NOT_ALLOWED: 'You can’t do that.',
  NOT_YOURSELF: 'You can’t block your own account.',
};

/** A friendly line for an error raised by the database functions. */
export function discussError(message: string | undefined) {
  const code = Object.keys(ERRORS).find((k) => message?.includes(k));
  return code ? ERRORS[code] : 'Something went wrong. Please try again.';
}

/** "5 min ago", "3 days ago", or a date for anything older than a month. */
export function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) { const h = Math.floor(s / 3600); return `${h} hour${h === 1 ? '' : 's'} ago`; }
  if (s < 30 * 86400) { const d = Math.floor(s / 86400); return `${d} day${d === 1 ? '' : 's'} ago`; }
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

export const isUuid = (v: string | undefined | null): v is string =>
  !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
