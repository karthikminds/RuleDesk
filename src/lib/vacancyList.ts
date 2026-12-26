import {
  ALL_ADVERTS, ISSUES, advertHref, issueOf, statusOf, type Advert,
} from './vacancies';
import { groupOf, postCount, type GroupKey } from './vacancyGroups';
<<<<<<< HEAD
import { placeText, statesOf } from './vacancyPlace';
=======
import { statesOf } from './vacancyPlace';
>>>>>>> vacancy-page
import { searchText } from './searchWords';
import { shortName } from './shortName';

/** Where a vacancy's last date stands; the list is grouped in this order. */
export type Bucket = 'week' | 'later' | 'days' | 'notice' | 'closed';
export const BUCKETS: Record<Bucket, string> = {
  week: 'Closing in 7 days',
  later: 'Closing later',
  days: 'Days counted from the Employment News date',
  notice: 'Last date is in the notice',
  closed: 'Closed',
};
const ORDER: Bucket[] = ['week', 'later', 'days', 'notice', 'closed'];

/** One vacancy as the lists show it (plain data, so it can go to the browser). */
export type VacancyItem = {
  key: string; href: string; org: string; post: string;
  /** '60 posts', or '' when the advert gives no number. */
  count: string;
  /** Last date in short: '24 Dec', '21 days', 'Walk-in' or 'Notice'. */
  date: string;
  tone: 'bad' | 'warn' | 'plain' | 'muted';
  bucket: Bucket;
  /** Days left for a fixed last date, else null. */
  left: number | null;
<<<<<<< HEAD
  tag: string;
  last: string; vac: string; elig: string; age: string; source: string;
  group: GroupKey; steno: boolean;
  /** State codes of its posts, and the same in words. */
  states: string[]; place: string;
=======
  group: GroupKey;
  /** State codes of its posts. */
  states: string[];
>>>>>>> vacancy-page
  /** What a search looks through. */
  text: string;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NUMBER_WORDS: Record<string, number> = { four: 4, six: 6 };

/** The advert as a list item, and its place inside its bucket. */
function toItem(a: Advert, today: string): [VacancyItem, number] {
  const issue = issueOf(a);
  const { days } = statusOf(a, today);
  let bucket: Bucket;
  let date: string;
  let tone: VacancyItem['tone'] = 'muted';
  let sort = 0;

  if (a.close && days !== null) {
    date = `${Number(a.close.slice(8))} ${MONTHS[Number(a.close.slice(5, 7)) - 1]}`;
    bucket = days < 0 ? 'closed' : days <= 7 ? 'week' : 'later';
    tone = days < 0 ? 'muted' : days <= 1 ? 'bad' : days <= 7 ? 'warn' : 'plain';
    sort = days;
  } else {
    const m = /whichever/.test(a.last) ? null
      : /(\d+)(?:th)? (day)s?\b/.exec(a.last) ?? /(\d+|four|six) (weeks)/.exec(a.last);
    if (m) {
      const q = NUMBER_WORDS[m[1]] ?? Number(m[1]);
      const weeks = m[2] === 'weeks';
      bucket = 'days';
      date = `${q} ${weeks ? 'weeks' : 'days'}`;
      // An older issue's days started earlier.
      sort = (weeks ? q * 7 : q) - ISSUES.indexOf(issue) * 7;
    } else {
      bucket = 'notice';
      date = /^walk-in/i.test(a.last) ? 'Walk-in' : 'Notice';
    }
  }

  const states = statesOf(a);
  return [{
    key: `${issue.key}-${a.n}`, href: advertHref(a), org: a.org, post: a.post,
<<<<<<< HEAD
    count: postCount(a.vac) ?? '', date, tone, bucket, left: a.close ? days : null, tag,
    last: a.last, vac: a.vac, elig: a.elig, age: a.age,
    source: `${issue.title}, page ${a.page}`,
    group: groupOf(a), steno: a.star,
    states, place: placeText(states, true),
=======
    count: postCount(a.vac) ?? '', date, tone, bucket, left: a.close ? days : null,
    group: groupOf(a), states: statesOf(a),
>>>>>>> vacancy-page
    text: searchText(a.org, a.post, shortName(a.org)),
  }, sort];
}

/** Every vacancy of every issue, closing soonest first. */
export function vacancyItems(today: string): VacancyItem[] {
  return ALL_ADVERTS.map((a) => toItem(a, today))
    .sort(([x, i], [y, j]) => ORDER.indexOf(x.bucket) - ORDER.indexOf(y.bucket) || i - j)
    .map(([item]) => item);
}
