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
  return { topicTests, customTests, openAccess, discussions, plans };
});
