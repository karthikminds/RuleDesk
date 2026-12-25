import { useCallback, useEffect, useState } from 'react';
import { readCache, writeCache } from './cache';

/**
 * Something of the signed-in student: the last copy at once, then the fresh one.
 * `fetcher` gives null when it can't be read, and must not change between renders.
 */
export function useSaved<T>(uid: string | null, name: string, fetcher: (uid: string) => Promise<T | null>) {
  const [st, setSt] = useState<{ uid: string | null; data: T | null; failed: boolean }>({ uid: null, data: null, failed: false });
  const key = `u:${uid}:${name}`;
  useEffect(() => {
    if (!uid) return;
    void readCache<T>(key).then((c) => {
      if (c) setSt((x) => (x.uid === uid && x.data ? x : { uid, data: c, failed: false }));
    });
  }, [uid, key]);
  const load = useCallback(async () => {
    if (!uid) return;
    const fresh = await fetcher(uid).catch(() => null);
    setSt((x) => ({ uid, data: fresh ?? (x.uid === uid ? x.data : null), failed: fresh === null }));
    if (fresh !== null) writeCache(key, fresh);
  }, [uid, key, fetcher]);
  const change = useCallback((f: (old: T) => T) => {
    setSt((x) => (x.data ? { ...x, data: f(x.data) } : x));
  }, []);
  const mine = st.uid === uid;
  return { data: mine ? st.data : null, failed: mine && st.failed, load, change };
}
