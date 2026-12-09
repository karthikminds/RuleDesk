import { navFlags } from '@/lib/navFlags';
import NavLink from './NavLink';

/** During the trial run the Pass is hidden and this asks for feedback instead. */
export default async function PassNavLink({ className }: { className: string }) {
  if ((await navFlags()).openAccess) {
    return <NavLink href="/feedback" className={className}>Feedback</NavLink>;
  }
  return <NavLink href="/pass" className={className}>RuleDesk Pass</NavLink>;
}
