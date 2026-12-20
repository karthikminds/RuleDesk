import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getCloudflareContext } from '@opennextjs/cloudflare';

/**
 * Short-lived copies of data that is the same for every visitor (published
 * papers, organisations, topic sets, the site switches as a signed-out
 * visitor sees them). The database is in Tokyo, so each question to it costs
 * 0.2 to 0.5 s; most page views can now skip it.
 *
 * A copy is fresh for a minute. After that the next visitor still gets it at
 * once (for up to half an hour) while a new one is fetched in the background,
 * so a change made in admin shows from the next page view after that. Copies live in the
 * Worker's memory and in Cloudflare's cache for this data centre. Errors are
 * never stored: a failed fetch is tried again on the next visit.
 */

const FRESH_MS = 60_000;
const KEEP_MS = 30 * 60_000;
const VERSION = 'v2';

type Entry = { at: number; value: unknown };
// Only plain data is kept between visits; a Worker must not share a pending
// fetch or a client between two visitors' requests.
const memory = new Map<string, Entry>();

/** A client with no session, so what it reads is what any signed-out visitor may read. */
export function anonClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
}

function edgeCache(): Cache | null {
  const c = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  return c ?? null;
}

function cacheUrl(key: string) {
  return `https://public-cache.ruledesk.in/${VERSION}/${encodeURIComponent(key)}`;
}

export function later(work: Promise<unknown>) {
  const quiet = work.catch(() => {});
  try {
    getCloudflareContext().ctx.waitUntil(quiet);
  } catch {
    // Not on Cloudflare (local dev): the promise just runs on its own.
  }
}

async function readEdge(key: string): Promise<Entry | null> {
  const cache = edgeCache();
  if (!cache) return null;
  try {
    const res = await cache.match(cacheUrl(key));
    if (!res) return null;
    return (await res.json()) as Entry;
  } catch {
    return null;
  }
}

function writeEdge(key: string, entry: Entry) {
  const cache = edgeCache();
  if (!cache) return;
  const res = new Response(JSON.stringify(entry), {
    headers: {
      'content-type': 'application/json',
      'cache-control': `public, max-age=${Math.floor(KEEP_MS / 1000)}`,
    },
  });
  later(cache.put(cacheUrl(key), res));
}

async function refresh<T>(key: string, load: () => Promise<T>): Promise<T> {
  const value = await load();
  const entry = { at: Date.now(), value };
  memory.set(key, entry);
  writeEdge(key, entry);
  return value;
}

/**
 * The stored copy for `key`, or `load()` when there is none. `load` must throw
 * on a database error, so that an empty answer is never kept for a minute.
 */
export async function publicCached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  let entry = memory.get(key);
  if (!entry || now - entry.at > KEEP_MS) {
    const fromEdge = await readEdge(key);
    if (fromEdge && now - fromEdge.at <= KEEP_MS) {
      entry = fromEdge;
      memory.set(key, fromEdge);
    } else {
      entry = undefined;
    }
  }
  if (!entry) return refresh(key, load);
  if (now - entry.at > FRESH_MS) later(refresh(key, load));
  return entry.value as T;
}

/** Throws when a Supabase answer carries an error, so the error isn't cached. */
export function must<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data;
}
