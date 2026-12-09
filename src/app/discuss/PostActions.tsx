'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { blockAuthor, deletePost, moderatePost, reportPost } from './actions';

/**
 * The small links under a post: Report for other readers, Delete for the
 * author, and Hide / Show / Block author for admins.
 */
export default function PostActions({
  kind, id, status, mine, admin, signedIn, loginHref, afterDelete,
}: {
  kind: 'thread' | 'reply'; id: string; status: 'visible' | 'hidden' | 'deleted';
  mine: boolean; admin: boolean; signedIn: boolean; loginHref: string; afterDelete?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run(fn: () => Promise<{ ok: true; hidden?: boolean } | { ok: false; message: string }>, done?: string, go?: string) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) { setError(r.message); return; }
      if (done) setNote(done);
      if (go) router.push(go); else router.refresh();
    });
  }

  const linkBtn = 'text-muted hover:text-brand disabled:opacity-50';

  if (note && !admin) return <p className="text-xs text-muted">{note}</p>;

  return (
    <div className="text-xs">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {!mine && status === 'visible' && (signedIn ? (
          <button type="button" className={linkBtn} onClick={() => setReporting((v) => !v)} disabled={pending}>
            Report
          </button>
        ) : (
          <a href={loginHref} className={linkBtn}>Report</a>
        ))}
        {(mine || admin) && status !== 'deleted' && (
          <button type="button" className={linkBtn} disabled={pending}
            onClick={() => {
              if (!window.confirm(kind === 'thread' ? 'Delete this discussion and its replies?' : 'Delete this reply?')) return;
              run(() => deletePost(kind, id), 'Deleted.', kind === 'thread' ? afterDelete : undefined);
            }}>
            Delete
          </button>
        )}
        {admin && status === 'visible' && (
          <button type="button" className={linkBtn} disabled={pending} onClick={() => run(() => moderatePost(kind, id, 'hide'))}>
            Hide
          </button>
        )}
        {admin && status !== 'visible' && (
          <button type="button" className={linkBtn} disabled={pending} onClick={() => run(() => moderatePost(kind, id, 'show'))}>
            Show again
          </button>
        )}
        {admin && !mine && (
          <button type="button" className={linkBtn} disabled={pending}
            onClick={() => {
              if (!window.confirm('Stop this person from posting and hide all their posts?')) return;
              run(() => blockAuthor(kind, id, true), 'Author blocked.');
            }}>
            Block author
          </button>
        )}
        {note && <span className="text-ok">{note}</span>}
      </div>

      {reporting && (
        <form className="mt-2 flex flex-wrap gap-2 items-center"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const r = await reportPost(kind, id, reason);
              if (r.ok) setReporting(false);
              return r;
            }, 'Thanks, we’ll take a look.');
          }}>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300}
            placeholder="What’s wrong with it? (optional)"
            className="flex-1 min-w-48 rounded-lg border border-line bg-input px-2 py-1 text-sm" />
          <button className="btn btn-ghost btn-sm" disabled={pending}>Send report</button>
        </form>
      )}
      {error && <p className="mt-1 text-bad">{error}</p>}
    </div>
  );
}
