import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Last-seen copies of screen data, so a screen shows what it had straight away
 * (even right after the app opens) while fresh data loads in the background.
 * The database is in Tokyo, so every request from India takes a moment.
 */
type Entry = { at: number; data: unknown };
const mem = new Map<string, Entry>();
const PREFIX = 'rd-cache:';

/** The saved copy, from memory or from the phone's storage. */
export async function readCache<T>(key: string): Promise<T | null> {
  const hit = mem.get(key);
  if (hit) return hit.data as T;
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const e = JSON.parse(raw) as Entry;
    // Never mark a copy from storage as fresh: it may be from an earlier day.
    mem.set(key, { at: 0, data: e.data });
    return e.data as T;
  } catch {
    return null;
  }
}

export function writeCache(key: string, data: unknown) {
  const e = { at: Date.now(), data };
  mem.set(key, e);
  AsyncStorage.setItem(PREFIX + key, JSON.stringify(e)).catch(() => {});
}

/** True when this copy was loaded in this run of the app within the last `ms`. */
export function isFresh(key: string, ms: number): boolean {
  const e = mem.get(key);
  return Boolean(e && e.at && Date.now() - e.at < ms);
}

/** Drops saved copies that belong to one signed-in person (on sign-out). */
export async function clearUserCache() {
  for (const k of [...mem.keys()]) if (k.startsWith('u:')) mem.delete(k);
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX + 'u:'));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch {
    // Nothing to do: the copies are replaced on the next load anyway.
  }
}
