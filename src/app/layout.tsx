import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import Link from 'next/link';
import { Suspense } from 'react';
import './globals.css';
import HeaderAuth from '@/components/HeaderAuth';
import Icon from '@/components/Icon';
import Logo from '@/components/Logo';
import NavLink from '@/components/NavLink';
import PassNavLink from '@/components/PassNavLink';
import TopicNavLink from '@/components/TopicNavLink';
import CustomNavLink from '@/components/CustomNavLink';
import DiscussNavLink from '@/components/DiscussNavLink';
import PlansNavLink from '@/components/PlansNavLink';
import FooterPlansLink from '@/components/FooterPlansLink';
import ThemeToggle from '@/components/ThemeToggle';
import { THEME_SCRIPT } from '@/lib/theme';
import { infoPagesPublished } from '@/lib/siteInfo';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'], weight: ['600', '700', '800'], variable: '--font-jakarta',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://ruledesk.in'),
  title: {
    default: 'RuleDesk.in — Central government recruitment question papers',
    template: '%s — RuleDesk.in',
  },
  description:
    'Reference question papers for central government recruitments and competitive exams, with topic-wise MCQs, explanations and the rule position behind each answer.',
};

// Menu row link: the page you are on gets blue text and a blue line underneath.
const tabBase = 'flex items-center shrink-0 whitespace-nowrap aria-[current=page]:font-semibold aria-[current=page]:shadow-[inset_0_-3px_0_var(--brand)]';
const tab = `${tabBase} text-ink-2 hover:text-brand aria-[current=page]:text-brand`;
const uploadTab = `${tabBase} lg:ml-auto gap-1.5 font-semibold text-brand hover:text-brand-dark`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`} suppressHydrationWarning>
      <head>
        {/* Sets night mode before the page paints, so there is no white flash. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen flex flex-col">
        {/* RuleDesk.in banner: scrolls away with the page; the menu row under it stays. */}
        <header className="bg-masthead text-white">
          <div className="mx-auto max-w-7xl px-3 sm:px-4 h-16 sm:h-[84px] flex items-center gap-3 lg:gap-7">
            <Link href="/" className="flex items-center gap-2.5 sm:gap-3.5 min-w-0" aria-label="RuleDesk.in home">
              <Logo size={46} className="max-sm:hidden" inverse />
              <Logo size={34} className="sm:hidden" inverse />
              <span className="flex flex-col gap-0.5 min-w-0">
                <span className="font-display font-extrabold tracking-tight leading-none text-[1.3rem] sm:text-[1.875rem]">
                  RuleDesk<span className="text-gold">.in</span>
                </span>
                <span className="text-[0.7rem] sm:text-[0.8rem] text-masthead-muted truncate">
                  <span className="max-sm:hidden">Reference question papers · </span>The rule behind every answer
                </span>
              </span>
            </Link>

            <form action="/papers" className="hidden lg:flex flex-1 max-w-[340px] ml-auto h-[42px] items-center gap-2.5 rounded-[10px] border border-white/15 bg-white/10 px-3.5 focus-within:border-gold">
              <Icon name="search" size={18} className="text-masthead-muted" />
              <input
                name="q" type="search" placeholder="Search papers, posts, RD codes"
                aria-label="Search papers"
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-masthead-muted"
              />
            </form>

            <div className="ml-auto lg:ml-0 flex items-center gap-0.5 sm:gap-1.5 text-sm shrink-0">
              <Link href="/papers" className="lg:hidden max-sm:hidden p-2 text-masthead-muted hover:text-white" aria-label="Search papers">
                <Icon name="search" size={20} />
              </Link>
              <Suspense fallback={<span className="text-masthead-muted">…</span>}>
                <HeaderAuth tone="dark" />
              </Suspense>
              <ThemeToggle tone="dark" />
            </div>
          </div>
        </header>

        {/* Main menu: one row on every screen; on phones it scrolls sideways with no scrollbar. */}
        <nav className="sticky top-0 z-40 bg-surface border-b border-line" aria-label="Main">
          <div className="relative mx-auto max-w-7xl">
            <div className="no-scrollbar overflow-x-auto pl-4 pr-10 lg:pr-4 h-12 sm:h-[52px] flex items-stretch gap-6 lg:gap-8 text-[0.925rem] sm:text-[0.95rem]">
              <NavLink href="/papers" className={tab}>Papers</NavLink>
              <Suspense fallback={null}>
                <TopicNavLink className={tab} label="Topic tests" />
              </Suspense>
              <Suspense fallback={null}>
                <CustomNavLink className={tab} />
              </Suspense>
              <NavLink href="/concepts" className={tab}>Concept search</NavLink>
              <Suspense fallback={null}>
                <DiscussNavLink className={tab} />
              </Suspense>
              <Suspense fallback={null}>
                <PlansNavLink className={tab} />
              </Suspense>
              <Suspense fallback={null}>
                <PassNavLink className={tab} />
              </Suspense>
              <NavLink href="/contribute" className={uploadTab}>
                <Icon name="upload" size={16} />
                Upload a paper
              </NavLink>
            </div>
            {/* Fade at the right edge on phones, so it is clear the row scrolls. */}
            <span aria-hidden className="pointer-events-none absolute right-0 inset-y-0 w-10 bg-linear-to-l from-surface to-transparent lg:hidden" />
          </div>
        </nav>

        <main className="flex-1">{children}</main>

        <footer className="bg-navy text-[#c5cfdc] mt-16">
          <div className="mx-auto max-w-7xl px-4 py-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] text-sm">
            <div>
              <p className="flex items-center gap-2 font-display text-lg font-extrabold text-white">
                <Logo /> RuleDesk
              </p>
              <p className="mt-3 max-w-xs">
                Reference question papers for central government recruitment, with the rule
                behind every answer. Papers are credited to the body that published them.
              </p>
            </div>
            <div>
              <p className="font-display font-semibold text-white">Practise</p>
              <ul className="mt-3 space-y-2">
                <li><Link href="/papers" className="hover:text-white">Question papers</Link></li>
                <li><Link href="/topic-tests" className="hover:text-white">Topic-wise tests</Link></li>
                <Suspense fallback={null}>
                  <li className="empty:hidden"><CustomNavLink className="hover:text-white" /></li>
                </Suspense>
                <li><Link href="/concepts" className="hover:text-white">Concept search</Link></li>
                <Suspense fallback={null}>
                  <li className="empty:hidden"><DiscussNavLink className="hover:text-white" label="Discussion Desk" /></li>
                </Suspense>
              </ul>
            </div>
            <div>
              <p className="font-display font-semibold text-white">RuleDesk</p>
              <ul className="mt-3 space-y-2">
                <li><Link href="/contribute" className="hover:text-white">Upload a paper</Link></li>
                <li><Link href="/feedback" className="hover:text-white">Feedback</Link></li>
                <Suspense fallback={null}>
                  <li><FooterPlansLink className="hover:text-white" /></li>
                </Suspense>
              </ul>
            </div>
            <div>
              <p className="font-display font-semibold text-white">Policies</p>
              <ul className="mt-3 space-y-2">
                <li><Link href="/privacy" className="hover:text-white">Privacy</Link></li>
                <li><Link href="/terms" className="hover:text-white">Terms</Link></li>
                {/* About, Contact and Refunds show once published (src/lib/siteInfo.ts). */}
                {infoPagesPublished() && (
                  <>
                    <li><Link href="/refunds" className="hover:text-white">Refunds</Link></li>
                    <li><Link href="/about" className="hover:text-white">About us</Link></li>
                    <li><Link href="/contact" className="hover:text-white">Contact</Link></li>
                  </>
                )}
              </ul>
            </div>
          </div>
          <div className="border-t border-[#23324a]">
            <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-[#8796ab]">© 2026 RuleDesk.in</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
