import { googleToken, problemFrom, type GoogleProblem } from './google';

/**
 * Site analytics for the admin page, read with the service account:
 *   - Google Analytics 4 (property RuleDesk.in) for visits and behaviour,
 *     including real visitors' page speed (sent by src/components/WebVitals.tsx),
 *   - Search Console (https://ruledesk.in/) for Google Search clicks and queries,
 *   - PageSpeed Insights for a lab speed test of one page.
 * Server-only. Answers are kept for a few minutes so reloading admin is cheap.
 */

export const GA_PROPERTY_ID = '570992112';
export const GSC_SITE = 'https://ruledesk.in/';

export const RANGES = { '1': 'Today', '7': '7 days', '28': '28 days', '90': '90 days' } as const;
export type RangeKey = keyof typeof RANGES;
export const toRange = (v: string | undefined): RangeKey =>
  v && v in RANGES ? (v as RangeKey) : '7';

type Result<T> = { ok: true; data: T } | { ok: false; problem: GoogleProblem };
const NOT_SETUP: GoogleProblem = { kind: 'not_setup', detail: 'GOOGLE_SERVICE_ACCOUNT_KEY is not set on the Worker.' };

// ---------- small cache (Worker memory + this data centre's cache) ----------

const memory = new Map<string, { at: number; value: unknown }>();

