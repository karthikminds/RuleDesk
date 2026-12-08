import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * True while the trial run is on (`app_settings.open_access = 'true'`).
 *
 * The database decides access on its own; this only tells the pages whether to
 * show sign-in walls, quota counts and RuleDesk Pass wording. Turning the
 * switch off brings back the free quota and the Pass with no code change.
 */
export async function isOpenAccess(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.rpc('open_access');
  if (error) return false;
  return Boolean(data);
}
