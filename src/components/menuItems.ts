import type { IconName } from './Icon';

export type MenuTone =
  'home' | 'papers' | 'topic' | 'mock' | 'concept' | 'discuss' | 'feedback' | 'plans' | 'pay' | 'jobs' | 'quiz' | 'more';

export type MenuItem = { href: string; label: string; icon: IconName; tone: MenuTone };

type Flags = { topicTests: boolean; customTests: boolean; openAccess: boolean; discussions: boolean; plansInMenu: boolean; dailyQuiz: boolean };

/** The main menu's sections, in order, following the site's switches. */
export function menuItems(f: Flags): MenuItem[] {
  const items: (MenuItem | false)[] = [
    { href: '/papers', label: 'Papers', icon: 'doc', tone: 'papers' },
    // Topic-wise tests, chapter practice and concept search share one page.
    { href: '/concepts', label: 'Topics & concepts', icon: 'layers', tone: 'topic' },
    // 30 office rules questions a day. Admins only until daily_quiz_live is 'true'.
    f.dailyQuiz && { href: '/daily-quiz', label: 'Daily quiz', icon: 'flame', tone: 'quiz' },
    f.customTests && { href: '/custom-test', label: 'Mock tests', icon: 'target', tone: 'mock' },
    f.discussions && { href: '/discuss', label: 'Discussion Desk', icon: 'chat', tone: 'discuss' },
    // Open to everyone, signed in or not, so shared links work.
    { href: '/pay-calculator', label: 'Pay calculator', icon: 'calc', tone: 'pay' },
    // Open to everyone, like the Pay calculator.
    { href: '/vacancies', label: 'Employment vacancies', icon: 'briefcase', tone: 'jobs' },
    f.plansInMenu && { href: '/plans', label: 'Plans', icon: 'key', tone: 'plans' },
  ];
  return items.filter((i): i is MenuItem => Boolean(i));
}

/** Whether a menu link stands for the page at this path. */
export function isActive(href: string, path: string) {
  if (href === '/') return path === '/';
  return path === href || path.startsWith(`${href}/`)
    || (href === '/papers' && path.startsWith('/paper/'))
    || (href === '/concepts' && (path === '/topic-tests' || path.startsWith('/topic-tests/')));
}
