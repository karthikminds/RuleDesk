'use client';

import { useActionState, useEffect, useRef } from 'react';
import { replyToThread, type FormState } from '../actions';

export default function ReplyForm({ threadId }: { threadId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(replyToThread, { error: null });
  const form = useRef<HTMLFormElement>(null);

  // Clear the box once the reply is posted.
  useEffect(() => { if (state.ok) form.current?.reset(); }, [state]);

  return (
    <form ref={form} action={action} className="card p-4 sm:p-5 space-y-3">
      <input type="hidden" name="thread" value={threadId} />
      <label className="block">
        <span className="text-sm font-semibold">Your reply</span>
        <textarea name="body" required minLength={2} maxLength={5000} rows={4}
          placeholder="Share your answer or view. Mention the rule or source if you can."
          className="mt-1 w-full rounded-lg border border-line bg-input px-3 py-2.5 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft" />
      </label>
      {state.error && <p className="text-sm text-bad">{state.error}</p>}
      {state.ok && <p className="text-sm text-ok">Reply posted.</p>}
      <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? 'Posting…' : 'Post reply'}</button>
    </form>
  );
}
