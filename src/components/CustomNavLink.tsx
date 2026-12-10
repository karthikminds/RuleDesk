import { navFlags } from '@/lib/navFlags';
import NavLink from './NavLink';

/**
 * The Mock tests link. Shown to everyone once app_settings.custom_tests_live
 * is 'true'; until then only admins see it, as a preview.
 */
export default async function CustomNavLink({ className, label = 'Mock tests' }: { className: string; label?: string }) {
  if (!(await navFlags()).customTests) return null;
  return <NavLink href="/custom-test" className={className}>{label}</NavLink>;
}
