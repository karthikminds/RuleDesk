import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false },
};

/** Shown for any address that has no page. Uses theme colours, so it reads in night mode too. */
export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <p className="code inline-block">404</p>
      <h1 className="mt-4 text-2xl sm:text-3xl text-ink">We couldn’t find that page</h1>
      <p className="mt-3 text-ink-2">
        The link may be old, or the page may have moved. Try the question papers, or search the whole site.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn btn-primary">Go to home</Link>
        <Link href="/search" className="btn btn-ghost">Search</Link>
        <Link href="/papers" className="btn btn-ghost">Browse papers</Link>
        <Link href="/concepts" className="btn btn-ghost">Topics and concepts</Link>
      </div>
    </div>
  );
}
