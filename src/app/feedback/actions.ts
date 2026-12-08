'use server';

import { createClient } from '@/lib/supabase/server';

export type FeedbackState = { ok: boolean; error: string | null };

/** Stores one piece of trial feedback. Anyone may send it; only admins read it. */
export async function sendFeedback(
  _prev: FeedbackState,
  form: FormData,
): Promise<FeedbackState> {
  const message = String(form.get('message') ?? '').trim();
  const contact = String(form.get('contact') ?? '').trim();
  const page = String(form.get('page') ?? '').trim();

  if (message.length < 3) return { ok: false, error: 'Please write a few words.' };
  if (message.length > 4000) return { ok: false, error: 'Please keep it under 4,000 characters.' };
  if (contact.length > 200) return { ok: false, error: 'The contact field is too long.' };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // No .select() after the insert: visitors may write feedback but not read it.
  const { error } = await supabase.from('feedback').insert({
    message,
    contact: contact || null,
    page: page.startsWith('/') ? page.slice(0, 300) : null,
    user_id: user?.id ?? null,
  });

  if (error) return { ok: false, error: 'Sorry, that did not send. Please try again.' };
  return { ok: true, error: null };
}
