import Link from 'next/link';
import Icon, { type IconName } from '@/components/Icon';

export type HomeCardData = {
  papers: number;
  questions: number;
  orgs: number;
  topicSets: number | null; // null: topic tests hidden
  examModels: number | null; // null: custom test hidden
  discussions: number | null; // null: discussion board hidden
  plansFrom: number | null; // lowest plan price in rupees; null: Plans tab hidden
  signedIn: boolean;
  openAccess: boolean;
};

type Card = {
  href: string; icon: IconName; tone: string; title: string; line: string;
  meta?: string; cta: string; wide?: boolean; links?: [string, string][];
};

const n = (v: number) => v.toLocaleString('en-IN');

/**
 * Every section of the site as a card, right under the hero, so a visitor sees
 * all that RuleDesk offers without opening the menu. The counts that used to
 * sit in a strip under the hero now sit on the cards they belong to.
 */
export default function HomeCards({ d }: { d: HomeCardData }) {
  const all: Card[] = [
    {
      href: '/papers', icon: 'doc', tone: 'bg-brand-soft text-brand', wide: true,
      title: 'Question papers',
      line: 'Real previous-year papers from ministries, PSUs, IITs, NITs, CSIR labs and universities. Take one as a timed test and see the rule behind each answer.',
      meta: `${n(d.papers)} papers · ${n(d.questions)} questions · ${n(d.orgs)} organisations`,
      cta: 'Browse papers',
    },
    ...(d.topicSets !== null ? [{
      href: '/topic-tests', icon: 'layers' as IconName, tone: 'bg-review-soft text-review',
      title: 'Topic-wise tests',
      line: 'Practise one subject at a time, such as FR, GFR or RTI, with questions from every paper.',
      meta: `${n(d.topicSets)} topics`, cta: 'Pick a topic',
    }] : []),
    ...(d.examModels !== null ? [{
      href: '/custom-test', icon: 'target' as IconName, tone: 'bg-warn-soft text-warn',
      title: 'Custom test',
      line: 'Build your own exam: choose an exam pattern and how many questions from each topic.',
      meta: `${d.examModels} exam patterns`, cta: 'Build a test',
    }] : []),
    {
      href: '/concepts', icon: 'search', tone: 'bg-teal-soft text-teal',
      title: 'Concept search',
      line: 'Type a rule or topic, like casual leave or LTC, and see every question asked on it.',
      meta: 'With rule positions', cta: 'Search a rule',
    },
    d.signedIn ? {
      href: '/dashboard', icon: 'chart', tone: 'bg-ok-soft text-ok',
      title: 'My study',
      line: 'Your scores, mistakes to revise and progress by topic, in one place.',
      cta: 'Open dashboard',
      links: [['/mistakes', 'Mistakes'], ['/revision', 'Revision'], ['/progress', 'Progress']] as [string, string][],
    } : {
      href: '/signup', icon: 'chart', tone: 'bg-ok-soft text-ok',
      title: 'My study',
      line: 'Sign up free to save every test score, keep a mistake notebook and track progress.',
      meta: 'Free account', cta: 'Sign up free',
    },
    {
      href: '/contribute', icon: 'upload', tone: 'bg-brand-soft text-brand',
      title: 'Upload a paper',
      line: d.openAccess
        ? 'Have a question paper we don’t? Upload it and help other candidates prepare.'
        : 'Upload a paper we don’t have. Once it’s checked, you get a week of full access.',
      cta: 'Upload',
    },
    ...(d.plansFrom !== null ? [{
      href: '/plans', icon: 'key' as IconName, tone: 'bg-review-soft text-review',
      title: 'Plans',
      line: d.openAccess
        ? 'See the plans for full access. Everything is free while the trial run is on.'
        : 'Full access to every paper, answer and rule position, for 15 days up to a year.',
      meta: `From ₹${n(d.plansFrom)}`, cta: 'See plans',
    }] : []),
    d.openAccess ? {
      href: '/feedback', icon: 'check', tone: 'bg-ok-soft text-ok',
      title: 'Feedback',
      line: 'Tell us what to fix or add while everything is free in the trial run.',
      cta: 'Send feedback',
    } : {
      href: '/pass', icon: 'key', tone: 'bg-review-soft text-review',
      title: 'RuleDesk Pass',
      line: 'Open every paper, answer and rule position for the length of your Pass.',
      cta: 'See plans',
    },
    ...(d.discussions !== null ? [{
      href: '/discuss', icon: 'chat' as IconName, tone: 'bg-teal-soft text-teal',
      title: 'Discussion board',
      line: 'Stuck on a question or a rule? Ask other candidates, or help someone with what you know.',
      meta: !d.signedIn ? 'Log in to join' : d.discussions > 0 ? `${n(d.discussions)} discussions` : 'Start the first discussion',
      cta: 'Join the discussion',
    }] : []),
  ];
  // Once the Plans tab is visible, its card replaces the old Pass card.
  const cards = all.filter((c) => c.href !== '/pass' || d.plansFrom === null);

  // The last card stretches to the end of its row, so the grid never ends on a gap.
  const slots = cards.reduce((s, c) => s + (c.wide ? 2 : 1), 0);
  const lastSpan = ['', 'lg:col-span-4', 'lg:col-span-3', 'lg:col-span-2'][slots % 4];
  const lastSpanPhone = slots % 2 ? 'col-span-2' : '';

  return (
    <section className="mt-6" aria-labelledby="home-cards">
      <div className="mb-3 flex items-end justify-between gap-4">
        <h2 id="home-cards" className="text-xl sm:text-[1.45rem]">Everything on RuleDesk</h2>
        <p className="hidden sm:block text-sm text-muted">Pick where you want to start.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c, i) => (
          <div key={c.href}
            className={`card relative flex flex-col gap-2 p-3.5 sm:p-5 hover:border-brand transition-colors ${c.wide ? 'col-span-2' : ''} ${
              i === cards.length - 1 && !c.wide ? `${lastSpanPhone} ${lastSpan}` : ''}`}>
            <div className="flex items-center gap-3">
              <span className={`icon-tile ${c.tone}`}><Icon name={c.icon} size={20} /></span>
              <h3 className="text-[0.95rem] sm:text-base leading-tight">
                {/* The whole card is the link; the extra links below sit above it. */}
                <Link href={c.href} className="after:absolute after:inset-0 after:rounded-xl">{c.title}</Link>
              </h3>
            </div>
            <p className={`text-[0.8rem] sm:text-sm text-muted ${c.wide ? 'sm:text-[0.95rem] text-ink-2' : ''}`}>{c.line}</p>
            <div className="mt-auto pt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              {c.meta && <span className="text-xs font-semibold text-ink-2">{c.meta}</span>}
              {c.links && (
                <span className="relative z-10 flex flex-wrap gap-1.5">
                  {c.links.map(([href, label]) => (
                    <Link key={href} href={href} className="chip !text-[0.75rem] !py-0.5">{label}</Link>
                  ))}
                </span>
              )}
              <span className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-brand">
                <span className={c.wide ? '' : 'hidden sm:inline'}>{c.cta}</span>
                <Icon name="arrow" size={16} />
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
