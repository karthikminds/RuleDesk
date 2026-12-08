'use client';

import { useState } from 'react';
import GoalForm from './GoalForm';

type Goal = { target_exam: string | null; exam_date: string | null; daily_goal: number } | null;

/** Shows the goal form open when no goal is set, and behind an Edit button otherwise. */
export default function GoalPanel({ goal }: { goal: Goal }) {
  const [open, setOpen] = useState(!goal);
  if (!open && goal) {
    return (
      <div className="card p-5 text-sm">
        <h2 className="text-base">My goal</h2>
        <dl className="mt-2 space-y-1 text-ink-2">
          <div><dt className="inline text-muted">Exam: </dt><dd className="inline font-medium">{goal.target_exam || 'Not set'}</dd></div>
          <div><dt className="inline text-muted">Date: </dt><dd className="inline font-medium">
            {goal.exam_date
              ? new Date(`${goal.exam_date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
              : 'Not set'}
          </dd></div>
          <div><dt className="inline text-muted">Daily target: </dt><dd className="inline font-medium">{goal.daily_goal} questions</dd></div>
        </dl>
        <button onClick={() => setOpen(true)} className="btn btn-ghost btn-sm mt-3">Edit goal</button>
      </div>
    );
  }
  return (
    <div className="card p-5">
      <h2 className="text-base">{goal ? 'Edit your goal' : 'Set your goal'}</h2>
      <p className="mt-1 text-sm text-muted">
        Add the exam you are aiming for and a daily target. The dashboard counts down to the exam
        and tracks today&apos;s questions against your target.
      </p>
      <div className="mt-4"><GoalForm initial={goal} compact onDone={() => setOpen(false)} /></div>
    </div>
  );
}
