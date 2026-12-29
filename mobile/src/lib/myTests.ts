import type { PausedTest } from '../components/PausedTests';
import { isFresh, readCache, writeCache } from './cache';
import { isDailyTitle } from './dailyQuiz';
import { isMostAskedTitle } from './mostAsked';
import { loadPapers, postLabel, type PaperItem } from './paperList';
import { shortName } from './shortName';
import { supabase } from './supabase';
import { C } from './theme';
import { isChapterTitle } from './types';

/** One finished test as Home and My tests list it (the website has the same in src/lib/myTests.ts). */
export type MyTest = {
  kind: 'attempt' | 'revision'; id: string;
  /** Text of the small box in front: "IIT", "Topic", "Mock"... */
  box: string; title: string; from: string;
  practice: boolean; score: number; total: number; attempted: number; seconds: number | null;
  at: string; slug: string | null;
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

const REVISION_TITLE: Record<string, string> = {
  mistakes: 'My mistakes', weak: 'Weak topics', mixed: 'Mixed questions', saved: 'Saved questions',
};

/** The same saved list the Papers screen keeps. */
export const PAPERS_KEY = 'papers:all';

/**
 * Every published paper, to name the institution of a test or a question.
 * The saved list is used while it holds all the papers asked about, so this
 * rarely needs the internet. Empty when there is no list at all.
 */
export async function knownPapers(has: (list: PaperItem[]) => boolean): Promise<PaperItem[]> {
  const saved = await readCache<PaperItem[]>(PAPERS_KEY);
  if (saved?.length && (has(saved) || isFresh(PAPERS_KEY, 300_000))) return saved;
  const fresh = await loadPapers();
  if (fresh) writeCache(PAPERS_KEY, fresh);
  return fresh ?? saved ?? [];
}

const holds = (slugs: string[]) => (list: PaperItem[]) => {
  const all = new Set(list.map((p) => p.slug));
  return slugs.every((x) => all.has(x));
};

/** What a test or paused test is called: its box, title and where it is from. */
function testName(
  t: { paperSlug: string | null; paperTitle?: string | null; topicTitle?: string | null; customTitle?: string | null },
  papers: Map<string, PaperItem>,
): { box: string; title: string; from: string } {
  const p = t.paperSlug ? papers.get(t.paperSlug) : undefined;
  if (p) return { box: shortName(p.org), title: postLabel(p.post), from: `${p.org}, ${p.year}` };
  if (t.topicTitle) return { box: 'Topic', title: t.topicTitle, from: 'Topic test' };
  if (t.customTitle) {
    if (isDailyTitle(t.customTitle)) return { box: 'Quiz', title: t.customTitle, from: 'Daily quiz' };
    if (isMostAskedTitle(t.customTitle)) return { box: 'Asked', title: t.customTitle, from: 'Most asked test' };
    return isChapterTitle(t.customTitle)
      ? { box: 'Chapter', title: t.customTitle, from: 'Chapter test' }
      : { box: 'Mock', title: t.customTitle, from: 'Mock test' };
  }
  return { box: 'Paper', title: t.paperTitle ?? 'Question paper', from: 'Question paper' };
}

/**
 * The student's finished tests, newest first: papers, topic, chapter and mock
 * tests, and revision tests. Always filtered to the one account, because the
 * admin account may read everyone's attempts. Null when they can't be read.
 */
export async function loadMyTests(uid: string, limit: number): Promise<MyTest[] | null> {
  const [a, r] = await Promise.all([
    supabase.from('attempts')
      .select('id,submitted_at,score,total,attempted,seconds_taken,custom_title,mode,papers(slug,title),topic_sets(slug,title)')
      .eq('user_id', uid).not('submitted_at', 'is', null)
      .order('submitted_at', { ascending: false }).limit(limit),
    supabase.from('revision_sessions')
      .select('id,submitted_at,score,total,attempted,seconds_taken,mode,test_mode')
      .eq('user_id', uid).not('submitted_at', 'is', null).neq('mode', 'daily')
      .order('submitted_at', { ascending: false }).limit(limit),
  ]);
  if (a.error || r.error) return null;
  const attempts = (a.data ?? []) as unknown as AttemptRow[];
  const slugs = attempts.flatMap((x) => (x.papers ? [x.papers.slug] : []));
  const papers = new Map((slugs.length ? await knownPapers(holds(slugs)) : []).map((p) => [p.slug, p]));
  return [
    ...attempts.map((x): MyTest => ({
      kind: 'attempt', id: x.id,
      ...testName({ paperSlug: x.papers?.slug ?? null, paperTitle: x.papers?.title, topicTitle: x.topic_sets?.title, customTitle: x.custom_title }, papers),
      practice: x.mode === 'practice', score: x.score ?? 0, total: x.total ?? 0, attempted: x.attempted ?? 0,
      seconds: x.seconds_taken, at: x.submitted_at, slug: x.papers?.slug ?? null,
    })),
    ...((r.data ?? []) as RevisionRow[]).map((x): MyTest => ({
      kind: 'revision', id: x.id, box: 'Revise', title: REVISION_TITLE[x.mode] ?? 'Revision test', from: 'Revision test',
      practice: x.test_mode === 'practice', score: x.score ?? 0, total: x.total ?? 0, attempted: x.attempted ?? 0,
      seconds: x.seconds_taken, at: x.submitted_at, slug: null,
    })),
  ].sort((x, y) => Date.parse(y.at) - Date.parse(x.at)).slice(0, limit);
}

export type PausedRowT = PausedTest & { box: string; short: string };

/** The student's paused tests, named the way the lists name them. Null when they can't be read. */
export async function loadPaused(): Promise<PausedRowT[] | null> {
  const { data, error } = await supabase.rpc('my_paused_tests');
  if (error) return null;
  const rows = (data ?? []) as PausedTest[];
  const slugs = rows.flatMap((t) => (t.paper_slug ? [t.paper_slug] : []));
  const papers = new Map((slugs.length ? await knownPapers(holds(slugs)) : []).map((p) => [p.slug, p]));
  return rows.map((t) => {
    const n = t.kind === 'revision' ? { box: 'Revise', title: t.title } : testName({
      paperSlug: t.paper_slug, paperTitle: t.title,
      topicTitle: t.topic_set ? t.title : null, customTitle: t.custom ? t.title : null,
    }, papers);
    return { ...t, box: n.box, short: n.title };
  });
}

/** 54m, 1h 22m */
export function minutes(seconds: number | null): string {
  if (seconds == null) return '';
  const m = Math.max(1, Math.round(seconds / 60));
  return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`;
}

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((100 * part) / whole) : 0);

/** Green from 60%, amber from 40%, red below. */
export const scoreColor = (p: number) => (p >= 60 ? C.ok : p >= 40 ? C.warn : C.bad);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "24 Dec", in India's time on every phone. */
export function shortDate(iso: string): string {
  const d = new Date(Date.parse(iso) + 330 * 60_000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** Days from today (India) to a date like 2027-03-09. */
export function daysUntil(date: string | null): number | null {
  if (!date) return null;
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const n = Math.round((Date.parse(date.slice(0, 10)) - Date.parse(today)) / 864e5);
  return Number.isNaN(n) ? null : n;
}
