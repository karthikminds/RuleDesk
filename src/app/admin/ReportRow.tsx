'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { blockAuthor, moderatePost } from '../discuss/actions';

export type ReportView = {
  kind: 'thread' | 'reply'; id: string; thread_id: string; thread_title: string; body: string;
  author_name: string; status: 'visible' | 'hidden' | 'deleted'; reports: number;
  reasons: string[]; last_report: string; author_blocked: boolean;
};

const ist = (t: string) => new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

/** One reported post on /admin, with what an admin can do about it. */
export default function ReportRow({ r }: { r: ReportView }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(r.author_blocked);
  const [error, setError] = useState<string | null>(null);

  function act(label: string, fn: () => ReturnType<typeof moderatePost>) {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) setError(res.message); else setDone(label);
    });
  }

  const href = r.kind === 'thread' ? `/discuss/${r.id}` : `/discuss/${r.thread_id}#r-${r.id}`;

  return (
    <li className="py-3 text-sm">
      <p className="text-xs text-muted">
        {r.reports} report{r.reports === 1 ? '' : 's'} · last {ist(r.last_report)} ·{' '}
        {r.kind === 'thread' ? 'Discussion' : 'Reply'} by {r.author_name}
        {r.status === 'hidden' && <span className="text-bad font-semibold"> · hidden now</span>}
        {blocked && <span className="text-bad font-semibold"> · author blocked</span>}
      </p>
      <Link href={href} className="block mt-1 font-semibold hover:text-brand">{r.thread_title}</Link>
      {r.kind === 'reply' && <p className="mt-1 line-clamp-3 whitespace-pre-line">{r.body}</p>}
      {r.reasons.length > 0 && (
        <p className="mt-1 text-xs text-muted">Reasons: {r.reasons.slice(0, 3).join(' | ')}</p>
      )}
      {done ? (
        <p className="mt-2 text-xs font-semibold text-ok">{done}</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {r.status === 'visible' ? (
            <button disabled={pending} onClick={() => act('Hidden', () => moderatePost(r.kind, r.id, 'hide'))}
              className="rounded-lg bg-bad text-white font-semibold px-3 py-1 disabled:opacity-50">Hide</button>
          ) : (
            <button disabled={pending} onClick={() => act('Shown again', () => moderatePost(r.kind, r.id, 'show'))}
              className="rounded-lg border border-line px-3 py-1 disabled:opacity-50">Show again</button>
          )}
          <button disabled={pending} onClick={() => act('Reports cleared, post left as it is', () => moderatePost(r.kind, r.id, 'dismiss'))}
            className="rounded-lg border border-line px-3 py-1 disabled:opacity-50">Nothing wrong</button>
          <button disabled={pending} onClick={() => act('Deleted', () => moderatePost(r.kind, r.id, 'delete'))}
            className="rounded-lg border border-line px-3 py-1 disabled:opacity-50">Delete</button>
          <button disabled={pending}
            onClick={() => {
              setError(null);
              start(async () => {
                const res = await blockAuthor(r.kind, r.id, !blocked);
                if (!res.ok) setError(res.message); else setBlocked(!blocked);
              });
            }}
            className="rounded-lg border border-line px-3 py-1 disabled:opacity-50">
            {blocked ? 'Unblock author' : 'Block author'}
          </button>
        </div>
      )}
      {error && <p className="text-xs text-bad mt-1">{error}</p>}
    </li>
  );
}
