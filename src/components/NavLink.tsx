'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** A header link that underlines itself on the section you are in. */
export default function NavLink({
  href, children, className = '',
}: { href: string; children: React.ReactNode; className?: string }) {
  const path = usePathname() ?? '/';
  const active = path === href || path.startsWith(`${href}/`)
    || (href === '/papers' && path.startsWith('/paper/'));
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`${className} ${active ? 'text-ink border-ink' : 'text-muted border-transparent hover:text-ink'}`}
    >
      {children}
    </Link>
  );
}
