import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { isFresh, readCache, writeCache } from './cache';
import { supabase } from './supabase';

/**
 * Most asked: the office rules exams ask most, with the exam and year for each. The lists live only
 * in the database. Admins alone see it until app_settings.most_asked_live is 'true'. The website has
 * the same words (src/lib/mostAsked.ts on main); change both.
 */

/** Number, organisation, name of the exam with its year, year, and the paper's slug. */
export type AskedExam = [id: number, org: string, label: string, year: number, slug: string];
/** What is asked, in how many exams, and a note when the rule has changed since. */
export type AskedPoint = [point: string, exams: number, note: string];
type Place = { book: string; label: string; exams: number[] };
export type AskedRule = Place & { key: string; title: string; questions: number; chapters: number; points: AskedPoint[] };
export type AskedSame = Place & { id: number; note: string; question: string; answer: string; options: string[] | null };
export type AskedSimilar = Place & { id: number; note: string; point: string; ways: [question: string, answer: string][] };

/** What most_asked() returns; null while it is hidden from the reader. */
export type MostAskedData = {
  live: boolean; exams: AskedExam[]; rules: AskedRule[]; same: AskedSame[]; similar: AskedSimilar[]; gfr_questions: number;
};

/** What the database calls these tests, so a paused or finished one can be recognised. */
const TITLE = 'Most asked: ';
export const isMostAskedTitle = (title: string | null | undefined) => Boolean(title?.startsWith(TITLE));

export const exams = (n: number) => `${n} ${n === 1 ? 'exam' : 'exams'}`;
/** "GFR & Procurement, Rule 149" */
export const placeOf = (x: Place) => x.book + (x.label ? `, ${x.label.replace(/^GFR Rule/, 'Rule')}` : '');

/** The start card of the GFR test ('gfr') or of practice on one rule (its key). */
export const startAsked = (key: string, signedIn: boolean) =>
  (signedIn ? router.push({ pathname: '/test', params: { kind: 'asked', set: key } }) : router.push('/login'));

const KEY = 'most-asked';

/** The lists: the saved copy at once, then a fresh one, at most every 5 minutes or on pull-down. */
export function useMostAsked() {
  const [data, setData] = useState<MostAskedData | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async (force = false) => {
    const old = await readCache<MostAskedData>(KEY);
    if (old) setData((d) => d ?? old);
    if (!force && old && isFresh(KEY, 300_000)) return;
    const { data: fresh, error } = await supabase.rpc('most_asked');
    setFailed(Boolean(error) || !fresh);
    if (error || !fresh) return;
    setData(fresh as MostAskedData);
    writeCache(KEY, fresh);
  }, []);
  useEffect(() => { void load(); }, [load]);
  return { data, failed, load };
}
