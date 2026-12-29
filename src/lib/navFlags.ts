import { cache } from 'react';
import { cookies } from 'next/headers';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { rpcFlag } from '@/lib/rpcFlag';
import { anonClient, publicCached } from '@/lib/publicCache';

type NavFlags = {
  topicTests: boolean; customTests: boolean; openAccess: boolean;
  discussions: boolean; plans: boolean; plansInMenu: boolean;
  /** Only meaningful for a signed-in visitor; always false for a signed-out one. */
  isAdmin: boolean;
  dailyQuiz: boolean;
  mostAsked: boolean;
};

type SiteFlags = {
  topic_tests: boolean; custom_tests: boolean; open_access: boolean;
  discussions: boolean; plans: boolean; plans_live: boolean; is_admin: boolean;
  daily_quiz: boolean; most_asked: boolean;
};

/** The old way: one call per switch. Kept as the fallback if site_flags fails. */
async function readFlagsOneByOne(supabase: SupabaseClient): Promise<NavFlags> {
  const [topicTests, customTests, openAccess, discussions, plans, isAdmin, dailyQuiz, mostAsked] = await Promise.all([
    rpcFlag(supabase, 'topic_tests_visible'),
    rpcFlag(supabase, 'custom_tests_visible'),
    rpcFlag(supabase, 'open_access'),
    rpcFlag(supabase, 'discussions_visible'),
    rpcFlag(supabase, 'plans_visible'),
    rpcFlag(supabase, 'is_admin'),
    rpcFlag(supabase, 'daily_quiz_visible'),
    rpcFlag(supabase, 'most_asked_visible'),
  ]);
  // The menu shows Plans only while the plans_live switch is on. Admins can
  // read the switch (others get no row, and plans_visible already follows it
  // for them), so an admin no longer sees Plans in the menu while it is off.
  let plansInMenu = plans;
  if (plans) {
    const { data } = await supabase.from('app_settings').select('value').eq('key', 'plans_live').maybeSingle();
    if (data) plansInMenu = String(data.value).toLowerCase() === 'true';
  }
  return { topicTests, customTests, openAccess, discussions, plans, plansInMenu, isAdmin, dailyQuiz, mostAsked };
}

/**
 * Every switch in one database call (site_flags, db/20261220_site_flags.sql)
 * instead of five or six, plus whether the visitor is an admin, so the header
 * needn't ask again. Same answers as the one-by-one calls.
 */
async function readFlags(supabase: SupabaseClient): Promise<NavFlags> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await supabase.rpc('site_flags');
    if (!error && data && typeof data === 'object') {
      const f = data as SiteFlags;
      return {
        topicTests: Boolean(f.topic_tests),
        customTests: Boolean(f.custom_tests),
        openAccess: Boolean(f.open_access),
        discussions: Boolean(f.discussions),
        plans: Boolean(f.plans),
        plansInMenu: Boolean(f.plans) && Boolean(f.plans_live),
        isAdmin: Boolean(f.is_admin),
        dailyQuiz: Boolean(f.daily_quiz),
        mostAsked: Boolean(f.most_asked),
      };
    }
  }
  return readFlagsOneByOne(supabase);
}

/** True when the request carries a Supabase session cookie. */
export const hasSessionCookie = cache(async () =>
  (await cookies()).getAll().some((c) => c.name.startsWith('sb-') && c.name.includes('-auth-token')),
);

/**
 * The switches the header and footer menus depend on, read once per
 * request. The menu shows its links in up to three places (desktop, phone,
 * footer), and each used to ask the database on its own.
 *
 * A signed-in visitor reads them live (an admin may preview switched-off
 * features). A signed-out visitor sees what every signed-out visitor sees,
 * so that answer is kept for a minute instead of asked on every page.
 */
export const navFlags = cache(async (): Promise<NavFlags> => {
  if (await hasSessionCookie()) return readFlags(await createClient());
  try {
    return await publicCached('nav-flags', async () => {
      const flags = { ...(await readFlags(anonClient())), isAdmin: false };
      // rpcFlag reads an error as "no". Don't keep a menu with its links
      // missing for a minute because of one network hiccup.
      if (!flags.openAccess && !flags.topicTests && !flags.customTests && !flags.discussions) {
        throw new Error('switches not read');
      }
      return flags;
    });
  } catch {
    return { ...(await readFlags(await createClient())), isAdmin: false };
  }
});
