import { nameParts, shortName } from '@/lib/shortName';
import type { VacancyItem } from '@/lib/vacancyList';

/** The institution's short name in the small box in front of a row. */
export function ShortBox({ org }: { org: string }) {
  return <span className="nl-sn">{shortName(org)}</span>;
}

/** An organisation's name on one line; a long one keeps the city at its end in view. */
function OrgName({ org }: { org: string }) {
  const [head, city] = nameParts(org);
  if (!city) return <b>{head}</b>;
  return <b className="nl-cut"><i>{head}</i><i>{city}</i></b>;
}

/** What one vacancy row holds; the page decides whether it is a link or opens the details. */
export function VacancyCells({ v, showCount = false }: { v: VacancyItem; showCount?: boolean }) {
  return (
    <>
      <ShortBox org={v.org} />
      <span className="nl-ln"><OrgName org={v.org} /><span>{v.post}</span></span>
      {showCount && <span className="nl-ct">{v.count}</span>}
      <span className={`nl-wh nl-${v.tone}`}><span className="sr-only">Last date: </span>{v.date}</span>
    </>
  );
}
