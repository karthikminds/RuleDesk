import { cache } from 'react';
import { getTraffic, getSearch, RANGES, type RangeKey, type Traffic, type Search } from '@/lib/siteStats';
import { serviceAccountEmail, type GoogleProblem } from '@/lib/google';
import { createClient } from '@/lib/supabase/server';
import SpeedTest from './SpeedTest';
import { CLARITY_PROJECT_ID, clarityOn } from '@/lib/clarity';
import { Block, Tiles, Tile, More } from './Bento';

/**
 * Site analytics blocks on the admin page: visits and behaviour from Google
 * Analytics, Google Search from Search Console, and page speed (real
 * visitors from Analytics, lab tests from PageSpeed Insights). Streams in
 * after the rest of admin, so a slow Google answer never holds the page.
 */

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');
const pct = (r: number) => `${(r * 100).toFixed(1)}%`;
function dur(sec: number) {
  const s = Math.round(sec);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}
function day(d: string) {
  // GA gives 20261219, Search Console 2026-12-19
  const iso = d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : d;
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

type ActivityRow = {
  user_id: string; started_at: string; submitted_at: string | null; score: number | null; total: number | null;
  mode: string | null; custom_title: string | null;
  papers: { code: string; title: string } | null; topic_sets: { title: string } | null;
};
type Activity = {
  signups: number; started: number; submitted: number; avgScore: number | null;
  practice: number; exam: number;
  tests: { name: string; started: number; submitted: number }[];
};

/** Since midnight IST, (range - 1) days ago. */
function sinceIst(range: RangeKey) {
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - 5.5 * 3600_000 - (Number(range) - 1) * 86400_000).toISOString();
}

/** What signed-in students did, from the site's own database (not Google). */
async function getActivity(range: RangeKey): Promise<Activity | null> {
  const supabase = await createClient();
  const since = sinceIst(range);
  const [{ data, error }, { data: admins }] = await Promise.all([
    supabase.from('attempts')
      .select('user_id,started_at,submitted_at,score,total,mode,custom_title,papers(code,title),topic_sets(title)')
      .gte('started_at', since).order('started_at', { ascending: false }).limit(5000),
    supabase.from('profiles').select('id').eq('is_admin', true),
  ]);
  if (error) return null;
  // Admin accounts (yours) are left out, like the admin pages in Analytics.
  const adminIds = (admins ?? []).map((a) => a.id as string);
  let signupQuery = supabase.from('profiles').select('id', { count: 'exact', head: true })
    .gte('created_at', since);
  if (adminIds.length) signupQuery = signupQuery.not('id', 'in', `(${adminIds.join(',')})`);
  const { count: signups } = await signupQuery;
  const skip = new Set(adminIds);
  const rows = ((data ?? []) as unknown as ActivityRow[]).filter((r) => !skip.has(r.user_id));
  const done = rows.filter((r) => r.submitted_at && r.total);
  const byTest = new Map<string, { name: string; started: number; submitted: number }>();
  for (const r of rows) {
    const name = r.papers ? `${r.papers.code} · ${r.papers.title}`
      : r.custom_title ? `Mock · ${r.custom_title}` : `Topic-wise · ${r.topic_sets?.title ?? ''}`;
    const t = byTest.get(name) ?? { name, started: 0, submitted: 0 };
    t.started += 1;
    if (r.submitted_at) t.submitted += 1;
    byTest.set(name, t);
  }
  return {
    signups: signups ?? 0,
    started: rows.length,
    submitted: rows.filter((r) => r.submitted_at).length,
    avgScore: done.length ? done.reduce((n, r) => n + (r.score ?? 0) / (r.total || 1), 0) / done.length : null,
    practice: rows.filter((r) => r.mode === 'practice').length,
    exam: rows.filter((r) => r.mode !== 'practice').length,
    tests: [...byTest.values()].sort((x, y) => y.started - x.started).slice(0, 10),
  };
}

type SearchRow = { place: string; query: string; searches: number; last_at: string; last_results: number };
const PLACE: Record<string, string> = { papers: 'Papers', vacancies: 'Vacancies', concepts: 'Topics & concepts', search: 'Whole site' };

