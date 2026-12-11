import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { rpcFlag } from '@/lib/rpcFlag';

export const metadata = { title: 'Plans' };

/**
 * The old RuleDesk Pass page. The Plans tab replaced it: while Plans is
 * visible (app_settings.plans_live = 'true', or an admin) this sends visitors
 * there; while Plans is switched off, the page doesn't exist.
 */
export default async function PassPage() {
  const supabase = await createClient();
  if (await rpcFlag(supabase, 'plans_visible')) redirect('/plans');
  notFound();
}
