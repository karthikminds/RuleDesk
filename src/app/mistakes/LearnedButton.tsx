'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

/** Moves a mistake to Learned, or back to the notebook. */
export default function LearnedButton({ questionId, learned }: { questionId: string; learned: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);

  async function go() {
    setBusy(true);
    setError(false);
    const { error: e } = await createClient().rpc('mark_mistake_learned', {
      p_question: questionId, p_learned: !learned,
    });
    setBusy(false);
    if (e) { setError(true); return; }
    setDone(true);
    router.refresh();
  }

  if (done) return <span className="text-sm font-semibold text-ok">{learned ? 'Back in the notebook' : 'Marked as learned'}</span>;
  return (
    <>
      <button type="button" onClick={go} disabled={busy}
        className={`btn btn-sm ${learned ? 'btn-ghost' : 'btn-success'}`}>
        {busy ? 'Saving…' : learned ? 'Move back to notebook' : 'Mark as learned'}
      </button>
      {error && <span className="text-sm text-bad">Could not save. Try again.</span>}
    </>
  );
}
