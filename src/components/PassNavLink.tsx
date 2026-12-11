import { navFlags } from '@/lib/navFlags';
import NavLink from './NavLink';

/**
 * During the trial run this asks for feedback. The old RuleDesk Pass link is
 * gone: paid access shows only through the Plans link, which follows
 * app_settings.plans_live.
 */
export default async function PassNavLink({ className }: { className: string }) {
  if ((await navFlags()).openAccess) {
    return <NavLink href="/feedback" className={className}>Feedback</NavLink>;
  }
  return null;
}
