import { ADVERT_STATES, STATES } from './vacancyStates';
import { issueOf, type Advert } from './vacancies';

/**
 * The state filter of the vacancies list. An advert belongs to each state its posts are in.
 * ALL_INDIA is for posts that can be anywhere in the country; an advert can have both.
 */
export const ALL_INDIA = 'IN';

/** State codes of an advert, with ALL_INDIA where it applies; empty when the notice gives no place. */
export function statesOf(a: Advert): string[] {
  return ADVERT_STATES[issueOf(a).key]?.[a.n]?.split(' ').filter(Boolean) ?? [];
}

<<<<<<< HEAD
/**
 * 'Telangana', 'Bihar, Jharkhand' or 'All India', in words. With `short`, a long list becomes
 * '27 states and union territories', or 'Telangana and 26 others' when Telangana is chosen.
 */
export function placeText(codes: string[], short = false, chosen = ''): string {
  if (!codes.length) return 'Not given in the notice';
  const own = codes.filter((c) => c !== ALL_INDIA);
  if (!own.length) return 'All India';
  let text = own.map((c) => STATES[c]).join(', ');
  if (short && own.length > 6) {
    text = own.includes(chosen)
      ? `${STATES[chosen]} and ${own.length - 1} other states and union territories`
      : `${own.length} states and union territories`;
  }
=======
/** 'Telangana', 'Bihar, Jharkhand' or 'All India', in words. */
export function placeText(codes: string[]): string {
  if (!codes.length) return 'Not given in the notice';
  const own = codes.filter((c) => c !== ALL_INDIA);
  if (!own.length) return 'All India';
  const text = own.map((c) => STATES[c]).join(', ');
>>>>>>> vacancy-page
  return codes.includes(ALL_INDIA) ? `${text}. Can be posted anywhere in India` : text;
}

/** The choices of the state filter, by their word in the address: ?state=andhra-pradesh. */
export const PLACE_CHOICES: { key: string; code: string; label: string }[] = [
  { key: 'all-india', code: ALL_INDIA, label: 'All India posts' },
  ...Object.entries(STATES)
    .sort(([, a], [, b]) => a.localeCompare(b))
    .map(([code, label]) => ({ key: label.toLowerCase().replace(/ /g, '-'), code, label })),
  { key: 'not-given', code: '', label: 'Place not given' },
];

/** Whether an advert with these states belongs to a choice of the filter. */
export function inPlace(codes: string[], code: string): boolean {
  return code ? codes.includes(code) : !codes.length;
}
