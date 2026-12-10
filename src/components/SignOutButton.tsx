'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function SignOutButton({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <button
      onClick={async () => {
        setBusy(true);
        await createClient().auth.signOut();
        router.push('/');
        router.refresh();
      }}
      disabled={busy}
      className={tone === 'dark'
        ? 'btn btn-sm border-white/25 text-white hover:bg-white/10 max-sm:border-transparent max-sm:px-1.5'
        : 'btn btn-ghost btn-sm'}
    >
      {busy ? 'Signing out…' : 'Log out'}
    </button>
  );
}
