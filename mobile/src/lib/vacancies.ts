import { isFresh, readCache, writeCache } from './cache';
import { SITE } from './supabase';

/**
 * Vacancies from Employment News, the same list as ruledesk.in/vacancies.
 *
 * The website sends the list (/api/app/vacancies), so a new issue shows here
 * without an app update. The last list is kept on the phone, and the app comes
 * with a copy (assets/vacancies.json) for the first time it opens offline.
 */
export type Official = {
  ref?: string; pdf?: string; pdfLabel?: string; page?: string; pageLabel?: string; apply?: string;
  docs?: [string, string][]; last?: string; how?: string; select?: string; scan?: boolean; note?: string;
  posts?: { name: string; vac?: string; pay?: string; age?: string; qual?: string; doc?: string }[];
};
export type Advert = {
  n: number; star: boolean; org: string; post: string; vac: string; elig: string; age: string;
  last: string; close: string | null; site: string; page: number; group: string; href: string;
  official: Official | null;
};
export type Issue = { key: string; title: string; volume: string; adverts: Advert[] };
export type VacancyData = { v: 1; groups: { key: string; title: string }[]; issues: Issue[] };

const KEY = 'vacancies:1';
const FRESH_MS = 30 * 60_000;

const newest = (d: VacancyData) => Number(/\d+/.exec(d.issues[0]?.key ?? '')?.[0] ?? 0);

function valid(d: unknown): d is VacancyData {
  const x = d as VacancyData | null;
  return Boolean(x && x.v === 1 && Array.isArray(x.groups) && Array.isArray(x.issues) && x.issues.length
    && x.issues.every((i) => i && Array.isArray(i.adverts)));
}

/** The copy that came with the app. Read only when asked for: it is a large file. */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const bundled = () => require('../../assets/vacancies.json') as VacancyData;

/** What the phone already has: the last list from the site, or the app's own copy if that is newer. */
export async function savedVacancies(): Promise<VacancyData> {
  const own = bundled();
  const saved = await readCache<VacancyData>(KEY);
  return valid(saved) && newest(saved) >= newest(own) ? saved : own;
}

/** The latest list from the website; null when it can't be reached. */
export async function freshVacancies(force = false): Promise<VacancyData | null> {
  if (!force && isFresh(KEY, FRESH_MS)) return null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 15_000);
  try {
    const res = await fetch(`${SITE}/api/app/vacancies`, { signal: stop.signal });
    if (!res.ok) return null;
    const d: unknown = await res.json();
    if (!valid(d)) return null;
    writeCache(KEY, d);
    return d;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const allAdverts = (d: VacancyData) => d.issues.flatMap((i) => i.adverts);

/** '/vacancies/en38-1-nfl' -> 'en38-1-nfl': the advert's name in the app's own address. */
export const advertSlug = (a: Advert) => a.href.replace(/^\/vacancies\//, '');

export function findAdvert(d: VacancyData, slug: string): { advert: Advert; issue: Issue } | null {
  for (const issue of d.issues) {
    const advert = issue.adverts.find((a) => advertSlug(a) === slug);
    if (advert) return { advert, issue };
  }
  return null;
}

/** Today's date in India, 'YYYY-MM-DD'. India is always 5 h 30 min ahead of UTC. */
export function todayIST(now = Date.now()): string {
  return new Date(now + 330 * 60_000).toISOString().slice(0, 10);
}

export type Status = 'closed' | 'today' | 'soon' | 'open' | 'check';

export function statusOf(a: Advert, today = todayIST()): { status: Status; days: number | null } {
  if (!a.close) return { status: 'check', days: null };
  const days = Math.round((Date.parse(`${a.close}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return { status: 'closed', days };
  if (days === 0) return { status: 'today', days };
  return { status: days <= 7 ? 'soon' : 'open', days };
}

/** Open adverts with a fixed last date, the ones closing soonest first (Home shows a few). */
export function closingSoonest(d: VacancyData, count: number, today = todayIST()): Advert[] {
  return allAdverts(d)
    .filter((a) => a.close && statusOf(a, today).status !== 'closed')
    .sort((x, y) => x.close!.localeCompare(y.close!) || x.n - y.n)
    .slice(0, count);
}

/** '60 posts' from '60', '01 (SC)' or '2300+'; null when the count is not a number. */
export function postCount(vac: string): string | null {
  const m = /^0*(\d[\d,]*)\s*(\+)?/.exec(vac.trim());
  if (!m) return null;
  return `${m[1]}${m[2] ?? ''} post${m[1] !== '1' || m[2] ? 's' : ''}`;
}

/** Only plain https links open. */
export function safeLink(url?: string | null): string | null {
  return url && /^https:\/\/[^\s/]+\.[^\s]+$/.test(url) ? url : null;
}

export const shortTitle = (t: string) => t.replace(/^Employment News,\s*/, '');
