import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import Link from 'next/link';
import { Suspense } from 'react';
import './globals.css';
import HeaderAuth from '@/components/HeaderAuth';
import Icon from '@/components/Icon';
import Logo from '@/components/Logo';
import CustomNavLink from '@/components/CustomNavLink';
import DiscussNavLink from '@/components/DiscussNavLink';
import MainMenu, { MainMenuFallback, MainPhoneTabs } from '@/components/MainMenu';
import FooterPlansLink from '@/components/FooterPlansLink';
import ThemeToggle from '@/components/ThemeToggle';
import ServiceWorker from '@/components/ServiceWorker';
import AppBanner from '@/components/AppBanner';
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
  applicationName: 'RuleDesk',
  // The manifest itself comes from src/app/manifest.ts.
  appleWebApp: { capable: true, title: 'RuleDesk', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
};

// Colours the phone's status bar and the installed app's title bar like the RuleDesk.in banner.
export const viewport: Viewport = {
  themeColor: '#1c3f9c',
};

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
        <AppBanner />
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
              <Link href="/papers" className="lg:hidden p-2 text-masthead-muted hover:text-white" aria-label="Search papers">
                <Icon name="search" size={20} />
              </Link>
              <Suspense fallback={<span className="text-masthead-muted">…</span>}>
                <HeaderAuth tone="dark" />
              </Suspense>
              <ThemeToggle tone="dark" />
            </div>
          </div>
        </header>

        {/* Main menu (Menu bar 1): a row of coloured sections on computers and tablets.
            Phones get a tab bar at the bottom of the screen instead (PhoneTabs). */}
        <nav className="sticky top-0 z-40 bg-surface border-b border-line shadow-[0_6px_18px_rgba(15,27,45,.05)] max-md:hidden" aria-label="Main">
          <Suspense fallback={<MainMenuFallback />}>
            <MainMenu />
          </Suspense>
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
                <li><Link href="/concepts" className="hover:text-white">Topics and concepts</Link></li>
                <Suspense fallback={null}>
                  <li className="empty:hidden"><CustomNavLink className="hover:text-white" /></li>
                </Suspense>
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

        <Suspense fallback={null}>
          <MainPhoneTabs />
        </Suspense>
        <ServiceWorker />
      </body>
    </html>
  );
}
