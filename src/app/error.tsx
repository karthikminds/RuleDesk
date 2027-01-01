'use client';

import { startTransition, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

/** Shown inside the site's own header and footer when a page can't be made. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  useEffect(() => { console.error(error); }, [error]);
  // refresh asks the server for the page again; reset alone would only redraw the failed one.
  const again = () => startTransition(() => { router.refresh(); reset(); });
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-2xl sm:text-3xl text-ink">This page did not open</h1>
      <p className="mt-3 text-ink-2">
        Something went wrong on our side. Your tests and scores are safe. Please try again in a minute.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={again} className="btn btn-primary">Try again</button>
        <Link href="/" className="btn btn-ghost">Go to home</Link>
        <Link href="/papers" className="btn btn-ghost">Browse papers</Link>
      </div>
    </div>
  );
}