async function cached<T>(key: string, ttlMs: number, load: () => Promise<Result<T>>): Promise<Result<T>> {
  const now = Date.now();
  const hit = memory.get(key);
  if (hit && now - hit.at < ttlMs) return hit.value as Result<T>;
  const edge = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const url = `https://admin-stats.ruledesk.in/v1/${encodeURIComponent(key)}`;
  if (edge) {
    try {
      const res = await edge.match(url);
      if (res) {
        const entry = (await res.json()) as { at: number; value: Result<T> };
        if (now - entry.at < ttlMs) {
          memory.set(key, entry);
          return entry.value;
        }
      }
    } catch {
      // ignore cache trouble
    }
  }
  const value = await load();
  if (value.ok) {
    const entry = { at: now, value };
    memory.set(key, entry);
    if (edge) {
      try {
        await edge.put(url, new Response(JSON.stringify(entry), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${Math.ceil(ttlMs / 1000)}` },
        }));
      } catch {
        // ignore
      }
    }
  }
  return value;
}

function asError(e: unknown): GoogleProblem {
  return { kind: 'error', detail: e instanceof Error ? e.message : String(e) };
}

// ---------- Google Analytics ----------

type GaRow = { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] };
type GaReport = { rows?: GaRow[] };

export type Traffic = {
  totals: {
    users: number; newUsers: number; sessions: number; views: number;
    engagementRate: number; bounceRate: number; avgSessionSec: number; viewsPerSession: number;
    engagementSecPerUser: number;
  };
  daily: { date: string; users: number; views: number; sessions: number }[];
  pages: { path: string; views: number; users: number; avgSec: number }[];
  landing: { path: string; sessions: number; engagementRate: number }[];
  channels: { name: string; sessions: number; users: number }[];
  sources: { name: string; sessions: number }[];
  countries: { name: string; users: number }[];
  cities: { name: string; users: number }[];
  devices: { name: string; users: number }[];
  events: { name: string; count: number }[];
  vitals: { name: string; count: number; avg: number }[];
  realtime: { users: number; pages: { name: string; users: number }[] };
  behaviour: {
    visitorTypes: { name: string; users: number; sessions: number; engagementRate: number; avgSessionSec: number }[];
    scrolled: { path: string; count: number }[];
    searches: { term: string; count: number }[];
    moves: { from: string; to: string; views: number }[];
    hours: { hour: number; sessions: number }[];
    weekdays: { day: string; sessions: number }[];
    papers: { path: string; views: number; users: number }[];
    outbound: { url: string; count: number }[];
  };
};

const VITAL_NAMES = ['LCP', 'INP', 'CLS', 'FCP', 'TTFB'];

const num = (v: string | undefined) => Number(v ?? 0) || 0;
const dims = (r: GaRow, i: number) => r.dimensionValues?.[i]?.value ?? '';
/** A name for a table row; Google leaves country and city empty when it can't tell. */
const named = (r: GaRow, i: number) => {
  const v = dims(r, i);
  return v === '' || v === '(not set)' ? 'Unknown' : v;
};
const mets = (r: GaRow, i: number) => num(r.metricValues?.[i]?.value);

function gaStart(range: RangeKey) {
  return range === '1' ? 'today' : `${Number(range) - 1}daysAgo`;
}

async function gaBatch(token: string, requests: object[]): Promise<Result<GaReport[]>> {
  const res = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${GA_PROPERTY_ID}:batchRunReports`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests }),
    },
  );
  if (!res.ok) return { ok: false, problem: await problemFrom(res) };
  const json = (await res.json()) as { reports?: GaReport[] };
  return { ok: true, data: json.reports ?? [] };
}

export function getTraffic(range: RangeKey): Promise<Result<Traffic>> {
  return cached(`ga2-${range}`, 5 * 60_000, async () => {
    try {
      const token = await googleToken('https://www.googleapis.com/auth/analytics.readonly');
      if (!token) return { ok: false, problem: NOT_SETUP };
      const dateRanges = [{ startDate: gaStart(range), endDate: 'today' }];
      const top = (dimension: string, metrics: string[], limit: number, orderBy = metrics[0]) => ({
        dateRanges,
        dimensions: [{ name: dimension }],
        metrics: metrics.map((name) => ({ name })),
        orderBys: [{ metric: { metricName: orderBy }, desc: true }],
        limit,
      });

      const onlyEvent = (name: string) => ({
        filter: { fieldName: 'eventName', stringFilter: { matchType: 'EXACT', value: name } },
      });
      const [a, b, c, rt] = await Promise.all([
        gaBatch(token, [
          {
            dateRanges,
            metrics: ['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'engagementRate',
              'bounceRate', 'averageSessionDuration', 'screenPageViewsPerSession', 'userEngagementDuration']
              .map((name) => ({ name })),
          },
          {
            dateRanges,
            dimensions: [{ name: 'date' }],
            metrics: [{ name: 'activeUsers' }, { name: 'screenPageViews' }, { name: 'sessions' }],
            orderBys: [{ dimension: { dimensionName: 'date' } }],
            limit: 100,
          },
          top('pagePath', ['screenPageViews', 'activeUsers', 'userEngagementDuration'], 15),
          top('landingPage', ['sessions', 'engagementRate'], 10),
          top('sessionDefaultChannelGroup', ['sessions', 'activeUsers'], 10),
        ]),
        gaBatch(token, [
          top('sessionSource', ['sessions'], 10),
          top('country', ['activeUsers'], 10),
          top('city', ['activeUsers'], 10),
          top('deviceCategory', ['activeUsers'], 5),
          top('eventName', ['eventCount', 'eventValue'], 40),
        ]),
        gaBatch(token, [
          top('newVsReturning', ['activeUsers', 'sessions', 'engagementRate', 'averageSessionDuration'], 5),
          { ...top('pagePath', ['eventCount'], 15), dimensionFilter: onlyEvent('scroll') },
          { ...top('searchTerm', ['eventCount'], 15), dimensionFilter: onlyEvent('view_search_results') },
          {
            dateRanges,
            dimensions: [{ name: 'pageReferrer' }, { name: 'pagePath' }],
            metrics: [{ name: 'screenPageViews' }],
            dimensionFilter: {
              filter: { fieldName: 'pageReferrer', stringFilter: { matchType: 'BEGINS_WITH', value: 'https://ruledesk.in' } },
            },
            orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
            limit: 40,
          },
          {
            dateRanges,
            dimensions: [{ name: 'hour' }],
            metrics: [{ name: 'sessions' }],
            orderBys: [{ dimension: { dimensionName: 'hour' } }],
            limit: 24,
          },
        ]),
        fetch(
          `https://analyticsdata.googleapis.com/v1beta/properties/${GA_PROPERTY_ID}:runRealtimeReport`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              dimensions: [{ name: 'unifiedScreenName' }],
              metrics: [{ name: 'activeUsers' }],
              orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }],
              limit: 5,
              metricAggregations: ['TOTAL'],
            }),
          },
        ),
      ]);
      if (!a.ok) return a;
      if (!b.ok) return b;
      if (!c.ok) return c;
      const d = await gaBatch(token, [
        {
          dateRanges,
          dimensions: [{ name: 'dayOfWeek' }],
          metrics: [{ name: 'sessions' }],
          orderBys: [{ dimension: { dimensionName: 'dayOfWeek' } }],
          limit: 7,
        },
        {
          ...top('pagePath', ['screenPageViews', 'activeUsers'], 10),
          dimensionFilter: { filter: { fieldName: 'pagePath', stringFilter: { matchType: 'BEGINS_WITH', value: '/paper/' } } },
        },
        { ...top('linkUrl', ['eventCount'], 10), dimensionFilter: onlyEvent('click') },
      ]);
      if (!d.ok) return d;
      const [visR, scrollR, searchR, moveR, hourR] = c.data;
      const [dowR, paperR, linkR] = d.data;
      const local = (u: string) => {
        try {
          const x = new URL(u);
          return x.pathname + (x.search || '');
        } catch {
          return u;
        }
      };
      const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const hourMap = new Map((hourR.rows ?? []).map((r) => [Number(dims(r, 0)), mets(r, 0)]));
      const behaviour: Traffic['behaviour'] = {
        visitorTypes: (visR.rows ?? [])
          .filter((r) => dims(r, 0) === 'new' || dims(r, 0) === 'returning')
          .map((r) => ({
            name: dims(r, 0) === 'new' ? 'New' : 'Returning',
            users: mets(r, 0), sessions: mets(r, 1), engagementRate: mets(r, 2), avgSessionSec: mets(r, 3),
          })),
        scrolled: (scrollR.rows ?? []).map((r) => ({ path: dims(r, 0), count: mets(r, 0) })),
        searches: (searchR.rows ?? [])
          .map((r) => ({ term: dims(r, 0), count: mets(r, 0) }))
          .filter((x) => x.term && x.term !== '(not set)'),
        moves: (moveR.rows ?? [])
          .map((r) => ({ from: local(dims(r, 0)), to: dims(r, 1), views: mets(r, 0) }))
          .filter((m) => m.from.split('?')[0] !== m.to && !m.from.startsWith('/admin'))
          .slice(0, 15),
        hours: Array.from({ length: 24 }, (_, h) => ({ hour: h, sessions: hourMap.get(h) ?? 0 })),
        weekdays: (dowR.rows ?? []).map((r) => ({ day: DAYS[Number(dims(r, 0))] ?? dims(r, 0), sessions: mets(r, 0) })),
        papers: (paperR.rows ?? []).map((r) => ({ path: dims(r, 0), views: mets(r, 0), users: mets(r, 1) })),
        outbound: (linkR.rows ?? []).map((r) => ({ url: dims(r, 0), count: mets(r, 0) })).filter((x) => x.url && x.url !== '(not set)'),
      };

      const [totR, dayR, pageR, landR, chanR] = a.data;
      const [srcR, ctryR, cityR, devR, evR] = b.data;
      const t = totR.rows?.[0];

      let realtime: Traffic['realtime'] = { users: 0, pages: [] };
      if (rt.ok) {
        const j = (await rt.json()) as GaReport & { totals?: GaRow[] };
        realtime = {
          users: mets(j.totals?.[0] ?? {}, 0),
          pages: (j.rows ?? []).map((r) => ({ name: dims(r, 0), users: mets(r, 0) })),
        };
      }

      const eventRows = (evR.rows ?? []).map((r) => ({ name: dims(r, 0), count: mets(r, 0), value: mets(r, 1) }));
      const data: Traffic = {
        totals: {
          users: t ? mets(t, 0) : 0,
          newUsers: t ? mets(t, 1) : 0,
          sessions: t ? mets(t, 2) : 0,
          views: t ? mets(t, 3) : 0,
          engagementRate: t ? mets(t, 4) : 0,
          bounceRate: t ? mets(t, 5) : 0,
          avgSessionSec: t ? mets(t, 6) : 0,
          viewsPerSession: t ? mets(t, 7) : 0,
          engagementSecPerUser: t && mets(t, 0) ? mets(t, 8) / mets(t, 0) : 0,
        },
        daily: (dayR.rows ?? []).map((r) => ({
          date: dims(r, 0), users: mets(r, 0), views: mets(r, 1), sessions: mets(r, 2),
        })),
        pages: (pageR.rows ?? []).map((r) => ({
          path: dims(r, 0), views: mets(r, 0), users: mets(r, 1),
          avgSec: mets(r, 1) ? mets(r, 2) / mets(r, 1) : 0,
        })),
        landing: (landR.rows ?? []).map((r) => ({ path: dims(r, 0), sessions: mets(r, 0), engagementRate: mets(r, 1) })),
        channels: (chanR.rows ?? []).map((r) => ({ name: named(r, 0), sessions: mets(r, 0), users: mets(r, 1) })),
        sources: (srcR.rows ?? []).map((r) => ({ name: named(r, 0), sessions: mets(r, 0) })),
        countries: (ctryR.rows ?? []).map((r) => ({ name: named(r, 0), users: mets(r, 0) })),
        cities: (cityR.rows ?? []).map((r) => ({ name: named(r, 0), users: mets(r, 0) })),
        devices: (devR.rows ?? []).map((r) => ({ name: dims(r, 0), users: mets(r, 0) })),
        events: eventRows.filter((e) => !VITAL_NAMES.includes(e.name)).map(({ name, count }) => ({ name, count })),
        vitals: VITAL_NAMES.map((name) => {
          const e = eventRows.find((x) => x.name === name);
          return { name, count: e?.count ?? 0, avg: e && e.count ? e.value / e.count : 0 };
        }),
        realtime,
        behaviour,
      };
      return { ok: true, data };
    } catch (e) {
      return { ok: false, problem: asError(e) };
    }
  });
}

