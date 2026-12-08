'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { sendFeedback, type FeedbackState } from './actions';

export default function FeedbackForm({ from }: { from: string }) {
  const [state, action, pending] = useActionState<FeedbackState, FormData>(
    sendFeedback,
    { ok: false, error: null },
  );

  if (state.ok) {
    return (
      <div className="mt-6 card p-6">
        <h2 className="text-lg font-bold">Thank you</h2>
        <p className="text-muted mt-1">Your feedback has been received.</p>
        <Link href={from || '/papers'} className="inline-block mt-4 text-brand font-semibold">
          ← Back to RuleDesk
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="mt-6 card p-6 space-y-4">
      <input type="hidden" name="page" value={from} />
      <label className="block">
        <span className="text-sm font-semibold">Your feedback</span>
        <textarea
          name="message"
          required
          minLength={3}
          maxLength={4000}
          rows={6}
          placeholder="What was useful, what was wrong, which papers you want next…"
          className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
        />
      </label>
      <label className="block">
        <span className="text-sm font-semibold">Email or phone (optional)</span>
        <input
          name="contact"
          maxLength={200}
          placeholder="Only if you would like a reply"
          className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
        />
      </label>
      {state.error && <p className="text-sm text-bad">{state.error}</p>}
      <button
        disabled={pending}
        className="btn btn-primary"
      >
        {pending ? 'Sending…' : 'Send feedback'}
      </button>
    </form>
  );
}
