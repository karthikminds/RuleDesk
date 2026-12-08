'use client';

import { useState, useTransition } from 'react';
import { reviewSubmission } from './actions';

export type SubmissionView = {
  id: string; organisation: string; post: string; exam_year: number; note: string | null;
  file_name: string; file_size: number; status: 'pending' | 'approved' | 'rejected';
  review_note: string | null; created_at: string; email: string; url: string | null;
  access_until: string | null;
};

const ist = (t: string) => new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

export default function SubmissionRow({ s }: { s: SubmissionView }) {
  const [pending, start] = useTransition();
  const [status, setStatus] = useState(s.status);
  const [until, setUntil] = useState(s.access_until);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  function decide(approve: boolean) {
    setError(null);
    start(async () => {
      const r = await reviewSubmission(s.id, approve, note);
      if (!r.ok) { setError(r.message); return; }
      setStatus(r.status as SubmissionView['status']);
      setUntil(r.accessUntil);
    });
  }

  return (
    <li className="py-3 text-sm">
      <div className="flex flex-wrap gap-x-3 gap-y-1 items-start">
        <span className="flex-1 min-w-60">
          <span className="block font-semibold">{s.organisation} · {s.post} · {s.exam_year}</span>
          <span className="text-xs text-muted">
            {s.email || 'unknown user'} · {ist(s.created_at)} · {(s.file_size / 1048576).toFixed(1)} MB
          </span>
          {s.note && <span className="block mt-1 whitespace-pre-line">{s.note}</span>}
        </span>
        {s.url ? (
          <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-brand font-semibold">
            Open file
          </a>
        ) : (
          <span className="text-xs text-muted">file missing</span>
        )}
      </div>

      {status === 'pending' ? (
        <div className="mt-2 flex flex-wrap gap-2 items-center">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="Note to the uploader (optional)"
            className="flex-1 min-w-48 rounded-lg border border-line px-2 py-1 bg-bg"
          />
          <button
            disabled={pending}
            onClick={() => decide(true)}
            className="rounded-lg bg-ok text-white font-semibold px-3 py-1 disabled:opacity-50"
          >
            Approve, give 7 days
          </button>
          <button
            disabled={pending}
            onClick={() => decide(false)}
            className="rounded-lg border border-line px-3 py-1 disabled:opacity-50"
          >
            Reject
          </button>
        </div>
      ) : (
        <p className={'mt-1 text-xs font-semibold ' + (status === 'approved' ? 'text-ok' : 'text-bad')}>
          {status === 'approved'
            ? `Approved${until ? `, access until ${ist(until)}` : ''}`
            : 'Rejected'}
          {(s.review_note || note) && <span className="font-normal text-muted"> · {s.review_note || note}</span>}
        </p>
      )}
      {error && <p className="text-xs text-bad mt-1">{error}</p>}
    </li>
  );
}
