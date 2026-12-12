'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from './Icon';
import { isActive, type MenuItem } from './menuItems';

/** One section in the main menu row: a coloured icon tile and its name. */
export default function MenuLink({ item }: { item: MenuItem }) {
  const path = usePathname() ?? '/';
  return (
    <Link href={item.href} aria-current={isActive(item.href, path) ? 'page' : undefined}
      className={`menu-link tone-${item.tone}`}>
      <span className="menu-icon"><Icon name={item.icon} size={17} /></span>
      {item.label}
      <Pending />
    </Link>
  );
}

/** A thin bar under the link while its page loads, so a click always shows. */
function Pending() {
  const { pending } = useLinkStatus();
  return (
    <span aria-hidden
      className={`pointer-events-none absolute inset-x-2 -bottom-0.5 h-0.5 rounded-full bg-(--c) transition-opacity duration-150 ${
        pending ? 'opacity-100 animate-pulse' : 'opacity-0'}`} />
  );
}
