/**
 * Most asked: the office rules exams ask most, with the exam and year for each
 * (db/20261229_most_asked.sql). The lists live only in the database. Admins alone
 * see it until app_settings.most_asked_live is 'true'. The app has the same words
 * (mobile/src/lib/mostAsked.ts on the native-app branch); change both.
 */
export const MOST_ASKED_PATH = '/concepts/most-asked';

/** Number, organisation, name of the exam with its year, year, and the paper's address. */
export type AskedExam = [id: number, org: string, label: string, year: number, slug: string];
/** What is asked, in how many exams, and a note when the rule has changed since. */
export type AskedPoint = [point: string, exams: number, note: string];
type Place = { book: string; label: string; exams: number[] };
export type AskedRule = Place & { key: string; title: string; questions: number; chapters: number; points: AskedPoint[] };
export type AskedSame = Place & { id: number; note: string; question: string; answer: string; options: string[] | null };
export type AskedSimilar = Place & { id: number; note: string; point: string; ways: [question: string, answer: string][] };

/** What most_asked() returns; null while the page is hidden from the reader. */
export type MostAskedData = {
  live: boolean; exams: AskedExam[]; rules: AskedRule[]; same: AskedSame[]; similar: AskedSimilar[]; gfr_questions: number;
};

/** What the database calls these tests, so a paused or finished one can be recognised. */
const TITLE = 'Most asked: ';
export const isMostAskedTitle = (title: string | null | undefined) => Boolean(title?.startsWith(TITLE));

export const startAsked = (key: string) => `${MOST_ASKED_PATH}/start?test=${encodeURIComponent(key)}`;
export const exams = (n: number) => `${n} ${n === 1 ? 'exam' : 'exams'}`;
/** "GFR & Procurement, Rule 149" */
export const placeOf = (x: Place) => x.book + (x.label ? `, ${x.label.replace(/^GFR Rule/, 'Rule')}` : '');
