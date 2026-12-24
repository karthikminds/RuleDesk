'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

/**
 * Deletes the signed-in person's own account through the delete-account Edge
 * Function, which works out whose account it is from the session.
 */
export default function DeleteAccountForm({ email }: { email: string }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    if (typed.trim() !== 'DELETE' || busy) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { data, error: fnErr } = await supabase.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
    if (fnErr || !data?.deleted) {
      const res = (fnErr as { context?: Response } | null)?.context;
      setError(res?.status === 401 ? 'Your session ended. Please log in again, then delete your account.'
        : res?.status === 403 ? 'This account runs RuleDesk, so it cannot be deleted here.'
        : 'Your account was not deleted. Please check your internet and try again.');
      setBusy(false);
      return;
    }
    // The account is gone; clear its session from this browser too.
    await supabase.auth.signOut({ scope: 'local' });
    setDone(true);
  }

  if (done) {
    return (
      <div className="card p-5" role="status">
        <h3 className="text-lg font-bold text-ink">Your account is deleted</h3>
        <p className="mt-1">Your RuleDesk account and its data are gone. You can still browse RuleDesk without an account.</p>
        {/* A full page load, so the header stops showing the old account. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="btn btn-ghost mt-4">Go to the home page</a>
      </div>
    );
  }

  return (
    <form onSubmit={remove} className="card p-5 space-y-4">
      <p>
        You are logged in as <strong className="text-ink break-all">{email}</strong>. This deletes that
        account and everything in it. It cannot be undone.
      </p>
      <label className="block">
        <span className="text-sm font-semibold text-ink">Type DELETE to confirm</span>
        <input
          value={typed} onChange={(e) => setTyped(e.target.value)}
          autoComplete="off" autoCapitalize="characters" spellCheck={false}
          className="mt-1 w-full max-w-xs rounded-lg border border-line-strong bg-input px-3 py-2.5 text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
        />
      </label>
      {error && <p className="text-sm text-bad" role="alert">{error}</p>}
      <button type="submit" disabled={typed.trim() !== 'DELETE' || busy}
        className="btn bg-bad text-white disabled:opacity-50">
        {busy ? 'Deleting…' : 'Delete my account'}
      </button>
    </form>
  );
}
