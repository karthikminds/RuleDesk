import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { rpcFlag } from '@/lib/rpcFlag';

/**
 * The switches the header and footer menus depend on, read once per
 * request. The menu shows its links in up to three places (desktop, phone,
 * footer), and each used to ask the database on its own.
 */
export const navFlags = cache(async () => {
  const supabase = await createClient();
  const [topicTests, customTests, openAccess, discussions, plans] = await Promise.all([
    rpcFlag(supabase, 'topic_tests_visible'),
    rpcFlag(supabase, 'custom_tests_visible'),
    rpcFlag(supabase, 'open_access'),
    rpcFlag(supabase, 'discussions_visible'),
    rpcFlag(supabase, 'plans_visible'),
  ]);
  // The menu shows Plans only while the plans_live switch is on. Admins can
  // read the switch (others get no row, and plans_visible already follows it
  // for them), so an admin no longer sees Plans in the menu while it is off.
  let plansInMenu = plans;
  if (plans) {
    const { data } = await supabase.from('app_settings').select('value').eq('key', 'plans_live').maybeSingle();
    if (data) plansInMenu = String(data.value).toLowerCase() === 'true';
  }
  return { topicTests, customTests, openAccess, discussions, plans, plansInMenu };
});