// ---------- Search Console ----------

export type Search = {
  totals: { clicks: number; impressions: number; ctr: number; position: number };
  daily: { date: string; clicks: number; impressions: number }[];
  queries: { key: string; clicks: number; impressions: number; ctr: number; position: number }[];
  pages: { key: string; clicks: number; impressions: number; ctr: number; position: number }[];
  devices: { key: string; clicks: number; impressions: number }[];
  sitemaps: { path: string; lastDownloaded: string | null; submitted: number; errors: number; warnings: number }[];
  from: string;
  to: string;
};

type GscRow = { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number };

function istDate(offsetDays: number) {
  const d = new Date(Date.now() + 5.5 * 3600_000 - offsetDays * 86400_000);
  return d.toISOString().slice(0, 10);
}

export function getSearch(range: RangeKey): Promise<Result<Search>> {
  return cached(`gsc-${range}`, 15 * 60_000, async () => {
    try {
      const token = await googleToken('https://www.googleapis.com/auth/webmasters.readonly');
      if (!token) return { ok: false, problem: NOT_SETUP };
      const site = encodeURIComponent(GSC_SITE);
      const from = istDate(Number(range) - 1);
      const to = istDate(0);
      const query = async (dimensions: string[], rowLimit: number): Promise<Result<GscRow[]>> => {
        const res = await fetch(
          `https://searchconsole.googleapis.com/webmasters/v3/sites/${site}/searchAnalytics/query`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ startDate: from, endDate: to, dimensions, rowLimit, dataState: 'all' }),
          },
        );
        if (!res.ok) return { ok: false, problem: await problemFrom(res) };
        const j = (await res.json()) as { rows?: GscRow[] };
        return { ok: true, data: j.rows ?? [] };
      };
      const [tot, day, q, p, dev, sm] = await Promise.all([
        query([], 1), query(['date'], 100), query(['query'], 15), query(['page'], 15), query(['device'], 5),
        fetch(`https://searchconsole.googleapis.com/webmasters/v3/sites/${site}/sitemaps`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      for (const r of [tot, day, q, p, dev]) if (!r.ok) return r;
      const rows = (r: Result<GscRow[]>) => (r.ok ? r.data : []);
      let sitemaps: Search['sitemaps'] = [];
      if (sm.ok) {
        const j = (await sm.json()) as {
          sitemap?: { path: string; lastDownloaded?: string; errors?: string; warnings?: string; contents?: { submitted?: string }[] }[];
        };
        sitemaps = (j.sitemap ?? []).map((s) => ({
          path: s.path,
          lastDownloaded: s.lastDownloaded ?? null,
          submitted: (s.contents ?? []).reduce((n, c) => n + num(c.submitted), 0),
          errors: num(s.errors),
          warnings: num(s.warnings),
        }));
      }
      const t = rows(tot)[0];
      const kv = (r: GscRow) => ({ key: r.keys?.[0] ?? '', clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position });
      return {
        ok: true,
        data: {
          totals: { clicks: t?.clicks ?? 0, impressions: t?.impressions ?? 0, ctr: t?.ctr ?? 0, position: t?.position ?? 0 },
          daily: rows(day).map((r) => ({ date: r.keys?.[0] ?? '', clicks: r.clicks, impressions: r.impressions })),
          queries: rows(q).map(kv),
          pages: rows(p).map(kv),
          devices: rows(dev).map((r) => ({ key: r.keys?.[0] ?? '', clicks: r.clicks, impressions: r.impressions })),
          sitemaps,
          from,
          to,
        },
      };
    } catch (e) {
      return { ok: false, problem: asError(e) };
    }
  });
}

