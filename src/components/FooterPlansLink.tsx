import Link from 'next/link';
import { navFlags } from '@/lib/navFlags';

/** Footer link: Plans once the Plans tab is visible, else the old Pass page. */
export default async function FooterPlansLink({ className }: { className: string }) {
  return (await navFlags()).plans
    ? <Link href="/plans" className={className}>Plans</Link>
    : <Link href="/pass" className={className}>RuleDesk Pass</Link>;
}
