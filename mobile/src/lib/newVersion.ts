import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { SITE } from './supabase';

/**
 * The app comes from ruledesk.in and not from a store, so nothing on the phone
 * says when a new version is out. The website says it in /api/app/version
 * (from its src/lib/androidApp.ts); the app asks when it opens and when it
 * comes back to the screen, at most every 6 hours, and shows a line on Home and
 * in Me. Small changes still arrive by themselves (updates.ts).
 */
export type NewVersion = {
  version: string;
  /** Too old to go on working: the notice can't be put off. */
  must: boolean;
};

const EVERY_MS = 6 * 3600_000;
const LATER_MS = 3 * 86400_000;
const SEEN = 'rd:new-version';
const LATER = 'rd:new-version-later';

export const appVersion = Constants.expoConfig?.version ?? '';

/** Whether version a is newer than b, number by number: 2.10.0 is newer than 2.9.1. */
export function isNewer(a: string, b: string): boolean {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  if ([...x, ...y].some(Number.isNaN)) return false;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
}

/** What the website answered, against the version on this phone. */
export function readAnswer(answer: unknown, mine = appVersion): NewVersion | null {
  const a = answer as { version?: unknown; oldest?: unknown } | null;
  if (typeof a?.version !== 'string' || !isNewer(a.version, mine)) return null;
  return { version: a.version, must: typeof a.oldest === 'string' && isNewer(a.oldest, mine) };
}

let found: NewVersion | null = null;
let putOff = false;
let askedAt = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());

/** Quiet when there is no internet or no answer: the last answer stays. */
async function ask() {
  if (Date.now() - askedAt < EVERY_MS) return;
  const before = askedAt;
  askedAt = Date.now();
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 8000);
  try {
    const res = await fetch(`${SITE}/api/app/version`, { signal: stop.signal });
    if (!res.ok) throw new Error('no answer');
    const answer: unknown = await res.json();
    found = readAnswer(answer);
    await AsyncStorage.setItem(SEEN, JSON.stringify(answer));
    await readLater();
    tell();
  } catch {
    askedAt = before;
  } finally {
    clearTimeout(timer);
  }
}

async function readLater() {
  const [version, at] = ((await AsyncStorage.getItem(LATER)) ?? '').split('|');
  putOff = Boolean(found && !found.must && version === found.version && Date.now() - Number(at) < LATER_MS);
}

/** Called once, from the root of the app. */
export function useVersionCheck() {
  useEffect(() => {
    // What the website said last time shows at once, also without internet.
    void AsyncStorage.getItem(SEEN).then(async (kept) => {
      if (!kept || found) return;
      found = readAnswer(JSON.parse(kept));
      await readLater();
      tell();
    }).catch(() => {});
    const first = setTimeout(() => void ask(), 3000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void ask(); });
    return () => { clearTimeout(first); sub.remove(); };
  }, []);
}

/** The newer version, if there is one, and whether "Later" was pressed for it in the last 3 days. */
export function useNewVersion() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const f = () => redraw((n) => n + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  const later = useCallback(() => {
    if (!found) return;
    putOff = true;
    tell();
    void AsyncStorage.setItem(LATER, `${found.version}|${Date.now()}`).catch(() => {});
  }, []);
  return { found, putOff, later };
}

/**
 * The download page, in the phone's own browser: a download started in the
 * small browser inside the app stops when that is closed.
 */
export async function openDownload() {
  const url = `${SITE}/download`;
  try {
    await Linking.openURL(url);
  } catch {
    await WebBrowser.openBrowserAsync(url);
  }
}
