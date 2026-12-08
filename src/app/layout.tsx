import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import Link from 'next/link';
import { Suspense } from 'react';
import './globals.css';
import HeaderAuth from '@/components/HeaderAuth';
import PassNavLink from '@/components/PassNavLink';
import TopicNavLink from '@/components/TopicNavLink';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  metadataBase: new URL('https://ruledesk.in'),
  title: {
    default: 'RuleDesk.in — Central government recruitment question papers',
    template: '%s — RuleDesk.in',
  },
  description:
    'Previous-year question papers for central government recruitments and competitive exams, with topic-wise MCQs, explanations and the rule position behind each answer.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen flex flex-col">
        <header className="sticky top-0 z-40 bg-surface border-b border-line">
          <div className="mx-auto max-w-6xl px-4 h-16 flex items-center gap-4">
            <Link href="/" className="flex items-center gap-2.5 shrink-0">
              <span
                aria-hidden
                className="w-9 h-9 rounded-xl bg-brand text-white grid place-items-center font-bold"
              >
                R
              </span>
              <span className="leading-tight">
                <span className="block font-bold text-[1.05rem]">
                  RuleDesk<span className="text-brand">.in</span>
                </span>
                <span className="hidden sm:block text-[0.68rem] text-muted">
                  Central government recruitment papers
                </span>
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1 ml-4 text-sm">
              <Link href="/papers" className="px-3 py-2 rounded-lg hover:bg-brand-soft hover:text-brand">
                Papers library
              </Link>
              <Suspense fallback={null}>
                <TopicNavLink className="px-3 py-2 rounded-lg hover:bg-brand-soft hover:text-brand" />
              </Suspense>
              <Link href="/concepts" className="px-3 py-2 rounded-lg hover:bg-brand-soft hover:text-brand">
                Concept search
              </Link>
              <Link href="/contribute" className="px-3 py-2 rounded-lg hover:bg-brand-soft hover:text-brand">
                Get free access
              </Link>
              <Suspense fallback={null}>
                <PassNavLink />
              </Suspense>
            </nav>

            <div className="ml-auto flex items-center gap-2 text-sm">
              <Suspense fallback={<span className="text-muted">…</span>}>
                <HeaderAuth />
              </Suspense>
            </div>
          </div>
          <nav className="md:hidden border-t border-line px-4 py-1.5 flex gap-1 overflow-x-auto text-sm whitespace-nowrap">
            <Link href="/papers" className="px-2.5 py-1 rounded-lg hover:bg-brand-soft">Papers</Link>
            <Suspense fallback={null}>
              <TopicNavLink className="px-2.5 py-1 rounded-lg hover:bg-brand-soft" />
            </Suspense>
            <Link href="/concepts" className="px-2.5 py-1 rounded-lg hover:bg-brand-soft">Concepts</Link>
            <Link href="/contribute" className="px-2.5 py-1 rounded-lg text-brand font-semibold hover:bg-brand-soft">
              Get free access
            </Link>
          </nav>
        </header>

        <main className="flex-1">{children}</main>

        <footer className="border-t border-line bg-surface mt-16">
          <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted flex flex-wrap gap-x-6 gap-y-2">
            <span>© 2026 RuleDesk.in</span>
            <Link href="/privacy" className="hover:text-brand">Privacy</Link>
            <Link href="/terms" className="hover:text-brand">Terms</Link>
            <Link href="/refunds" className="hover:text-brand">Refunds</Link>
            <Link href="/feedback" className="hover:text-brand">Feedback</Link>
            <Link href="/contribute" className="hover:text-brand">Upload a paper</Link>
            <span className="w-full sm:w-auto">
              Question papers are reproduced from the recruiting body&rsquo;s own
              published material and credited to the source.
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
