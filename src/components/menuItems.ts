import type { IconName } from './Icon';

export type MenuTone =
  'home' | 'papers' | 'topic' | 'mock' | 'concept' | 'discuss' | 'feedback' | 'plans' | 'more';

export type MenuItem = { href: string; label: string; icon: IconName; tone: MenuTone };

type Flags = { topicTests: boolean; customTests: boolean; openAccess: boolean; discussions: boolean; plans: boolean };

/** The main menu's sections, in order, following the site's switches. */
export function menuItems(f: Flags): MenuItem[] {
  const items: (MenuItem | false)[] = [
    { href: '/', label: 'Home', icon: 'home', tone: 'home' },
    { href: '/papers', label: 'Papers', icon: 'doc', tone: 'papers' },
    f.topicTests && { href: '/topic-tests', label: 'Topic tests', icon: 'layers', tone: 'topic' },
    f.customTests && { href: '/custom-test', label: 'Mock tests', icon: 'target', tone: 'mock' },
    { href: '/concepts', label: 'Concept search', icon: 'search', tone: 'concept' },
    f.discussions && { href: '/discuss', label: 'Discussion Desk', icon: 'chat', tone: 'discuss' },
    f.openAccess && { href: '/feedback', label: 'Feedback', icon: 'star', tone: 'feedback' },
    f.plans && { href: '/plans', label: 'Plans', icon: 'key', tone: 'plans' },
  ];
  return items.filter((i): i is MenuItem => Boolean(i));
}

/** Whether a menu link stands for the page at this path. */
export function isActive(href: string, path: string) {
  if (href === '/') return path === '/';
  return path === href || path.startsWith(`${href}/`)
    || (href === '/papers' && path.startsWith('/paper/'));
}
