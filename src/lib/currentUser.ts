import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { hasSessionCookie } from '@/lib/navFlags';

/**
 * The signed-in user, asked of the auth server once per request. The header
 * and the page used to ask separately, each a trip to the database region.
 * With no session cookie there is nobody to ask about.
 */
export const currentUser = cache(async () => {
  if (!(await hasSessionCookie())) return null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
});
