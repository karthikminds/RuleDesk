import { ISSUES, advertHref, officialOf } from '@/lib/vacancies';
import { GROUPS, groupOf } from '@/lib/vacancyGroups';
import { statesOf } from '@/lib/vacancyPlace';
import { STATES } from '@/lib/vacancyStates';

/**
 * Every vacancy on /vacancies as JSON, for the RuleDesk Android app's Vacancies
 * screen. A new Employment News issue added to the site shows in the app too,
 * without an app update. The app works out "days left" itself, on the phone.
 */
export const dynamic = 'force-static';

export function GET() {
  return Response.json(
    {
      v: 1,
      groups: GROUPS,
      states: STATES,
      issues: ISSUES.map((i) => ({
        key: i.key, title: i.title, volume: i.volume,
        adverts: i.adverts.map((a) => ({
          ...a, group: groupOf(a), st: statesOf(a), href: advertHref(a), official: officialOf(a) ?? null,
        })),
      })),
    },
    { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=3600' } },
  );
}
