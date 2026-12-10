import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Who runs RuleDesk and how to reach them. Shown on the About, Contact and
 * Refunds pages, and on Privacy and Terms for grievances.
 *
 * Fill these in, then set INFO_PAGES_LIVE to true, to publish the About,
 * Contact and Refunds pages. Leave phone and address empty to keep them off
 * the site.
 */
export const OWNER: { name: string; email: string; phone: string; address: string } = {
  name: '',     // e.g. the person who runs RuleDesk and handles grievances
  email: '',    // contact and grievance email
  phone: '',    // optional
  address: '',  // optional postal address
};

/**
 * Publishes the About, Contact and Refunds pages and their footer links.
 * While false (or while the name or email is empty), only admins can open
 * them, as a preview with the blanks marked; visitors get "not found".
 */
export const INFO_PAGES_LIVE = false;

/** True once the pages are switched on and the required details are filled in. */
export const infoPagesPublished = () => INFO_PAGES_LIVE && Boolean(OWNER.name && OWNER.email);

/**
 * 'live' for everyone once published; 'preview' for admins before that;
 * 'hidden' for everyone else.
 */
export async function infoPageAccess(supabase: SupabaseClient): Promise<'live' | 'preview' | 'hidden'> {
  if (infoPagesPublished()) return 'live';
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return 'hidden';
  const { data } = await supabase.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
  return data?.is_admin ? 'preview' : 'hidden';
}
