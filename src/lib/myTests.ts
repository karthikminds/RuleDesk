import type { SupabaseClient } from '@supabase/supabase-js';
import { DAILY_PATH, isDailyTitle } from './dailyQuiz';
import { MOST_ASKED_PATH, isMostAskedTitle } from './mostAsked';
import { postLabel, type PaperItem } from './paperList';
import { shortName } from './shortName';

/** One finished test as the Dashboard and My tests list it. */
export type MyTest = {
  kind: 'attempt' | 'revision'; id: string;
  /** Text of the small box in front: "IIT", "Topic", "Mock"... */
  box: string; title: string; from: string;
  practice: boolean; score: number; total: number; attempted: number; seconds: number | null;
  at: string;
  /** Where "Open the paper" or "Take another" goes. */
  again: { href: string; label: string };
};

type AttemptRow = {
  id: string; submitted_at: string; score: number | null; total: number | null; attempted: number | null;
  seconds_taken: number | null; custom_title: string | null; mode: string | null;
  papers: { slug: string; title: string } | null; topic_sets: { slug: string; title: string } | null;
};
type RevisionRow = {
  id: string; submitted_at: string; score: number | null; total: number | null; attempted: number | null;
  seconds_taken: number | null; mode: string; test_mode: string | null;
};

const ATTEMPT = 'id,submitted_at,score,total,attempted,seconds_taken,custom_title,mode,papers(slug,title),topic_sets(slug,title)';
const REVISION = 'id,submitted_at,score,total,attempted,seconds_taken,mode,test_mode';
const REVISION_TITLE: Record<string, string> = {
  mistakes: 'My mistakes', weak: 'Weak topics', mixed: 'Mixed questions', saved: 'Saved questions',
};

/** What a test or paused test is called: its box, title and where it is from. */
export function testName(
  t: { paperSlug: string | null; paperTitle?: string | null; topicTitle?: string | null; customTitle?: string | null },
  papers: Map<string, PaperItem>,
): { box: string; title: string; from: string } {
  const p = t.paperSlug ? papers.get(t.paperSlug) : undefined;
  if (p) return { box: shortName(p.org), title: postLabel(p.post), from: `${p.org}, ${p.year}` };
  if (t.topicTitle) return { box: 'Topic', title: t.topicTitle, from: 'Topic test' };
  if (t.customTitle) {
    if (isDailyTitle(t.customTitle)) return { box: 'Quiz', title: t.customTitle, from: 'Daily quiz' };
    if (isMostAskedTitle(t.customTitle)) return { box: 'Asked', title: t.customTitle, from: 'Most asked test' };
    return /^Chapter \d+\b/.test(t.customTitle)
      ? { box: 'Chapter', title: t.customTitle, from: 'Chapter test' }
      : { box: 'Mock', title: t.customTitle, from: 'Mock test' };
  }
  return { box: 'Paper', title: t.paperTitle ?? 'Question paper', from: 'Question paper' };
}

function fromAttempt(r: AttemptRow, papers: Map<string, PaperItem>): MyTest {
  const name = testName({
    paperSlug: r.papers?.slug ?? null, paperTitle: r.papers?.title, topicTitle: r.topic_sets?.title, customTitle: r.custom_title,
  }, papers);
  const again = r.papers ? { href: `/paper/${r.papers.slug}`, label: 'Open the paper' }
    : r.topic_sets ? { href: `/topic-tests/${r.topic_sets.slug}`, label: 'Take another test' }
    : name.box === 'Chapter' ? { href: '/concepts', label: 'Chapter practice' }
    : isDailyTitle(r.custom_title) ? { href: DAILY_PATH, label: 'Daily quiz' }
    : isMostAskedTitle(r.custom_title) ? { href: MOST_ASKED_PATH, label: 'Most asked' }
    : r.custom_title ? { href: '/custom-test', label: 'New mock test' }
    : { href: '/papers', label: 'Browse papers' };
  return {
    kind: 'attempt', id: r.id, ...name, practice: r.mode === 'practice', score: r.score ?? 0, total: r.total ?? 0,
    attempted: r.attempted ?? 0, seconds: r.seconds_taken, at: r.submitted_at, again,
  };
}

const fromRevision = (r: RevisionRow): MyTest => ({
  kind: 'revision', id: r.id, box: 'Revise', title: REVISION_TITLE[r.mode] ?? 'Revision test', from: 'Revision test',
  practice: r.test_mode === 'practice', score: r.score ?? 0, total: r.total ?? 0, attempted: r.attempted ?? 0,
  seconds: r.seconds_taken, at: r.submitted_at, again: { href: '/dashboard#revision', label: 'Revise again' },
});

/**
 * The student's finished tests, newest first: papers, topic, chapter and mock
 * tests, and revision tests. Always filtered to the one account, because the
 * admin account may read everyone's attempts. Null when they can't be read.
 */
export async function loadMyTests(
  db: SupabaseClient, userId: string, papers: Map<string, PaperItem>, limit: number,
): Promise<MyTest[] | null> {
  const [a, r] = await Promise.all([
    db.from('attempts').select(ATTEMPT).eq('user_id', userId).not('submitted_at', 'is', null)
      .order('submitted_at', { ascending: false }).limit(limit),
    db.from('revision_sessions').select(REVISION).eq('user_id', userId).not('submitted_at', 'is', null).neq('mode', 'daily')
      .order('submitted_at', { ascending: false }).limit(limit),
  ]);
  if (a.error || r.error) return null;
  return [
    ...((a.data ?? []) as unknown as AttemptRow[]).map((x) => fromAttempt(x, papers)),
    ...((r.data ?? []) as RevisionRow[]).map(fromRevision),
  ].sort((x, y) => Date.parse(y.at) - Date.parse(x.at)).slice(0, limit);
}

/** One finished test of this account, or null. */
export async function loadMyTest(
  db: SupabaseClient, userId: string, papers: Map<string, PaperItem>, kind: MyTest['kind'], id: string,
): Promise<MyTest | null> {
  if (kind === 'revision') {
    const { data } = await db.from('revision_sessions').select(REVISION).eq('id', id).eq('user_id', userId)
      .not('submitted_at', 'is', null).maybeSingle();
    return data ? fromRevision(data as RevisionRow) : null;
  }
  const { data } = await db.from('attempts').select(ATTEMPT).eq('id', id).eq('user_id', userId)
    .not('submitted_at', 'is', null).maybeSingle();
  return data ? fromAttempt(data as unknown as AttemptRow, papers) : null;
}

/** 54m, 1h 22m */
export function minutes(seconds: number | null): string {
  if (seconds == null) return '';
  const m = Math.max(1, Math.round(seconds / 60));
  return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`;
}

/** Green from 60%, amber from 40%, red below. */
export const scoreTone = (pct: number) => (pct >= 60 ? 'st-ok' : pct >= 40 ? 'st-warn' : 'st-bad');
