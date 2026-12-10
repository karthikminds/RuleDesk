import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import Link from 'next/link';
import { Suspense } from 'react';
import './globals.css';
import HeaderAuth from '@/components/HeaderAuth';
import Icon from '@/components/Icon';
import Logo from '@/components/Logo';
import MobileMenu from '@/components/MobileMenu';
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
    'Previous-year question papers for central government recruitments and competitive exams, with topic-wise MCQs, explanations and the rule position behind each answer.',
};

// Menu link styles: in the top bar on desktop, and in the menu panel below desktop width.
const desk = 'py-1.5 whitespace-nowrap text-ink-2 hover:text-brand aria-[current=page]:text-brand aria-[current=page]:font-semibold';
const item = 'flex items-center gap-2 rounded-lg px-3 py-2.5 text-ink-2 hover:bg-brand-soft hover:text-brand aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand aria-[current=page]:font-semibold';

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
        {/* Compact top bar; the big RuleDesk.in banner sits at the top of the home page. */}
        <header className="sticky top-0 z-40 bg-surface border-b border-line">
          <div className="relative mx-auto max-w-7xl pl-3.5 pr-2 sm:px-4 h-14 sm:h-[58px] flex items-center gap-6 xl:gap-7">
            <Link href="/" className="flex items-center gap-2 shrink-0" aria-label="RuleDesk.in home">
              <Logo size={30} />
              <span className="font-display text-[1.1rem] sm:text-[1.2rem] font-extrabold tracking-tight">
                RuleDesk<span className="text-brand">.in</span>
              </span>
            </Link>

            <nav className="hidden xl:flex items-center gap-5 text-[0.925rem]" aria-label="Main">
              <NavLink href="/papers" className={desk}>Papers</NavLink>
              <Suspense fallback={null}>
                <TopicNavLink className={desk} label="Topic tests" />
              </Suspense>
              <Suspense fallback={null}>
                <CustomNavLink className={desk} />
              </Suspense>
              <NavLink href="/concepts" className={desk}>Concept search</NavLink>
              <Suspense fallback={null}>
                <DiscussNavLink className={desk} />
              </Suspense>
              <Suspense fallback={null}>
                <PlansNavLink className={desk} />
              </Suspense>
              <Suspense fallback={null}>
                <PassNavLink className={desk} />
              </Suspense>
            </nav>

            <div className="ml-auto flex items-center gap-0.5 sm:gap-1 text-sm">
              <Suspense fallback={<span className="text-muted">…</span>}>
                <HeaderAuth />
              </Suspense>
              <ThemeToggle />
              <div className="xl:hidden">
                <MobileMenu>
                  <NavLink href="/papers" className={item}>Papers</NavLink>
                  <Suspense fallback={null}>
                    <TopicNavLink className={item} label="Topic tests" />
                  </Suspense>
                  <Suspense fallback={null}>
                    <CustomNavLink className={item} />
                  </Suspense>
                  <NavLink href="/concepts" className={item}>Concept search</NavLink>
                  <Suspense fallback={null}>
                    <DiscussNavLink className={item} />
                  </Suspense>
                  <Suspense fallback={null}>
                    <PlansNavLink className={item} />
                  </Suspense>
                  <Suspense fallback={null}>
                    <PassNavLink className={item} />
                  </Suspense>
                  <NavLink href="/contribute" className={item}>
                    <Icon name="upload" size={16} /> Upload a paper
                  </NavLink>
                </MobileMenu>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1">{children}</main>

        <footer className="bg-navy text-[#c5cfdc] mt-16">
          <div className="mx-auto max-w-7xl px-4 py-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] text-sm">
            <div>
              <p className="flex items-center gap-2 font-display text-lg font-extrabold text-white">
                <Logo /> RuleDesk
              </p>
              <p className="mt-3 max-w-xs">
                Previous-year papers for central government recruitment, with the rule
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
