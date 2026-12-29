import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono, Outfit } from 'next/font/google';
import Link from 'next/link';
import { Suspense } from 'react';
import './globals.css';
import HeaderAuth from '@/components/HeaderAuth';
import Icon from '@/components/Icon';
import Logo from '@/components/Logo';
import DailyNavLink from '@/components/DailyNavLink';
import CustomNavLink from '@/components/CustomNavLink';
import DiscussNavLink from '@/components/DiscussNavLink';
import MainMenu, { MainMenuFallback, MainPhoneTabs } from '@/components/MainMenu';
import FooterPlansLink from '@/components/FooterPlansLink';
import ThemeToggle from '@/components/ThemeToggle';
import ServiceWorker from '@/components/ServiceWorker';
import AppBanner from '@/components/AppBanner';
import GoogleAnalytics from '@/components/GoogleAnalytics';
import WebVitals from '@/components/WebVitals';
import Clarity from '@/components/Clarity';
import { ANDROID_APP } from '@/lib/androidApp';
import { THEME_SCRIPT } from '@/lib/theme';
import { infoPagesPublished } from '@/lib/siteInfo';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' });
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' });
const outfit = Outfit({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-outfit' });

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

// Colours the phone's status bar and the installed app's title bar in RuleDesk blue.
export const viewport: Viewport = {
  themeColor: '#1d4ed8',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} ${outfit.variable}`} suppressHydrationWarning>
      <head>
        {/* Sets night mode before the page paints, so there is no white flash. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen flex flex-col">
        <AppBanner />
        {/* One header row: RuleDesk.in, the menu (computers), log in and day/night. Stays on top. */}
        <header className="sticky top-0 z-40 bg-surface border-b border-line">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4 lg:gap-6">
            <Link href="/" className="flex items-center gap-2.5 min-w-0 lg:shrink-0" aria-label="RuleDesk.in home">
              <Logo size={32} />
              <span className="flex flex-col gap-0.5 min-w-0">
                <span className="font-display font-semibold text-base leading-none text-ink">RuleDesk.in</span>
                <span className="text-xs text-muted leading-tight truncate lg:max-xl:hidden">The rule behind every answer</span>
              </span>
            </Link>

            <Suspense fallback={<MainMenuFallback />}>
              <MainMenu />
            </Suspense>

            <div className="flex items-center gap-0.5 sm:gap-1 text-sm shrink-0">
              <Link href="/papers" className="p-2 rounded-full text-muted hover:text-brand hover:bg-brand-soft" aria-label="Search papers" title="Search papers">
                <Icon name="search" size={19} />
              </Link>
              <Suspense fallback={<span className="text-muted">…</span>}>
                <HeaderAuth />
              </Suspense>
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="flex-1">{children}</main>

        <footer className="bg-navy text-[#cbd5e1] mt-16">
          <div className="mx-auto max-w-7xl px-4 py-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] text-sm">
            <div>
              <p className="flex items-center gap-2 font-display text-lg font-semibold text-white">
                <Logo /> RuleDesk.in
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
                  <li className="empty:hidden"><DailyNavLink className="hover:text-white" /></li>
                </Suspense>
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
                {ANDROID_APP.live && <li><Link href="/download" className="hover:text-white">Android app</Link></li>}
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
                <li><Link href="/delete-account" className="hover:text-white">Delete account</Link></li>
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
          <div className="border-t border-[#1e293b]">
            <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-[#94a3b8]">© 2026 RuleDesk.in</p>
          </div>
        </footer>

        <Suspense fallback={null}>
          <MainPhoneTabs />
        </Suspense>
        <ServiceWorker />
        {/* Google Analytics; loads nothing until an ID is set in src/lib/analytics.ts. */}
        <GoogleAnalytics />
        <WebVitals />
        <Clarity />
      </body>
    </html>
  );
}
