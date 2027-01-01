'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { friendlyAuthError } from '@/lib/friendlyError';

const INPUT =
  'mt-1 w-full rounded-lg border border-line px-3 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft';

/**
 * Reached from the reset email: /auth/callback signs the person in with the
 * link's one-time code, then sends them here to choose a new password.
 */
export default function ResetPasswordForm() {
  const router = useRouter();
  const [ready, setReady] = useState<'checking' | 'yes' | 'no'>('checking');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => setReady(data.user ? 'yes' : 'no'));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) { setError('The two passwords do not match.'); return; }
    setBusy(true);
    const { error } = await createClient().auth.updateUser({ password });
    setBusy(false);
    if (error) { setError(friendlyAuthError(error.message)); return; }
    setDone(true);
    setTimeout(() => { router.push('/dashboard'); router.refresh(); }, 1500);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="card p-6">
        <h1 className="text-2xl sm:text-3xl">Set a new password</h1>

        {ready === 'checking' && <p className="text-muted text-sm mt-3">Checking your link…</p>}

        {ready === 'no' && (
          <p className="mt-4 text-sm text-bad border border-bad/30 bg-bad/5 rounded-lg px-3 py-2">
            This reset link has expired or was already used.{' '}
            <Link href="/forgot-password" className="text-brand font-semibold">Send a new link</Link>
          </p>
        )}

        {ready === 'yes' && done && (
          <p className="mt-4 text-sm text-ok border border-ok/30 bg-ok/5 rounded-lg px-3 py-2">
            Your password is updated. Taking you to your dashboard…
          </p>
        )}

        {ready === 'yes' && !done && (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <label className="block">
              <span className="text-sm font-semibold">New password</span>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={INPUT}
                autoComplete="new-password"
              />
              <span className="text-xs text-muted">At least 8 characters.</span>
            </label>

            <label className="block">
              <span className="text-sm font-semibold">Type it again</span>
              <input
                type="password"
                required
                minLength={8}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={INPUT}
                autoComplete="new-password"
              />
            </label>

            {error && (
              <p className="text-sm text-bad border border-bad/30 bg-bad/5 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button disabled={busy} className="btn btn-primary w-full !py-2.5">
              {busy ? 'Please wait…' : 'Save new password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
