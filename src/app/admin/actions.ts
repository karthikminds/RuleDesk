'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

export async function setPaperStatus(paperId: string, status: 'draft' | 'published' | 'hidden') {
  const supabase = await createClient();
  const { error } = await supabase.from('papers').update({ status }).eq('id', paperId);
  revalidatePath('/admin');
  revalidatePath('/papers');
  return error ? { ok: false as const, message: error.message } : { ok: true as const };
}

export async function setPaperAccess(
  paperId: string,
  access: 'free_sample' | 'free_quota' | 'premium',
) {
  const supabase = await createClient();
  const { error } = await supabase.from('papers').update({ access }).eq('id', paperId);
  revalidatePath('/admin');
  return error ? { ok: false as const, message: error.message } : { ok: true as const };
}

/** Approve or reject a visitor's uploaded paper. Approval adds 7 days of access. */
export async function reviewSubmission(id: string, approve: boolean, note: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('review_paper_submission', {
    p_id: id, p_approve: approve, p_note: note.slice(0, 500),
  });
  revalidatePath('/admin');
  if (error) return { ok: false as const, message: error.message };
  const r = data as { status: string; access_until?: string };
  return { ok: true as const, status: r.status, accessUntil: r.access_until ?? null };
}
