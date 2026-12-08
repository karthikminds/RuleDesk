import { createClient } from '@/lib/supabase/server';
import { isOpenAccess } from '@/lib/trial';
import NavLink from './NavLink';

/** During the trial run the Pass is hidden and this asks for feedback instead. */
export default async function PassNavLink({ className }: { className: string }) {
  const supabase = await createClient();
  if (await isOpenAccess(supabase)) {
    return <NavLink href="/feedback" className={className}>Feedback</NavLink>;
  }
  return <NavLink href="/pass" className={className}>RuleDesk Pass</NavLink>;
}
