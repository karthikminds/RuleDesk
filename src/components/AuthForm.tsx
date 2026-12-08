'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const next = useSearchParams().get('next') || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    const supabase = createClient();

    if (mode === 'signup') {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });
      if (error) { setError(error.message); setBusy(false); return; }
      if (!data.session) {
        setNotice('Check your email and open the confirmation link to finish signing up.');
        setBusy(false);
        return;
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) { setError(error.message); setBusy(false); return; }
    }

    router.push(next);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="card p-6">
        <h1 className="text-2xl sm:text-3xl">
          {mode === 'signup' ? 'Create your free account' : 'Log in'}
        </h1>
        <p className="text-muted text-sm mt-1">
          {mode === 'signup'
            ? 'A free account keeps a record of your practice tests and scores.'
            : 'Welcome back.'}
        </p>

        <form onSubmit={submit} className="mt-5 space-y-4">
          {mode === 'signup' && (
            <label className="block">
              <span className="text-sm font-semibold">Name</span>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
                autoComplete="name"
              />
            </label>
          )}

          <label className="block">
            <span className="text-sm font-semibold">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
              autoComplete="email"
            />
          </label>

          <label className="block">
            <span className="text-sm font-semibold">Password</span>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            />
            {mode === 'signup' && (
              <span className="text-xs text-muted">At least 8 characters.</span>
            )}
          </label>

          {error && (
            <p className="text-sm text-bad border border-bad/30 bg-bad/5 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
          {notice && (
            <p className="text-sm text-ok border border-ok/30 bg-ok/5 rounded-lg px-3 py-2">
              {notice}
            </p>
          )}

          <button
            disabled={busy}
            className="btn btn-primary w-full !py-2.5"
          >
            {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Log in'}
          </button>
        </form>

        <p className="text-sm text-muted mt-4">
          {mode === 'signup' ? (
            <>Already have an account? <Link href="/login" className="text-brand font-semibold">Log in</Link></>
          ) : (
            <>New here? <Link href="/signup" className="text-brand font-semibold">Create a free account</Link></>
          )}
        </p>
      </div>
    </div>
  );
}
