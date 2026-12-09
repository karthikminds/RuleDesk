import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Reads a yes/no setting through a database function. A rare network hiccup
 * used to read as "no", which hid a menu link or turned its page into "not
 * found" for that one visit. One quick retry covers that.
 */
export async function rpcFlag(supabase: SupabaseClient, fn: string): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await supabase.rpc(fn);
    if (!error) return Boolean(data);
  }
  return false;
}
