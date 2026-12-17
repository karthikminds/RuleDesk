import Link from 'next/link';

export type HomeCardData = {
  papers: number;
  orgs: number;
  topicSets: number | null; // null: topic tests hidden
  examModels: number | null; // null: custom test hidden
  discussions: number | null; // null: discussion board hidden
  plansFrom: number | null; // lowest plan price in rupees; null: Plans tab hidden
  vacancies: number;
  signedIn: boolean;
};

type Tile = { href: string; title: string; line: string; cta: string };

const n = (v: number) => v.toLocaleString('en-IN');

/**
 * "Everything on RuleDesk": every section of the site as a small tile under the hero,
 * so a visitor sees all that RuleDesk offers without opening the menu.
 */
export default function HomeCards({ d }: { d: HomeCardData }) {
  const tiles: (Tile | false)[] = [
    { href: '/papers', title: 'Question papers', line: `${n(d.papers)} papers · ${n(d.orgs)} organisations`, cta: 'Browse papers' },
    {
      href: '/concepts', title: 'Topics & concepts',
      line: d.topicSets !== null ? `${n(d.topicSets)} topic tests · rule search` : 'Chapters · rule search',
      cta: 'Open topics',
    },
    d.examModels !== null && { href: '/custom-test', title: 'Mock tests', line: `${d.examModels} exam patterns`, cta: 'Build a test' },
    d.signedIn
      ? { href: '/dashboard', title: 'My study', line: 'Scores, mistake notebook, progress', cta: 'Open dashboard' }
      : { href: '/signup', title: 'My study', line: 'Scores & mistake notebook', cta: 'Sign up free' },
    d.discussions !== null && {
      href: '/discuss', title: 'Discussion Desk',
      line: d.signedIn && d.discussions > 0 ? `${n(d.discussions)} discussions` : 'Ask about a question or rule',
      cta: d.signedIn ? 'Join discussion' : 'Log in to join',
    },
    { href: '/contribute', title: 'Upload a paper', line: 'Share papers we don’t have', cta: 'Upload paper' },
    { href: '/pay-calculator', title: 'Pay calculator', line: '8th Pay Commission estimate', cta: 'Work out pay' },
    { href: '/vacancies', title: 'Employment vacancies', line: `${n(d.vacancies)} adverts in the latest issue`, cta: 'See vacancies' },
    d.plansFrom !== null && { href: '/plans', title: 'Plans', line: `From ₹${n(d.plansFrom)}`, cta: 'See plans' },
  ];

  return (
    <section className="flex flex-col gap-4" aria-labelledby="home-cards">
      <div className="flex items-center justify-between gap-4">
        <h2 id="home-cards" className="text-[1.375rem] leading-7">Everything on RuleDesk</h2>
        <p className="hidden sm:block text-xs text-muted">Pick where you want to start.</p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
        {tiles.filter((t): t is Tile => Boolean(t)).map((t) => (
          <Link key={t.href} href={t.href}
            className="flex flex-col justify-between gap-2 rounded-lg border border-line bg-surface p-3 sm:p-4 hover:border-brand transition-colors">
            <span>
              <span className="block text-[0.8125rem] font-semibold text-ink">{t.title}</span>
              <span className="block text-xs text-muted">{t.line}</span>
            </span>
            <span className="text-xs font-medium text-brand">{t.cta} →</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
