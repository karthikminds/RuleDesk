import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { hasSessionCookie } from '@/lib/navFlags';

export type CurrentUser = { id: string; email: string | null };

/**
 * The signed-in user, once per request. Pages only need to know who it is
 * (the id), so the session token's signature is checked here (getClaims,
 * with Supabase's public keys, which Cloudflare keeps cached) instead of a
 * trip to the auth server in Tokyo on every page. The middleware has already
 * refreshed the token. With no session cookie there is nobody to ask about.
 */
export const currentUser = cache(async (): Promise<CurrentUser | null> => {
  if (!(await hasSessionCookie())) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!error && typeof sub === 'string' && sub) {
    const email = data?.claims?.email;
    return { id: sub, email: typeof email === 'string' ? email : null };
  }
  // Fallback: ask the auth server, as before.
  const { data: { user } } = await supabase.auth.getUser();
  return user ? { id: user.id, email: user.email ?? null } : null;
});
