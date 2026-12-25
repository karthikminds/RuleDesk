'use client';

import { useState } from 'react';
import RowArrow from '@/components/RowArrow';
import Sheet from '@/components/Sheet';
import GoalForm from './GoalForm';

type Goal = { target_exam: string | null; exam_date: string | null; daily_goal: number } | null;

/** "Change" beside the exam's name, or a row for someone who has no goal yet. Opens the goal form in a box. */
export default function GoalButton({ goal, row = false }: { goal: Goal; row?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = (
    <Sheet title="My goal" open={open} onClose={() => setOpen(false)}>
      {open && <GoalForm initial={goal} compact onDone={() => setOpen(false)} />}
    </Sheet>
  );
  if (!row) {
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} className="px-1 py-1 font-semibold text-brand hover:underline">Change</button>
        {box}
      </>
    );
  }
  return (
    <li className="st-li">
      <button type="button" className="nl-row st-tall" onClick={() => setOpen(true)}>
        <span className="nl-sn">Goal</span>
        <span className="nl-ln nl-two">
          <b>Set your exam and daily target</b>
          <span>The page then counts the days to your exam</span>
        </span>
        <RowArrow>Set</RowArrow>
      </button>
      {box}
    </li>
  );
}
