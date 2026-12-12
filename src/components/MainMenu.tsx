import Link from 'next/link';
import { navFlags } from '@/lib/navFlags';
import Icon from './Icon';
import MenuLink from './MenuLink';
import PhoneTabs from './PhoneTabs';
import { menuItems, type MenuItem } from './menuItems';

const STATIC: MenuItem[] = [
  { href: '/', label: 'Home', icon: 'home', tone: 'home' },
  { href: '/papers', label: 'Papers', icon: 'doc', tone: 'papers' },
  { href: '/concepts', label: 'Concept search', icon: 'search', tone: 'concept' },
];

/** The menu row on computers and tablets (hidden on phones, which get PhoneTabs). */
function Row({ items }: { items: MenuItem[] }) {
  return (
    <div className="relative mx-auto max-w-7xl">
      <div className="no-scrollbar overflow-x-auto px-4 h-[60px] flex items-center gap-1">
        {items.map((item) => <MenuLink key={item.href} item={item} />)}
        <Link href="/papers" title="Search papers"
          className="ml-auto flex shrink-0 items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-semibold text-ink-2 hover:border-brand hover:text-brand">
          <Icon name="search" size={17} /><span className="max-xl:hidden">Search</span>
        </Link>
        <Link href="/contribute"
          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-ok px-3.5 py-2 text-sm font-semibold text-white hover:brightness-95">
          <Icon name="upload" size={17} />Upload a paper
        </Link>
      </div>
      <span aria-hidden className="pointer-events-none absolute right-0 inset-y-0 w-8 bg-linear-to-l from-surface to-transparent xl:hidden" />
    </div>
  );
}

/** Shown while the site's switches load: the sections that are always there. */
export function MainMenuFallback() {
  return <Row items={STATIC} />;
}

export default async function MainMenu() {
  return <Row items={menuItems(await navFlags())} />;
}

/** The phone tab bar, with the same sections. */
export async function MainPhoneTabs() {
  return <PhoneTabs items={menuItems(await navFlags())} />;
}
