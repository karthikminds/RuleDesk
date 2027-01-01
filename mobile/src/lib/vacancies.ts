import { isFresh, readCache, writeCache } from './cache';
import { searchText } from './searchWords';
import { shortName } from './shortName';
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
  /** State codes of its posts ('IN' = All India); empty when the notice gives no place. */
  st: string[];
  official: Official | null;
};
export type Issue = { key: string; title: string; volume: string; adverts: Advert[] };
export type VacancyData = {
  v: 1; groups: { key: string; title: string }[];
  /** Names of states and union territories by code. */
  states: Record<string, string>;
  issues: Issue[];
};

const KEY = 'vacancies:1';
const FRESH_MS = 30 * 60_000;

const newest = (d: VacancyData) => Number(/\d+/.exec(d.issues[0]?.key ?? '')?.[0] ?? 0);

function valid(d: unknown): d is VacancyData {
  const x = d as VacancyData | null;
  return Boolean(x && x.v === 1 && Array.isArray(x.groups) && x.states && Array.isArray(x.issues) && x.issues.length
    && x.issues.every((i) => i && Array.isArray(i.adverts) && i.adverts.every((a) => Array.isArray(a.st))));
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

/** Where a vacancy's last date stands; the list is grouped in this order, as on the website. */
export type Bucket = 'week' | 'later' | 'days' | 'notice' | 'closed';
export const BUCKETS: [Bucket, string][] = [
  ['week', 'Closing in 7 days'],
  ['later', 'Closing later'],
  ['days', 'Days counted from the Employment News date'],
  ['notice', 'Last date is in the notice'],
  ['closed', 'Closed'],
];
/** One vacancy as the lists show it. */
export type VacancyItem = {
  a: Advert;
  /** Last date in short: '24 Dec', '21 days', 'Walk-in' or 'Notice'. */
  date: string;
  tone: 'bad' | 'warn' | 'plain' | 'muted';
  bucket: Bucket;
  /** Days left for a fixed last date, else null. */
  left: number | null;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NUMBER_WORDS: Record<string, number> = { four: 4, six: 6 };

/** The advert as a list item, and its place inside its bucket. */
function toItem(a: Advert, issue: number, today: string): [VacancyItem, number] {
  const { days } = statusOf(a, today);
  if (a.close && days !== null) {
    return [{
      a, left: days,
      date: `${Number(a.close.slice(8))} ${MONTHS[Number(a.close.slice(5, 7)) - 1]}`,
      bucket: days < 0 ? 'closed' : days <= 7 ? 'week' : 'later',
      tone: days < 0 ? 'muted' : days <= 1 ? 'bad' : days <= 7 ? 'warn' : 'plain',
    }, days];
  }
  const m = /whichever/.test(a.last) ? null
    : /(\d+)(?:th)? (day)s?\b/.exec(a.last) ?? /(\d+|four|six) (weeks)/.exec(a.last);
  if (!m) return [{ a, left: null, date: /^walk-in/i.test(a.last) ? 'Walk-in' : 'Notice', bucket: 'notice', tone: 'muted' }, 0];
  const q = NUMBER_WORDS[m[1]] ?? Number(m[1]);
  const weeks = m[2] === 'weeks';
  // An older issue's days started earlier.
  return [{ a, left: null, date: `${q} ${weeks ? 'weeks' : 'days'}`, bucket: 'days', tone: 'muted' }, (weeks ? q * 7 : q) - issue * 7];
}

/** Every vacancy of every issue, closing soonest first. */
export function vacancyItems(d: VacancyData, today = todayIST()): VacancyItem[] {
  const place = (b: Bucket) => BUCKETS.findIndex(([k]) => k === b);
  return d.issues.flatMap((i, n) => i.adverts.map((a) => toItem(a, n, today)))
    .sort(([x, i], [y, j]) => place(x.bucket) - place(y.bucket) || i - j)
    .map(([item]) => item);
}

/** For posts that can be anywhere in the country; an advert can have this and a state. */
export const ALL_INDIA = 'IN';

/** The state filter: a state code, ALL_INDIA, or NO_PLACE for notices that give no place. */
export const NO_PLACE = 'none';
export const inPlace = (a: Advert, code: string) => (code === NO_PLACE ? a.st.length === 0 : a.st.includes(code));

/** 'Telangana', 'Bihar, Jharkhand' or 'All India', in words, as on the website. */
export function placeText(d: VacancyData, a: Advert): string {
  if (!a.st.length) return 'Not given in the notice';
  const own = a.st.filter((c) => c !== ALL_INDIA);
  if (!own.length) return 'All India';
  const text = own.map((c) => d.states[c] ?? c).join(', ');
  return a.st.includes(ALL_INDIA) ? `${text}. Can be posted anywhere in India` : text;
}

/** Only plain https links open. */
export function safeLink(url?: string | null): string | null {
  return url && /^https:\/\/[^\s/]+\.[^\s]+$/.test(url) ? url : null;
}

export const shortTitle = (t: string) => t.replace(/^Employment News,\s*/, '');

/** What a search looks through, as on the website. */
export const vacancyText = (v: VacancyItem) => searchText(v.a.org, v.a.post, shortName(v.a.org));
