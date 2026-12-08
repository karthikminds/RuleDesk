import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { isOpenAccess } from '@/lib/trial';

const cls = 'px-3 py-2 rounded-lg hover:bg-brand-soft hover:text-brand';

/** During the trial run the Pass is hidden and this asks for feedback instead. */
export default async function PassNavLink() {
  const supabase = await createClient();
  if (await isOpenAccess(supabase)) {
    return <Link href="/feedback" className={cls}>Send feedback</Link>;
  }
  return <Link href="/pass" className={cls}>RuleDesk Pass</Link>;
}
