import type { Metadata } from 'next';
import { Archivo, IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google';
import Link from 'next/link';
import { Suspense } from 'react';
import './globals.css';
import HeaderAuth from '@/components/HeaderAuth';
import NavLink from '@/components/NavLink';
import PassNavLink from '@/components/PassNavLink';
import TopicNavLink from '@/components/TopicNavLink';

const plex = IBM_Plex_Sans({
  subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-plex',
});
const plexMono = IBM_Plex_Mono({
  subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-plex-mono',
});
const archivo = Archivo({
  subsets: ['latin'], weight: ['600', '700', '800'], variable: '--font-archivo',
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

/** Four answer bubbles with one filled in, as on an OMR sheet. */
function Logo() {
  return (
    <svg aria-hidden width="38" height="12" viewBox="0 0 38 12" className="shrink-0">
      {[6, 15, 24, 33].map((x, i) => (
        <circle key={x} cx={x - 0.5} cy="6" r="4.2" strokeWidth="1.4"
          fill={i === 2 ? 'var(--brand)' : 'none'} stroke="var(--brand)" />
      ))}
    </svg>
  );
}

const desk = 'py-5 border-b-2 -mb-px whitespace-nowrap transition-colors';
const phone = 'py-2.5 border-b-2 -mb-px whitespace-nowrap';

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${plex.variable} ${plexMono.variable} ${archivo.variable}`}>
      <body className="min-h-screen flex flex-col">
        <header className="relative z-40 bg-surface border-b border-line">
          <div className="mx-auto max-w-6xl px-4 flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2.5 shrink-0 py-4" aria-label="RuleDesk.in home">
              <Logo />
              <span className="font-display text-[1.3rem] font-extrabold leading-none tracking-tight">
                RuleDesk<span className="text-muted font-semibold">.in</span>
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-6 text-[0.925rem]" aria-label="Main">
              <NavLink href="/papers" className={desk}>Papers</NavLink>
              <Suspense fallback={null}>
                <TopicNavLink className={desk} />
              </Suspense>
              <NavLink href="/concepts" className={desk}>Concept search</NavLink>
              <Suspense fallback={null}>
                <PassNavLink className={desk} />
              </Suspense>
            </nav>

            <div className="ml-auto flex items-center gap-1 text-sm">
              <Link
                href="/contribute"
                className="hidden lg:inline-flex px-3 py-2 text-brand font-semibold hover:underline"
              >
                Get free access
              </Link>
              <Suspense fallback={<span className="text-muted">…</span>}>
                <HeaderAuth />
              </Suspense>
            </div>
          </div>
          <nav
            className="md:hidden border-t border-line px-4 flex gap-5 overflow-x-auto text-sm"
            aria-label="Main"
          >
            <NavLink href="/papers" className={phone}>Papers</NavLink>
            <Suspense fallback={null}>
              <TopicNavLink className={phone} label="Topic tests" />
            </Suspense>
            <NavLink href="/concepts" className={phone}>Concepts</NavLink>
            <Suspense fallback={null}>
              <PassNavLink className={phone} />
            </Suspense>
            <NavLink href="/contribute" className={`${phone} !text-brand font-semibold`}>
              Free access
            </NavLink>
          </nav>
        </header>

        <main className="flex-1">{children}</main>

        <footer className="border-t border-line mt-20">
          <div className="mx-auto max-w-6xl px-4 py-10 grid gap-8 sm:grid-cols-[1.4fr_1fr_1fr] text-sm">
            <div>
              <p className="flex items-center gap-2 font-display text-lg font-extrabold">
                <Logo /> RuleDesk.in
              </p>
              <p className="mt-2 text-muted max-w-sm">
                Question papers are reproduced from the recruiting body&rsquo;s own
                published material and credited to the source.
              </p>
            </div>
            <div>
              <p className="eyebrow">Practise</p>
              <ul className="mt-3 space-y-2">
                <li><Link href="/papers" className="hover:text-brand">Papers library</Link></li>
                <li><Link href="/topic-tests" className="hover:text-brand">Topic-wise exams</Link></li>
                <li><Link href="/concepts" className="hover:text-brand">Concept search</Link></li>
              </ul>
            </div>
            <div>
              <p className="eyebrow">RuleDesk</p>
              <ul className="mt-3 space-y-2">
                <li><Link href="/contribute" className="hover:text-brand">Upload a paper</Link></li>
                <li><Link href="/feedback" className="hover:text-brand">Feedback</Link></li>
                <li className="flex gap-4">
                  <Link href="/privacy" className="hover:text-brand">Privacy</Link>
                  <Link href="/terms" className="hover:text-brand">Terms</Link>
                  <Link href="/refunds" className="hover:text-brand">Refunds</Link>
                </li>
              </ul>
            </div>
            <p className="sm:col-span-3 text-xs text-muted border-t border-line pt-5">
              © 2026 RuleDesk.in
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