/** Site searches from the database (public.search_log), admins' own left out. */
async function getSearches(range: RangeKey): Promise<SearchRow[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('search_summary', { p_since: sinceIst(range) });
  if (error) return null;
  return (data ?? []) as SearchRow[];
}

function Bars({ points, label }: { points: { date: string; value: number }[]; label: string }) {
  if (points.length < 2) return null;
  const max = Math.max(1, ...points.map((p) => p.value));
  return (
    <figure className="mt-4">
      <figcaption className="text-sm font-semibold">{label}, by day</figcaption>
      <div className="mt-2 flex items-end gap-[2px] h-28 border-b border-line" role="img" aria-label={`${label} by day`}>
        {points.map((p) => (
          <div key={p.date} className="flex-1 h-full flex items-end group relative" title={`${day(p.date)}: ${fmt(p.value)}`}>
            <div
              className="w-full rounded-t bg-brand group-hover:opacity-80"
              style={{ height: `${Math.max(p.value > 0 ? 3 : 0, (p.value / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted mt-1">
        <span>{day(points[0].date)}</span>
        <span>highest {fmt(max)}</span>
        <span>{day(points[points.length - 1].date)}</span>
      </div>
    </figure>
  );
}

function Table({ head, rows, empty = 'No data yet.', textCols = 1 }: { head: string[]; rows: (string | number)[][]; empty?: string; textCols?: number }) {
  if (rows.length === 0) return <p className="text-sm text-muted mt-1">{empty}</p>;
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted">
          <tr>
            {head.map((h, i) => (
              <th key={h} className={`py-1.5 pr-3 font-semibold ${i >= textCols ? 'text-right' : ''}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={`py-1.5 pr-3 ${j < textCols ? 'break-all' : 'text-right whitespace-nowrap tabular-nums'}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Problem({ what, p, account }: { what: string; p: GoogleProblem; account: string | null }) {
  const steps: Record<GoogleProblem['kind'], string> = {
    not_setup: 'The Worker has no Google service account key.',
    api_off: `The ${what} API is not turned on in Google Cloud project RuleDesk (ruledesk-517115).`,
    no_access: `The site's service account has not been given access in ${what} yet.`,
    error: `${what} did not answer this time. Reload the page to try again.`,
  };
  return (
    <div className="mt-3 rounded-xl border border-line bg-warn-soft p-4 text-sm">
      <p className="font-semibold">{steps[p.kind]}</p>
      {p.kind === 'no_access' && account && (
        <p className="mt-1">
          Add <code className="break-all">{account}</code> as a{' '}
          {what === 'Search Console' ? 'Restricted user (Settings, Users and permissions)' : 'Viewer (Admin, Property access management)'}.
        </p>
      )}
      <p className="mt-1 text-xs text-muted break-all">{p.detail}</p>
    </div>
  );
}

const VITAL_INFO: Record<string, { label: string; good: number; poor: number; unit: 'ms' | 'cls' }> = {
  LCP: { label: 'Largest contentful paint', good: 2500, poor: 4000, unit: 'ms' },
  INP: { label: 'Interaction to next paint', good: 200, poor: 500, unit: 'ms' },
  CLS: { label: 'Layout shift', good: 100, poor: 250, unit: 'cls' },
  FCP: { label: 'First contentful paint', good: 1800, poor: 3000, unit: 'ms' },
  TTFB: { label: 'Time to first byte', good: 800, poor: 1800, unit: 'ms' },
};

function VitalsBlock({ vitals }: { vitals: Traffic['vitals'] }) {
  const any = vitals.some((v) => v.count > 0);
  return (
    <div>
      <h4 className="font-semibold text-sm">Real visitors&rsquo; page speed</h4>
      <p className="text-xs text-muted">Average of what visitors&rsquo; own browsers measured, sent to Analytics from 20 Dec 2026.</p>
      {!any ? (
        <p className="text-sm text-muted mt-1">No speed readings yet. They appear once visitors open pages.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line text-sm">
          {vitals.map((v) => {
            const info = VITAL_INFO[v.name];
            const rating = v.count === 0 ? null : v.avg <= info.good ? 'Good' : v.avg <= info.poor ? 'Needs work' : 'Poor';
            const tone = rating === 'Good' ? 'text-ok' : rating === 'Poor' ? 'text-bad' : 'text-warn';
            const shown = v.count === 0 ? '-' : info.unit === 'cls' ? (v.avg / 1000).toFixed(3) : `${fmt(v.avg)} ms`;
            return (
              <li key={v.name} className="py-1.5 flex gap-3 items-baseline">
                <span className="flex-1">{info.label} <span className="text-muted">({v.name})</span></span>
                <span className="tabular-nums font-semibold">{shown}</span>
                <span className={`w-24 text-right text-xs ${rating ? tone : 'text-muted'}`}>{rating ?? 'no data'}</span>
                <span className="w-20 text-right text-xs text-muted">{fmt(v.count)} readings</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function HourBars({ hours }: { hours: { hour: number; sessions: number }[] }) {
  const max = Math.max(1, ...hours.map((h) => h.sessions));
  const label = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;
  return (
    <figure className="mt-2">
      <div className="flex items-end gap-[2px] h-24 border-b border-line" role="img" aria-label="Visits by hour of day, IST">
        {hours.map((h) => (
          <div key={h.hour} className="flex-1 h-full flex items-end group" title={`${label(h.hour)}: ${fmt(h.sessions)} visits`}>
            <div className="w-full rounded-t bg-brand group-hover:opacity-80"
              style={{ height: `${Math.max(h.sessions > 0 ? 3 : 0, (h.sessions / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted mt-1">
        <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span>
      </div>
    </figure>
  );
}
// One read of each source per page load, shared by the blocks below.
const trafficOf = cache((r: RangeKey) => getTraffic(r));
const searchOf = cache((r: RangeKey) => getSearch(r));
const activityOf = cache((r: RangeKey) => getActivity(r));
const searchesOf = cache((r: RangeKey) => getSearches(r));

const period = (range: RangeKey) => (range === '1' ? 'today' : `last ${RANGES[range]}`);

/** Overview: visits in the chosen period. */
export async function TrafficSummary({ range }: { range: RangeKey }) {
  const traffic = await trafficOf(range);
  return (
    <Block span={8} id="traffic" title={`Traffic, ${period(range)}`} note="Google Analytics">
      {traffic.ok ? (() => {
        const t = traffic.data; const tt = t.totals;
        return (
          <>
            <Tiles>
              <Tile label="Live now" value={fmt(t.realtime.users)} note="last 30 minutes" tone="ok" />
              <Tile label="Visitors" value={fmt(tt.users)} />
              <Tile label="New visitors" value={fmt(tt.newUsers)} />
              <Tile label="Visits" value={fmt(tt.sessions)} />
              <Tile label="Page views" value={fmt(tt.views)} />
            </Tiles>
            <Bars label="Visitors" points={t.daily.map((d) => ({ date: d.date, value: d.users }))} />
            {t.realtime.pages.length > 0 && (
              <p className="text-sm">
                <span className="font-semibold">Open right now:</span>{' '}
                {t.realtime.pages.map((p) => `${p.name} (${p.users})`).join(', ')}
              </p>
            )}
          </>
        );
      })() : <Problem what="Google Analytics" p={traffic.problem} account={serviceAccountEmail()} />}
      <p className="text-xs text-muted">
        Refreshed every few minutes; admin pages are never counted.
        {clarityOn() && (
          <>
            {' '}Heatmaps and replays of visits:{' '}
            <a className="text-brand underline" target="_blank" rel="noopener noreferrer"
              href={`https://clarity.microsoft.com/projects/view/${CLARITY_PROJECT_ID}/dashboard`}>
              Microsoft Clarity
            </a>.
          </>
        )}
      </p>
    </Block>
  );
}

function BehaviourBlock({ t, range }: { t: Traffic; range: RangeKey }) {
  const tt = t.totals; const b = t.behaviour;
  return (
    <Block span={6} title="Visitor behaviour" note={period(range)}>
      <Tiles>
        <Tile label="Engaged visits" value={pct(tt.engagementRate)} note="10s+, 2+ pages or acted" />
        <Tile label="Left at once" value={pct(tt.bounceRate)} note="bounce rate" />
        <Tile label="Time per visitor" value={dur(tt.engagementSecPerUser)} />
        <Tile label="Pages per visit" value={tt.viewsPerSession.toFixed(1)} />
      </Tiles>
      <div>
        <h4 className="font-semibold text-sm">Busiest hours (IST)</h4>
        <HourBars hours={b.hours} />
        {b.weekdays.length > 0 && (
          <p className="text-xs text-muted mt-2">
            Visits by day: {b.weekdays.map((d) => `${d.day} ${fmt(d.sessions)}`).join(', ')}
          </p>
        )}
      </div>
      <Table head={['Visitor', 'Visitors', 'Visits', 'Engaged', 'Avg visit']}
        rows={b.visitorTypes.map((v) => [v.name, fmt(v.users), fmt(v.sessions), pct(v.engagementRate), dur(v.avgSessionSec)])} />
    </Block>
  );
}

function PagesBlock({ t }: { t: Traffic }) {
  const b = t.behaviour;
  const viewsOf = new Map(t.pages.map((p) => [p.path, p.views]));
  return (
    <Block span={6} title="Pages" note="views, visitors and time">
      <Table head={['Most-viewed page', 'Views', 'Visitors', 'Avg time']}
        rows={t.pages.slice(0, 8).map((p) => [p.path, fmt(p.views), fmt(p.users), dur(p.avgSec)])} />
      <More label="Show first pages, actions, scrolling, moves and clicks">
        <div>
          <h4 className="font-semibold">All most-viewed pages</h4>
          <Table head={['Page', 'Views', 'Visitors', 'Avg time']}
            rows={t.pages.map((p) => [p.path, fmt(p.views), fmt(p.users), dur(p.avgSec)])} />
        </div>
        <div>
          <h4 className="font-semibold">First page of a visit</h4>
          <Table head={['Landing page', 'Visits', 'Engaged']}
            rows={t.landing.map((p) => [p.path || '(not set)', fmt(p.sessions), pct(p.engagementRate)])} />
        </div>
        <div>
          <h4 className="font-semibold">What visitors did</h4>
          <Table head={['Event', 'Count']} rows={t.events.map((e) => [e.name, fmt(e.count)])} />
        </div>
        <div>
          <h4 className="font-semibold">Pages read to the bottom</h4>
          <p className="text-xs text-muted">Times a visitor scrolled 90% down the page.</p>
          <Table head={['Page', 'Read to bottom', 'Of views']}
            rows={b.scrolled.map((x) => {
              const v = viewsOf.get(x.path);
              return [x.path, fmt(x.count), v ? pct(Math.min(1, x.count / v)) : '-'];
            })}
            empty="No full-page scrolls yet." />
        </div>
        <div>
          <h4 className="font-semibold">Moves between pages</h4>
          <Table head={['From', 'To', 'Times']} textCols={2}
            rows={b.moves.map((m) => [m.from, m.to, fmt(m.views)])}
            empty="No moves between pages yet." />
        </div>
        <div>
          <h4 className="font-semibold">Most-opened papers</h4>
          <Table head={['Paper page', 'Views', 'Visitors']}
            rows={b.papers.map((p) => [p.path.replace('/paper/', ''), fmt(p.views), fmt(p.users)])}
            empty="No paper pages opened yet." />
        </div>
        <div>
          <h4 className="font-semibold">Searches on the site (Analytics)</h4>
          <Table head={['Searched for', 'Times']} rows={b.searches.map((x) => [x.term, fmt(x.count)])}
            empty="No searches on the site yet." />
        </div>
        <div>
          <h4 className="font-semibold">Links clicked to other sites</h4>
          <Table head={['Link', 'Clicks']} rows={b.outbound.map((o) => [o.url, fmt(o.count)])}
            empty="No clicks to other sites yet." />
        </div>
      </More>
    </Block>
  );
}

function SourcesBlock({ t }: { t: Traffic }) {
  return (
    <Block span={4} title="Where visitors come from">
      <Table head={['Channel', 'Visits']} rows={t.channels.map((c) => [c.name, fmt(c.sessions)])} />
      <Table head={['Device', 'Visitors']} rows={t.devices.map((c) => [c.name, fmt(c.users)])} />
      <More label="Show source, country and city">
        <Table head={['Source', 'Visits']} rows={t.sources.map((c) => [c.name, fmt(c.sessions)])} />
        <Table head={['Country', 'Visitors']} rows={t.countries.map((c) => [c.name, fmt(c.users)])} />
        <Table head={['City', 'Visitors']} rows={t.cities.map((c) => [c.name, fmt(c.users)])} />
      </More>
    </Block>
  );
}

function SiteSearchBlock({ rows }: { rows: SearchRow[] | null }) {
  const when = (t: string) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  const total = (rows ?? []).reduce((n, r) => n + Number(r.searches), 0);
  const none = (rows ?? []).filter((r) => r.last_results === 0);
  const few = (rows ?? []).filter((r) => r.place === 'papers' && r.last_results >= 1 && r.last_results <= 2).slice(0, 15);
  const top = (rows ?? []).slice(0, 10);
  return (
    <Block span={4} id="site-searches" title="Searches on RuleDesk" note={rows ? `${fmt(total)} in this period` : undefined}>
      {!rows ? <p className="text-sm text-muted">Could not read searches from the database this time.</p> : (
        <>
          <h4 className="font-semibold text-sm">Searches that found nothing</h4>
          <Table head={['Searched for', 'Where', 'Times', 'Last']} textCols={2}
            rows={none.slice(0, 8).map((r) => [r.query, PLACE[r.place] ?? r.place, fmt(Number(r.searches)), when(r.last_at)])}
            empty="None yet." />
          <More label="Show more searches">
            {none.length > 8 && (
              <div>
                <h4 className="font-semibold">All searches that found nothing</h4>
                <Table head={['Searched for', 'Where', 'Times', 'Last']} textCols={2}
                  rows={none.slice(0, 25).map((r) => [r.query, PLACE[r.place] ?? r.place, fmt(Number(r.searches)), when(r.last_at)])} />
              </div>
            )}
            <div>
              <h4 className="font-semibold">Paper searches that found only one or two</h4>
              <Table head={['Searched for', 'Papers', 'Times', 'Last']}
                rows={few.map((r) => [r.query, fmt(r.last_results), fmt(Number(r.searches)), when(r.last_at)])}
                empty="None yet." />
            </div>
            <div>
              <h4 className="font-semibold">Most searched</h4>
              <Table head={['Searched for', 'Where', 'Times', 'Results']} textCols={2}
                rows={top.map((r) => [r.query, PLACE[r.place] ?? r.place, fmt(Number(r.searches)), fmt(r.last_results)])}
                empty="No searches yet." />
            </div>
          </More>
          <p className="text-xs text-muted">
            Recorded from 20 Dec 2026: the words, where they were typed and how many results they found, never who searched.
            Your own searches are left out.
          </p>
        </>
      )}
    </Block>
  );
}

function GoogleBlock({ s }: { s: Search }) {
  const tt = s.totals;
  return (
    <Block span={4} title="Google Search" note="Search Console">
      <Tiles cols={2}>
        <Tile label="Clicks from Google" value={fmt(tt.clicks)} />
        <Tile label="Times shown" value={fmt(tt.impressions)} />
        <Tile label="Click rate" value={pct(tt.ctr)} />
        <Tile label="Average position" value={tt.position ? tt.position.toFixed(1) : '-'} />
      </Tiles>
      <More label="Show searches, pages, devices and sitemaps">
        <Bars label="Times shown in Google" points={s.daily.map((d) => ({ date: d.date, value: d.impressions }))} />
        <div>
          <h4 className="font-semibold">Searches people used</h4>
          <Table head={['Search', 'Clicks', 'Shown', 'Position']}
            rows={s.queries.map((q) => [q.key, fmt(q.clicks), fmt(q.impressions), q.position.toFixed(1)])}
            empty="No searches yet. A new site takes a few days to appear." />
        </div>
        <div>
          <h4 className="font-semibold">Pages shown in Google</h4>
          <Table head={['Page', 'Clicks', 'Shown', 'Position']}
            rows={s.pages.map((q) => [q.key.replace('https://ruledesk.in', '') || '/', fmt(q.clicks), fmt(q.impressions), q.position.toFixed(1)])}
            empty="No pages shown yet." />
        </div>
        <div>
          <h4 className="font-semibold">Device</h4>
          <Table head={['Device', 'Clicks', 'Shown']}
            rows={s.devices.map((d) => [d.key.toLowerCase(), fmt(d.clicks), fmt(d.impressions)])} />
        </div>
        <div>
          <h4 className="font-semibold">Sitemaps</h4>
          <Table head={['Sitemap', 'Pages', 'Errors', 'Last read']}
            rows={s.sitemaps.map((m) => [m.path.replace('https://ruledesk.in', ''), fmt(m.submitted), fmt(m.errors),
              m.lastDownloaded ? new Date(m.lastDownloaded).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'not yet'])} />
        </div>
      </More>
      <p className="text-xs text-muted">
        {day(s.from)} to {day(s.to)}. Google adds search data 2 to 3 days late, so the last days are usually empty.
      </p>
    </Block>
  );
}

/** "Traffic and search" group: everything from Google plus site searches and speed. */
export async function TrafficDetails({ range }: { range: RangeKey }) {
  const [traffic, search, searches] = await Promise.all([trafficOf(range), searchOf(range), searchesOf(range)]);
  const account = serviceAccountEmail();
  return (
    <>
      {traffic.ok ? (
        <>
          <BehaviourBlock t={traffic.data} range={range} />
          <PagesBlock t={traffic.data} />
          <SourcesBlock t={traffic.data} />
        </>
      ) : (
        <Block span={12} title="Visitor behaviour"><Problem what="Google Analytics" p={traffic.problem} account={account} /></Block>
      )}
      <SiteSearchBlock rows={searches} />
      {search.ok ? <GoogleBlock s={search.data} /> : (
        <Block span={4} title="Google Search"><Problem what="Search Console" p={search.problem} account={account} /></Block>
      )}
      <Block span={12} id="speed" title="Site speed">
        <div className="grid gap-6 lg:grid-cols-2">
          {traffic.ok ? <VitalsBlock vitals={traffic.data.vitals} /> : (
            <p className="text-sm text-muted">Real visitors&rsquo; speed shows here once Google Analytics is connected.</p>
          )}
          <SpeedTest />
        </div>
      </Block>
    </>
  );
}

/** Students group: what signed-in students did in the period (database, not Google). */
export async function StudentActivity({ range }: { range: RangeKey }) {
  const a = await activityOf(range);
  return (
    <Block span={4} title="What signed-in students did" note={period(range)}>
      {!a ? <p className="text-sm text-muted">Could not read tests from the database this time.</p> : (
        <>
          <Tiles cols={2}>
            <Tile label="Tests started" value={fmt(a.started)} note={`${fmt(a.practice)} practice, ${fmt(a.exam)} exam`} />
            <Tile label="Finished" value={a.started ? pct(a.submitted / a.started) : '-'} note={`${fmt(a.submitted)} submitted`} />
            <Tile label="Average score" value={a.avgScore === null ? '-' : pct(a.avgScore)} note="submitted tests" />
            <Tile label="New accounts" value={fmt(a.signups)} />
          </Tiles>
          <h4 className="font-semibold text-sm">Most-taken tests</h4>
          <Table head={['Test', 'Started', 'Submitted']} rows={a.tests.map((x) => [x.name, fmt(x.started), fmt(x.submitted)])}
            empty="No tests taken in this period." />
          <p className="text-xs text-muted">From the site&rsquo;s own database. Admin accounts are not counted.</p>
        </>
      )}
    </Block>
  );
}

export function LoadingBlock({ title, span = 4 }: { title: string; span?: 4 | 8 | 12 }) {
  return (
    <Block span={span} title={title}>
      <p className="text-sm text-muted">Loading&hellip;</p>
    </Block>
  );
}
