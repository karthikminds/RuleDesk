import { navFlags } from '@/lib/navFlags';
import NavLink from './NavLink';

/**
 * The Discussion Desk link. Shown to everyone once app_settings.discussions_live
 * is 'true'; until then only admins see it, as a preview.
 */
export default async function DiscussNavLink({ className, label = 'Discussion Desk' }: { className: string; label?: string }) {
  if (!(await navFlags()).discussions) return null;
  return <NavLink href="/discuss" className={className}>{label}</NavLink>;
}
