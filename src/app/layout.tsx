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
    'Previous-year question papers for central government recruitments and competitive exams, with topic-wise MCQs, explanations and the rule position behind each answer.',
};

const desk = 'py-2 text-ink-2 hover:text-brand aria-[current=page]:text-brand aria-[current=page]:font-semibold whitespace-nowrap';
const phone = 'chip aria-[current=page]:bg-brand-soft aria-[current=page]:border-brand-line aria-[current=page]:text-brand aria-[current=page]:font-semibold';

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
        <header className="sticky top-0 z-40 bg-surface border-b border-line">
          <div className="mx-auto max-w-7xl px-4 h-16 flex items-center gap-3 sm:gap-6">
            <Link href="/" className="flex items-center gap-2 shrink-0" aria-label="RuleDesk.in home">
              <Logo />
              <span className="font-display text-[1.2rem] font-extrabold tracking-tight max-[379px]:hidden">RuleDesk</span>
            </Link>

            <nav className="hidden md:flex items-center gap-5 text-[0.925rem]" aria-label="Main">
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

            <form action="/papers" className="hidden lg:flex flex-1 max-w-md items-center gap-2 rounded-lg border border-line bg-input px-3 focus-within:border-brand">
              <Icon name="search" className="text-muted" />
              <input
                name="q" type="search" placeholder="Search papers"
                aria-label="Search papers"
                className="w-full bg-transparent py-2 text-sm outline-none placeholder:text-muted"
              />
            </form>

            <div className="ml-auto flex items-center gap-0.5 sm:gap-1 text-sm">
              <Link href="/papers" className="lg:hidden p-2 text-muted hover:text-brand" aria-label="Search papers">
                <Icon name="search" size={20} />
              </Link>
              <Suspense fallback={<span className="text-muted">…</span>}>
                <HeaderAuth />
              </Suspense>
              <ThemeToggle />
            </div>
          </div>
          <nav className="md:hidden border-t border-line px-4 py-2 flex gap-2 overflow-x-auto" aria-label="Main">
            <NavLink href="/papers" className={phone}>Papers</NavLink>
            <Suspense fallback={null}>
              <TopicNavLink className={phone} label="Topic tests" />
            </Suspense>
            <Suspense fallback={null}>
              <CustomNavLink className={phone} />
            </Suspense>
            <NavLink href="/concepts" className={phone}>Concepts</NavLink>
            <Suspense fallback={null}>
              <DiscussNavLink className={phone} />
            </Suspense>
            <Suspense fallback={null}>
              <PlansNavLink className={phone} />
            </Suspense>
            <Suspense fallback={null}>
              <PassNavLink className={phone} />
            </Suspense>
            <NavLink href="/contribute" className={phone}>Upload a paper</NavLink>
          </nav>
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
