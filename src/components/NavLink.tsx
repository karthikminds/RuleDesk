'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * A header link that marks itself with aria-current on the section you are in.
 * Callers style the current state with Tailwind's aria-[current=page]: variant.
 */
export default function NavLink({
  href, children, className = '',
}: { href: string; children: React.ReactNode; className?: string }) {
  const path = usePathname() ?? '/';
  const active = path === href || path.startsWith(`${href}/`)
    || (href === '/papers' && path.startsWith('/paper/'));
  return (
    <Link href={href} aria-current={active ? 'page' : undefined} className={`relative ${className}`}>
      {children}
      <PendingBar />
    </Link>
  );
}

/**
 * A thin bar under the link while its page is on the way, so a tap always
 * shows that it registered. Always rendered and only faded in, so nothing shifts.
 */
function PendingBar() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand transition-opacity duration-150 ${
        pending ? 'opacity-100 animate-pulse' : 'opacity-0'
      }`}
    />
  );
}
