/**
 * Employment vacancies shown on /vacancies.
 *
 * Add one entry per notified post. Dates are written as 'YYYY-MM-DD' (India time).
 * An entry drops off the open list the day after its last date and shows under
 * "Recently closed" for 30 days, then disappears. Links must start with https://.
 */
export type Vacancy = {
  /** Short unique id, e.g. 'ssc-steno-2027'. */
  id: string;
  /** Recruiting organisation, e.g. 'Staff Selection Commission'. */
  organisation: string;
  /** Post name, e.g. 'Stenographer Grade C'. */
  post: string;
  /** Number of posts, as notified ('12', '120 (UR 50, OBC 32, ...)', 'Not stated'). */
  posts?: string;
  /** Pay level or scale, e.g. 'Level 6 (35,400 - 1,12,400)'. */
  pay?: string;
  /** Essential qualification, in a line. */
  qualification?: string;
  /** Age limit, e.g. '18 to 27 years (relaxation as per rules)'. */
  age?: string;
  /** Place of posting, e.g. 'Hyderabad' or 'All India'. */
  location?: string;
  /** How to apply: 'Online', 'Offline (by post)', 'Email'. */
  mode?: string;
  /** Where it was notified, e.g. 'Employment News 12-18 Dec 2026'. */
  source?: string;
  /** Last date to apply, 'YYYY-MM-DD'. */
  lastDate: string;
  /** Official notification or apply page. */
  link?: string;
  /** Anything else worth knowing, in a line. */
  note?: string;
};

export const VACANCIES: Vacancy[] = [
  // Vacancy details go here.
];

/** Today's date in India, as 'YYYY-MM-DD'. */
export function todayIST(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

/** Whole days from today to a 'YYYY-MM-DD' date (0 = today, negative = past). */
export function daysUntil(date: string, today = todayIST()): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** '17 Dec 2026' from '2026-12-17'. */
export function showDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Only plain https links are shown. */
export function safeLink(url?: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Open vacancies (soonest last date first) and those closed in the last 30 days. */
export function vacancyLists(list: Vacancy[] = VACANCIES, today = todayIST()) {
  const withDays = list.map((v) => ({ v, days: daysUntil(v.lastDate, today) }));
  const open = withDays.filter((x) => x.days >= 0).sort((a, b) => a.days - b.days);
  const closed = withDays.filter((x) => x.days < 0 && x.days >= -30).sort((a, b) => b.days - a.days);
  return { open, closed };
}
