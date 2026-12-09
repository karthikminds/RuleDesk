'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { discussError, isUuid } from '@/lib/discuss';

export type FormState = { error: string | null; ok?: boolean };
type Kind = 'thread' | 'reply';

/** Start a discussion, then open it. */
export async function createThread(_prev: FormState, form: FormData): Promise<FormState> {
  const title = String(form.get('title') ?? '').trim();
  const body = String(form.get('body') ?? '').trim();
  const topic = String(form.get('topic') ?? '').trim();
  const question = String(form.get('question') ?? '').trim();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('discussion_create_thread', {
    p_title: title, p_body: body, p_topic: topic, p_question: isUuid(question) ? question : null,
  });
  if (error || !data) return { error: discussError(error?.message) };
  revalidatePath('/discuss');
  redirect(`/discuss/${data as string}`);
}

/** Add a reply to a discussion. */
export async function replyToThread(_prev: FormState, form: FormData): Promise<FormState> {
  const thread = String(form.get('thread') ?? '');
  const body = String(form.get('body') ?? '').trim();
  if (!isUuid(thread)) return { error: 'This discussion could not be found.' };

  const supabase = await createClient();
  const { error } = await supabase.rpc('discussion_reply', { p_thread: thread, p_body: body });
  if (error) return { error: discussError(error.message) };
  revalidatePath(`/discuss/${thread}`);
  revalidatePath('/discuss');
  return { error: null, ok: true };
}

type Result = { ok: true; hidden?: boolean } | { ok: false; message: string };

export async function deletePost(kind: Kind, id: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('discussion_delete', { p_kind: kind, p_id: id });
  revalidatePath('/discuss', 'layout');
  return error ? { ok: false, message: discussError(error.message) } : { ok: true };
}

export async function reportPost(kind: Kind, id: string, reason: string): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('discussion_report', {
    p_kind: kind, p_id: id, p_reason: reason.slice(0, 300),
  });
  if (error) return { ok: false, message: discussError(error.message) };
  if (data) revalidatePath('/discuss', 'layout');
  return { ok: true, hidden: Boolean(data) };
}

/** Admins: hide, show again, delete, or dismiss the reports on a post. */
export async function moderatePost(kind: Kind, id: string, action: 'hide' | 'show' | 'delete' | 'dismiss'): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('discussion_moderate', { p_kind: kind, p_id: id, p_action: action });
  revalidatePath('/discuss', 'layout');
  revalidatePath('/admin');
  return error ? { ok: false, message: discussError(error.message) } : { ok: true };
}

/** Admins: stop the author of this post from posting (and hide their posts), or allow them again. */
export async function blockAuthor(kind: Kind, id: string, block: boolean): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('discussion_block_user', { p_kind: kind, p_id: id, p_block: block });
  revalidatePath('/discuss', 'layout');
  revalidatePath('/admin');
  return error ? { ok: false, message: discussError(error.message) } : { ok: true };
}
