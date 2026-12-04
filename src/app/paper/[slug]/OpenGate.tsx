'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { openPaper } from './actions';

export default function OpenGate({
  paperId, slug, quotaLeft, countsAgainstQuota,
}: {
  paperId: string;
  slug: string;
  quotaLeft: number;
  countsAgainstQuota: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="bg-surface border border-line rounded-2xl p-6">
      <h2 className="text-lg font-bold">Open this paper</h2>
      {countsAgainstQuota ? (
        <p className="text-muted mt-1">
          Opening this paper uses one of your free papers. You have{' '}
          <strong>{quotaLeft}</strong> left. Once opened it stays open for you.
        </p>
      ) : (
        <p className="text-muted mt-1">
          This paper is a free sample. Opening it does not use your quota.
        </p>
      )}

      {error === 'FREE_LIMIT_REACHED' && (
        <p className="mt-3 text-sm text-warn border border-warn/30 bg-warn/5 rounded-lg px-3 py-2">
          You have used all your free papers. RuleDesk Pass opens every paper.{' '}
          <Link href="/pass" className="font-semibold underline">See plans</Link>
        </p>
      )}
      {error === 'PASS_REQUIRED' && (
        <p className="mt-3 text-sm text-warn border border-warn/30 bg-warn/5 rounded-lg px-3 py-2">
          This paper is part of RuleDesk Pass.{' '}
          <Link href="/pass" className="font-semibold underline">See plans</Link>
        </p>
      )}
      {error && !['FREE_LIMIT_REACHED', 'PASS_REQUIRED'].includes(error) && (
        <p className="mt-3 text-sm text-bad">{error}</p>
      )}

      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await openPaper(paperId, slug);
            if (res.ok) router.refresh();
            else setError(res.reason);
          })
        }
        className="mt-4 rounded-xl bg-brand text-white font-semibold px-5 py-2.5 disabled:opacity-50"
      >
        {pending ? 'Opening…' : 'Open paper'}
      </button>
    </div>
  );
}
