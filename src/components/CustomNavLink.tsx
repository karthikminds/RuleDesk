import { createClient } from '@/lib/supabase/server';
import { customTestsVisible } from '@/lib/customTests';
import NavLink from './NavLink';

/**
 * The Custom test link. Shown to everyone once app_settings.custom_tests_live
 * is 'true'; until then only admins see it, as a preview.
 */
export default async function CustomNavLink({ className, label = 'Custom test' }: { className: string; label?: string }) {
  const supabase = await createClient();
  if (!(await customTestsVisible(supabase))) return null;
  return <NavLink href="/custom-test" className={className}>{label}</NavLink>;
}