// ---------- PageSpeed Insights (lab test) ----------

export type Speed = {
  url: string;
  strategy: 'mobile' | 'desktop';
  score: number | null;
  metrics: { key: string; label: string; display: string; score: number | null }[];
  field: { label: string; p75: number | null; category: string | null }[];
  testedAt: string;
};

export const SPEED_PAGES = ['/', '/papers', '/vacancies', '/topic-tests'];

const LAB = [
  ['first-contentful-paint', 'First contentful paint'],
  ['largest-contentful-paint', 'Largest contentful paint'],
  ['total-blocking-time', 'Total blocking time'],
  ['cumulative-layout-shift', 'Layout shift'],
  ['speed-index', 'Speed index'],
  ['server-response-time', 'Server response'],
] as const;

const FIELD = [
  ['LARGEST_CONTENTFUL_PAINT_MS', 'Largest contentful paint (ms)'],
  ['INTERACTION_TO_NEXT_PAINT', 'Interaction to next paint (ms)'],
  ['CUMULATIVE_LAYOUT_SHIFT_SCORE', 'Layout shift (x100)'],
  ['FIRST_CONTENTFUL_PAINT_MS', 'First contentful paint (ms)'],
  ['EXPERIMENTAL_TIME_TO_FIRST_BYTE', 'Time to first byte (ms)'],
] as const;

