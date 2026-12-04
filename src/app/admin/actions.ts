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
