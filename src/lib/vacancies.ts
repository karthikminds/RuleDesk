/**
 * Employment vacancies shown on /vacancies.
 *
 * Each Employment News issue is one Issue, with one Advert per advertisement, copied as it is
 * from the source file. `close` is the last date as 'YYYY-MM-DD' (India time) only where the
 * file gives a plain date; for "within N days", "see website" and the like it is null and the
 * page shows the file's own words. Only https links are made clickable.
 */
import { ISSUE_12_18_DEC_2026 } from './vacancyData';
import { ISSUE_19_25_DEC_2026 } from './vacancyData38';
import { ISSUE_26_DEC_2026 } from './vacancyData39';
import { OFFICIAL, type OfficialRecord } from './vacancyOfficial';
import { OFFICIAL_38 } from './vacancyOfficial38';
import { OFFICIAL_39 } from './vacancyOfficial39';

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
  /** Short code used in page addresses: 'en38' for Issue No. 38. */
  key: string;
  title: string;
  volume: string;
  adverts: Advert[];
};

/** Every issue on the site, newest first. A new week goes at the top. */
export const ISSUES: Issue[] = [ISSUE_26_DEC_2026, ISSUE_19_25_DEC_2026, ISSUE_12_18_DEC_2026];

export const CURRENT_ISSUE: Issue = ISSUES[0];

/** Every advert of every issue in one list, newest issue first (the /vacancies list). */
export const ALL_ADVERTS: Advert[] = ISSUES.flatMap((i) => i.adverts);

/**
 * Pages of the 12–18 Dec 2026 issue (en37) were shared as '/vacancies/<n>-<words>', so they
 * keep that address. Every later issue puts its code first: '/vacancies/en38-<n>-<words>'.
 */
const LEGACY_ISSUE = ISSUE_12_18_DEC_2026;

/** Official notices found for each issue, by advert number. */
const OFFICIAL_BY_ISSUE: Record<string, Record<number, OfficialRecord>> = {
  en37: OFFICIAL,
  en38: OFFICIAL_38,
  en39: OFFICIAL_39,
};

const ISSUE_OF = new WeakMap<Advert, Issue>();
for (const issue of ISSUES) for (const a of issue.adverts) ISSUE_OF.set(a, issue);

/** The issue an advert belongs to. */
export function issueOf(a: Advert): Issue {
  return ISSUE_OF.get(a) ?? CURRENT_ISSUE;
}

export function findIssue(key?: string | null): Issue | null {
  return ISSUES.find((i) => i.key === key) ?? null;
}

/** The official notice found for an advert, if any. */
export function officialOf(a: Advert): OfficialRecord | undefined {
  return OFFICIAL_BY_ISSUE[issueOf(a).key]?.[a.n];
}

/** The list page: every issue is shown together on '/vacancies'. */
export function issueHref(_issue?: Issue): string {
  return '/vacancies';
}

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
  const base = words ? `${a.n}-${words}` : String(a.n);
  const issue = issueOf(a);
  return issue === LEGACY_ISSUE ? base : `${issue.key}-${base}`;
}

export function advertHref(a: Advert): string {
  return `/vacancies/${advertSlug(a)}`;
}

/**
 * Finds an advert from its page address. Only the issue code and the number count, so a page
 * still opens if the organisation's name is spelled differently. A bare number belongs to the
 * 12–18 Dec 2026 issue, whose links were shared before issue codes were added.
 */
export function findAdvert(slug: string): Advert | null {
  const coded = /^(en\d{1,4})-(\d{1,4})(?:-|$)/.exec(slug);
  if (coded) {
    const issue = findIssue(coded[1]);
    return issue?.adverts.find((a) => a.n === Number(coded[2])) ?? null;
  }
  const m = /^(\d{1,4})(?:-|$)/.exec(slug);
  if (!m) return null;
  const n = Number(m[1]);
  return LEGACY_ISSUE.adverts.find((a) => a.n === n) ?? null;
}
