import Link from 'next/link';
import { navFlags } from '@/lib/navFlags';

/**
 * Footer link to Plans, shown only while the Plans tab is visible
 * (app_settings.plans_live = 'true', or an admin). Otherwise nothing.
 */
export default async function FooterPlansLink({ className }: { className: string }) {
  return (await navFlags()).plans
    ? <Link href="/plans" className={className}>Plans</Link>
    : null;
}
