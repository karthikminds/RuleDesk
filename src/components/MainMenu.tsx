import { navFlags } from '@/lib/navFlags';
import HeaderNav from './HeaderNav';
import PhoneTabs from './PhoneTabs';
import { menuItems, type MenuItem } from './menuItems';

const STATIC: MenuItem[] = [
  { href: '/papers', label: 'Papers', icon: 'doc', tone: 'papers' },
  { href: '/concepts', label: 'Topics & concepts', icon: 'layers', tone: 'topic' },
  { href: '/pay-calculator', label: 'Pay calculator', icon: 'calc', tone: 'pay' },
  { href: '/vacancies', label: 'Employment vacancies', icon: 'briefcase', tone: 'jobs' },
];

/** Shown while the site's switches load: the sections that are always there. */
export function MainMenuFallback() {
  return <HeaderNav items={STATIC} />;
}

/** The menu links in the header row (computers). */
export default async function MainMenu() {
  return <HeaderNav items={menuItems(await navFlags())} />;
}

/** The tab bar at the bottom of phones and tablets, with the same sections. */
export async function MainPhoneTabs() {
  return <PhoneTabs items={menuItems(await navFlags())} />;
}
