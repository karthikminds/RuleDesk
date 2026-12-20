import { createClient } from '@/lib/supabase/server';
import { hasSessionCookie } from '@/lib/navFlags';
import { anonClient, later } from '@/lib/publicCache';

/**
 * Notes a site search (words, where, how many results) for admin's
 * "Searches that found nothing". Nothing about who searched is kept, and the
 * database leaves admins' own searches out (public.log_search). It runs after
 * the page has been sent, so a search never waits for it.
 */
export function logSearch(place: 'papers' | 'vacancies' | 'concepts', query: string, results: number) {
  const q = query.trim();
  if (!q) return;
  later((async () => {
    // A signed-in visitor's own session lets the database tell whether it's an admin.
    const db = (await hasSessionCookie()) ? await createClient() : anonClient();
    await db.rpc('log_search', { p_place: place, p_query: q.slice(0, 100), p_results: results });
  })());
}
