import type { SupabaseClient } from '@supabase/supabase-js';
import type { MostAskedData } from '@/lib/mostAsked';
import { anonClient, publicCached } from '@/lib/publicCache';

/** The same for every visitor, so kept for a minute; an admin's preview is read live. */
export async function loadMostAsked(own: SupabaseClient): Promise<{ data: MostAskedData | null; failed: boolean }> {
  try {
    return { data: await publicCached('most-asked', async () => {
      const { data, error } = await anonClient().rpc('most_asked');
      if (error || !data) throw error ?? new Error('hidden');
      return data as MostAskedData;
    }), failed: false };
  } catch {
    const { data, error } = await own.rpc('most_asked');
    return { data: (data ?? null) as MostAskedData | null, failed: Boolean(error) };
  }
}
