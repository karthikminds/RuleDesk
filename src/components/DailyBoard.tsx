'use client';

import { useCallback, useEffect, useState } from 'react';
import { clock, type DailyBoardData } from '@/lib/dailyQuiz';
import { createClient } from '@/lib/supabase/client';
import Sheet from './Sheet';

/**
 * Top 10 of one day's quiz, for logged-in students only: higher score first,
 * then less time. Shows a first name or the name a student picked, never an email.
 */
export default function DailyBoard({ set, name: savedName, hidden: savedHidden, heading = "Today's top 10" }: {
  set: number; name: string | null; hidden: boolean; heading?: string;
}) {
  const [board, setBoard] = useState<DailyBoardData | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(savedName ?? '');
  const [hidden, setHidden] = useState(savedHidden);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await createClient().rpc('daily_quiz_board', { p_set: set });
    setFailed(Boolean(e));
    if (!e) setBoard(data as DailyBoardData);
  }, [set]);
  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: x } = await createClient().rpc('set_daily_quiz_name', { p_name: name, p_hide: hidden });
    setBusy(false);
    if (x) {
      setError(x.message.includes('BAD_NAME')
        ? 'Use 2 to 20 letters or numbers, without a link, phone number or email.'
        : 'Could not save just now. Please try again.');
      return;
    }
    setEditing(false);
    void load();
  }

  const me = board?.me;
  return (
    <section className="card overflow-hidden" aria-labelledby="top10">
      <div className="st-head">
        <h2 id="top10">{heading}</h2>
        <button type="button" className="st-go !min-h-10 cursor-pointer text-[13.5px] hover:underline"
          onClick={() => { setError(null); setEditing(true); }}>My name</button>
      </div>
      {!board ? (
        <p className="st-none">{failed ? 'The top 10 could not load just now. Please refresh the page.' : 'Loading the top 10…'}</p>
      ) : board.rows.length === 0 ? (
        <p className="st-none">No scores yet. Take the quiz in Exam mode and yours will be the first.</p>
      ) : (
        <ol>
          {board.rows.map((r, i) => <Place key={i} place={r.place} name={r.name} me={r.me} score={r.score} total={r.total} seconds={r.seconds} />)}
          {me && !me.in_top && <Place place={me.place} name="You" score={me.score} total={me.total} seconds={me.seconds} own />}
        </ol>
      )}
      {board && board.students > 0 && (
        <p className="border-t border-line px-3.5 py-2.5 text-[13px] text-muted">
          {board.students} {board.students === 1 ? 'student' : 'students'} so far. Higher score first, then less time.
        </p>
      )}

      <Sheet title="Your name on the top 10" open={editing} onClose={() => setEditing(false)}>
        <form onSubmit={save}>
          <label className="block text-sm font-semibold" htmlFor="board-name">Name to show</label>
          <input id="board-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="off" disabled={hidden}
            placeholder="Your first name"
            className="mt-1.5 h-11 w-full rounded-lg border border-line-strong bg-input px-3.5 text-base disabled:opacity-60" />
          <p className="mt-1.5 text-[13px] text-muted">Left empty, your first name shows. Your email never shows.</p>
          <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[0.95rem]">
            <input type="checkbox" className="size-[18px] accent-[var(--brand)]" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            Hide my name
          </label>
          {error && <p className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
          <div className="mt-5 flex gap-2">
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      </Sheet>
    </section>
  );
}

function Place({ place, name, me = false, own = false, score, total, seconds }: {
  place: number; name: string; me?: boolean; own?: boolean; score: number; total: number; seconds: number;
}) {
  return (
    <li className={`flex h-11 items-center gap-3 border-t border-line px-3.5 text-sm first:border-t-0 ${me || own ? 'bg-brand-soft' : ''}`}>
      <span className={`grid h-[26px] min-w-[26px] place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums ${place <= 3 ? 'bg-brand text-white' : 'bg-muted-soft text-ink-2'}`}>
        {place}
      </span>
      <span className="min-w-0 flex-1 truncate font-medium">{name}{me && <span className="font-normal text-muted"> (you)</span>}</span>
      <span className="font-semibold tabular-nums">{score}/{total}</span>
      <span className="w-[62px] text-right text-[13px] tabular-nums text-muted">{clock(seconds)}</span>
    </li>
  );
}
