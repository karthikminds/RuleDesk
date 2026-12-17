'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { isActive, type MenuItem } from './menuItems';

// Shorter names where the menu's own name is too long for one header row.
const SHORT: Record<string, string> = { '/vacancies': 'Vacancies' };

/**
 * The main menu as plain links in the header row, on computers (lg and up).
 * Phones and tablets get the tab bar at the bottom instead (PhoneTabs).
 */
export default function HeaderNav({ items }: { items: MenuItem[] }) {
  const path = usePathname() ?? '/';
  return (
    <nav aria-label="Main" className="no-scrollbar hidden lg:flex min-w-0 items-center gap-5 xl:gap-6 overflow-x-auto">
      {items.map((item) => (
        <Link key={item.href} href={item.href} className="head-link"
          aria-current={isActive(item.href, path) ? 'page' : undefined}>
          {SHORT[item.href] ?? item.label}
          <Pending />
        </Link>
      ))}
    </nav>
  );
}

/** A thin bar under the link while its page loads, so a click always shows. */
function Pending() {
  const { pending } = useLinkStatus();
  return (
    <span aria-hidden
      className={`pointer-events-none absolute inset-x-0 bottom-2 h-0.5 rounded-full bg-brand transition-opacity duration-150 ${
        pending ? 'opacity-100 animate-pulse' : 'opacity-0'}`} />
  );
}
