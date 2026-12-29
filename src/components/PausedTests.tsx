'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { isDailyTitle } from '@/lib/dailyQuiz';
import { isMostAskedTitle } from '@/lib/mostAsked';
import { createClient } from '@/lib/supabase/client';
import Icon from '@/components/Icon';

export type PausedTest = {
  kind: 'attempt' | 'revision'; id: string; title: string; mode: 'exam' | 'practice';
  seconds_left: number | null; limit_seconds: number | null;
  answered: number; total: number;
  paper_slug: string | null; topic_set: string | null; custom: boolean;
  revision_mode: string | null; updated_at: string;
};

/** Which paused tests a start screen should offer. */
export type PausedMatch =
  | { paperSlug: string } | { topicSet: string } | { custom: true } | { title: string } | { revision: true };

function matches(t: PausedTest, m?: PausedMatch) {
  if (!m) return true;
  if ('paperSlug' in m) return t.paper_slug === m.paperSlug;
  if ('topicSet' in m) return t.topic_set === m.topicSet;
  if ('title' in m) return t.title === m.title;
  if ('custom' in m) return t.custom && !isDailyTitle(t.title) && !isMostAskedTitle(t.title);
  return t.kind === 'revision';
}

export const resumeHref = (t: Pick<PausedTest, 'kind' | 'id'>) => `/resume/${t.kind}/${t.id}`;

const timeLeft = (s: number) => {
  const m = Math.floor(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m left` : `${m}m ${String(s % 60).padStart(2, '0')}s left`;
};

/**
 * The student's paused tests, each with Resume and Discard. Shows nothing when
 * there are none, so it can sit on any page.
 */
export default function PausedTests({ match, heading = 'Paused tests', className = '' }: {
  match?: PausedMatch; heading?: string; className?: string;
}) {
  const [rows, setRows] = useState<PausedTest[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A new object each render must not reload the list, so key on its contents.
  const matchKey = JSON.stringify(match ?? null);
  useEffect(() => {
    const m = JSON.parse(matchKey) as PausedMatch | null;
    let live = true;
    createClient().rpc('my_paused_tests').then(({ data }) => {
      if (live) setRows(((data ?? []) as PausedTest[])
        .filter((t) => matches(t, m ?? undefined)));
    });
    return () => { live = false; };
  }, [matchKey]);

  async function discard(t: PausedTest) {
    if (!window.confirm(`Discard your paused "${t.title}"? Your answers in it will not be kept.`)) return;
    setBusy(t.id);
    setError(null);
    const { error: e } = await createClient().rpc('discard_paused_test', { p_kind: t.kind, p_id: t.id });
    setBusy(null);
    if (e) { setError('Could not discard that test. Please try again.'); return; }
    setRows((r) => (r ?? []).filter((x) => x.id !== t.id));
  }

  if (!rows || rows.length === 0) return null;

  return (
    <section className={className}>
      <h2 className="text-lg">{heading}</h2>
      <ul className="mt-3 space-y-2">
        {rows.map((t) => (
          <li key={t.id} className="card flex flex-wrap items-center gap-3 p-4">
            <span className="icon-tile bg-warn-soft text-warn"><Icon name="pause" size={18} /></span>
            <span className="min-w-0 flex-1 basis-40">
              <span className="block truncate font-semibold">{t.title}</span>
              <span className="text-xs text-muted">
                {t.mode === 'practice' ? 'Practice' : 'Exam'} · {t.answered} of {t.total} answered
                {t.mode === 'exam' && t.seconds_left != null && !isDailyTitle(t.title) && <> · {timeLeft(t.seconds_left)}</>}
              </span>
            </span>
            <button onClick={() => discard(t)} disabled={busy === t.id} className="btn btn-ghost btn-sm ml-auto">
              {busy === t.id ? 'Discarding…' : 'Discard'}
            </button>
            <Link href={resumeHref(t)} className="btn btn-primary btn-sm">
              <Icon name="play" size={14} />Resume
            </Link>
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
    </section>
  );
}
