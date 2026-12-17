/**
 * Employment vacancies shown on /vacancies.
 *
 * Each Employment News issue is one Issue, with one Advert per advertisement, copied as it is
 * from the source file. `close` is the last date as 'YYYY-MM-DD' (India time) only where the
 * file gives a plain date; for "within N days", "see website" and the like it is null and the
 * page shows the file's own words. Only https links are made clickable.
 */
import { ISSUE_12_18_DEC_2026 } from './vacancyData';

export type Advert = {
  /** Number in the issue, 1, 2, 3 ... */
  n: number;
  /** Steno / clerical / PA / PS / Assistant post. */
  star: boolean;
  org: string;
  post: string;
  /** Total vacancies, as written. */
  vac: string;
  elig: string;
  age: string;
  /** Last date to apply, as written. */
  last: string;
  /** Last date as 'YYYY-MM-DD' where the file gives a plain date, else null. */
  close: string | null;
  /** Official website or contact, as written. */
  site: string;
  /** Page in Employment News. */
  page: number;
};

export type Issue = {
  title: string;
  volume: string;
  adverts: Advert[];
};

export const CURRENT_ISSUE: Issue = ISSUE_12_18_DEC_2026;

/** Today's date in India, as 'YYYY-MM-DD'. */
export function todayIST(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

/** Whole days from today to a 'YYYY-MM-DD' date (0 = today, negative = past). */
export function daysUntil(date: string, today = todayIST()): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** Only plain https links are made clickable. */
export function safeLink(url?: string): string | null {
  if (!url || !/^https:\/\/\S+$/.test(url)) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** 'pharma-dept.gov.in/recruitment' from 'https://pharma-dept.gov.in/recruitment'. */
export function linkText(url: string): string {
  return url.replace(/^https:\/\//, '').replace(/\/$/, '');
}

export type Status = 'closed' | 'today' | 'soon' | 'open' | 'check';

export function statusOf(a: Advert, today = todayIST()): { status: Status; days: number | null } {
  if (!a.close) return { status: 'check', days: null };
  const days = daysUntil(a.close, today);
  if (days < 0) return { status: 'closed', days };
  if (days === 0) return { status: 'today', days };
  if (days <= 7) return { status: 'soon', days };
  return { status: 'open', days };
}

/** Words for an address: 'drdo-centre-for-airborne-systems-cabs-bengaluru'. */
function slugify(s: string): string {
  const full = s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (full.length <= 60) return full;
  // Cut at the last whole word before 60 letters.
  const cut = full.slice(0, 61);
  return cut.slice(0, cut.lastIndexOf('-')).replace(/-+$/, '');
}

/** The advert's own page: '/vacancies/84-drdo-centre-for-airborne-systems-cabs-bengaluru'. */
export function advertSlug(a: Advert): string {
  const words = slugify(a.org);
  return words ? `${a.n}-${words}` : String(a.n);
}

export function advertHref(a: Advert): string {
  return `/vacancies/${advertSlug(a)}`;
}

/** Finds an advert in the current issue from its page address (only the leading number counts). */
export function findAdvert(slug: string): Advert | null {
  const m = /^(\d{1,4})(?:-|$)/.exec(slug);
  if (!m) return null;
  const n = Number(m[1]);
  return CURRENT_ISSUE.adverts.find((a) => a.n === n) ?? null;
}
