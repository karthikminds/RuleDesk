'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DAILY_PATH, days, type DailyHome } from '@/lib/dailyQuiz';
import { createClient } from '@/lib/supabase/client';
import DailyBoard from './DailyBoard';
import WhatsAppScore from './WhatsAppScore';

/** Under the score of a Daily quiz: the day streak, WhatsApp, and that day's top 10. */
export default function DailyResult({ set, date, score, total, practice }: {
  set: number; date: string; score: number; total: number; practice: boolean;
}) {
  const [home, setHome] = useState<DailyHome | null>(null);
  useEffect(() => {
    let live = true;
    createClient().rpc('daily_quiz_home').then(({ data }) => { if (live) setHome(data as DailyHome | null); });
    return () => { live = false; };
  }, []);
  const today = home?.today === set;

  return (
    <div className="mt-4 space-y-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
        <p className="min-w-0 flex-1 basis-52 text-[0.95rem]">
          {home && today && home.streak > 0
            ? <><strong className="font-semibold">{days(home.streak)} in a row.</strong>{' '}Tomorrow&apos;s 30 questions open at midnight.</>
            : <>New questions open every day at midnight. <Link href={DAILY_PATH} className="font-semibold text-brand">All quizzes</Link></>}
        </p>
        <WhatsAppScore score={score} total={total} date={date} />
      </div>
      {home && today && (
        <>
          <DailyBoard set={set} name={home.board_name} hidden={home.hide_name} />
          {practice && <p className="text-sm text-muted">Practice mode shows the answers as you go, so this try is not on the top 10.</p>}
        </>
      )}
    </div>
  );
}
