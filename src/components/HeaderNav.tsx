'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { isActive, type MenuItem } from './menuItems';

// Shorter names so the menu fits one header row: VERY_SHORT on small computer screens
// (1024-1279px), SHORT from 1280px up.
const SHORT: Record<string, string> = { '/vacancies': 'Vacancies' };
const VERY_SHORT: Record<string, string> = { ...SHORT, '/concepts': 'Topics', '/discuss': 'Discussion' };

/**
 * The main menu as plain links in the header row, on computers (lg and up).
 * Phones and tablets get the tab bar at the bottom instead (PhoneTabs).
 */
export default function HeaderNav({ items }: { items: MenuItem[] }) {
  const path = usePathname() ?? '/';
  return (
    <nav aria-label="Main" className="no-scrollbar hidden lg:flex min-w-0 items-center gap-4 xl:gap-6 overflow-x-auto">
      {items.map((item) => (
        <Link key={item.href} href={item.href} className="head-link"
          aria-current={isActive(item.href, path) ? 'page' : undefined}>
          <span className="xl:hidden">{VERY_SHORT[item.href] ?? item.label}</span>
          <span className="max-xl:hidden">{SHORT[item.href] ?? item.label}</span>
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
