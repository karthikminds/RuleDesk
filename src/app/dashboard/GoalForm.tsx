'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

/** The exam the student is preparing for, its date, and a daily question target. */
export default function GoalForm({
  initial, onDone, compact = false,
}: {
  initial: { target_exam: string | null; exam_date: string | null; daily_goal: number } | null;
  onDone?: () => void;
  compact?: boolean;
}) {
  const router = useRouter();
  const [exam, setExam] = useState(initial?.target_exam ?? '');
  const [date, setDate] = useState(initial?.exam_date ?? '');
  const [goal, setGoal] = useState(String(initial?.daily_goal ?? 20));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError('Your session expired. Please log in again.'); setBusy(false); return; }
    const n = Math.min(500, Math.max(5, Number(goal) || 20));
    const { error: err } = await supabase.from('student_goals').upsert({
      user_id: user.id,
      target_exam: exam.trim().slice(0, 120) || null,
      exam_date: date || null,
      daily_goal: n,
      updated_at: new Date().toISOString(),
    });
    setBusy(false);
    if (err) { setError('Could not save. Try again.'); return; }
    onDone?.();
    router.refresh();
  }

  return (
    <form onSubmit={save} className={`grid gap-3 items-end text-sm ${compact ? '' : 'sm:grid-cols-[1fr_11rem_8rem_auto]'}`}>
      <label className="block">
        <span className="eyebrow">Exam you are preparing for</span>
        <input value={exam} onChange={(e) => setExam(e.target.value)} maxLength={120}
          placeholder="e.g. UPSC EPFO Enforcement Officer"
          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 outline-none focus:border-brand" />
      </label>
      <label className="block">
        <span className="eyebrow">Exam date</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 outline-none focus:border-brand" />
      </label>
      <label className="block">
        <span className="eyebrow">Questions a day</span>
        <input type="number" min={5} max={500} step={5} value={goal} onChange={(e) => setGoal(e.target.value)}
          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 outline-none focus:border-brand" />
      </label>
      <button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Save goal'}</button>
      {error && <p className="rounded-lg bg-bad-soft px-3 py-2 text-bad">{error}</p>}
    </form>
  );
}
