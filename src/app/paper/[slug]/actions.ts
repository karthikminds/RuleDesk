'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

/**
 * Spends one of the free quota on this paper. The database trigger is what
 * actually enforces the limit; this only surfaces its decision to the user.
 */
export async function openPaper(paperId: string, slug: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, reason: 'NOT_SIGNED_IN' };

  const { error } = await supabase
    .from('paper_views')
    .insert({ user_id: user.id, paper_id: paperId });

  if (error) {
    const msg = error.message || '';
    if (msg.includes('FREE_LIMIT_REACHED')) return { ok: false as const, reason: 'FREE_LIMIT_REACHED' };
    if (msg.includes('PASS_REQUIRED')) return { ok: false as const, reason: 'PASS_REQUIRED' };
    // A duplicate key simply means it was already open.
    if (error.code !== '23505') return { ok: false as const, reason: 'This paper did not open. Please try again.' };
  }

  revalidatePath(`/paper/${slug}`);
  return { ok: true as const };
}