export function getSpeed(path: string, strategy: 'mobile' | 'desktop', fresh = false): Promise<Result<Speed>> {
  const page = SPEED_PAGES.includes(path) ? path : '/';
  const key = `psi-${strategy}-${page}`;
  if (fresh) memory.delete(key);
  const ttl = fresh ? 0 : 6 * 3600_000;
  return cached(key, ttl, async () => {
    try {
      const token = await googleToken('openid');
      if (!token) return { ok: false, problem: NOT_SETUP };
      const url = `https://ruledesk.in${page}`;
      const qs = new URLSearchParams({ url, strategy, category: 'performance' });
      const res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return { ok: false, problem: await problemFrom(res) };
      const j = (await res.json()) as {
        lighthouseResult?: {
          categories?: { performance?: { score?: number | null } };
          audits?: Record<string, { displayValue?: string; score?: number | null; numericValue?: number }>;
          fetchTime?: string;
        };
        loadingExperience?: { metrics?: Record<string, { percentile?: number; category?: string }> };
      };
      const lh = j.lighthouseResult;
      const score = lh?.categories?.performance?.score;
      return {
        ok: true,
        data: {
          url,
          strategy,
          score: typeof score === 'number' ? Math.round(score * 100) : null,
          metrics: LAB.map(([k, label]) => ({
            key: k, label,
            // Server response's own text is a sentence ("Root document took 2,180 ms"); show the number.
            display: k === 'server-response-time' && typeof lh?.audits?.[k]?.numericValue === 'number'
              ? `${Math.round(lh.audits[k].numericValue!).toLocaleString('en-IN')} ms`
              : lh?.audits?.[k]?.displayValue ?? '-',
            score: lh?.audits?.[k]?.score ?? null,
          })),
          field: FIELD.map(([k, label]) => ({
            label,
            p75: j.loadingExperience?.metrics?.[k]?.percentile ?? null,
            category: j.loadingExperience?.metrics?.[k]?.category ?? null,
          })),
          testedAt: lh?.fetchTime ?? new Date().toISOString(),
        },
      };
    } catch (e) {
      return { ok: false, problem: asError(e) };
    }
  });
}
