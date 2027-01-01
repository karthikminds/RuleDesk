'use client';

import Link from 'next/link';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { friendlyAuthError } from '@/lib/friendlyError';

const INPUT =
  'mt-1 w-full rounded-lg border border-line px-3 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft';

/** Asks Supabase to email a password reset link. */
export default function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent('/reset-password')}`,
    });
    setBusy(false);
    if (error) { setError(friendlyAuthError(error.message)); return; }
    setSent(true);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="card p-6">
        <h1 className="text-2xl sm:text-3xl">Forgot your password?</h1>
        <p className="text-muted text-sm mt-1">
          Enter the email you signed up with and we&apos;ll send you a link to set a new one.
        </p>

        {sent ? (
          <p className="mt-5 text-sm text-ok border border-ok/30 bg-ok/5 rounded-lg px-3 py-2">
            If an account exists for {email.trim()}, a reset link is on its way. Open it on this
            device within an hour. Check your spam folder if you don&apos;t see it.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <label className="block">
              <span className="text-sm font-semibold">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={INPUT}
                autoComplete="email"
              />
            </label>

            {error && (
              <p className="text-sm text-bad border border-bad/30 bg-bad/5 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button disabled={busy} className="btn btn-primary w-full !py-2.5">
              {busy ? 'Please wait…' : 'Send reset link'}
            </button>
          </form>
        )}

        <p className="text-sm text-muted mt-4">
          Remembered it? <Link href="/login" className="text-brand font-semibold">Log in</Link>
        </p>
      </div>
    </div>
  );
}
