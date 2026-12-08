'use client';

import Link from 'next/link';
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
    <Link href={href} aria-current={active ? 'page' : undefined} className={className}>
      {children}
    </Link>
  );
}
