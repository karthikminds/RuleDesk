import { navFlags } from '@/lib/navFlags';
import NavLink from './NavLink';

/**
 * The Plans link. Shown to everyone once app_settings.plans_live is 'true';
 * until then only admins see it, as a preview.
 */
export default async function PlansNavLink({ className, label = 'Plans' }: { className: string; label?: string }) {
  if (!(await navFlags()).plans) return null;
  return <NavLink href="/plans" className={className}>{label}</NavLink>;
}
