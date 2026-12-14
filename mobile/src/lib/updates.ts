import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

/**
 * App updates (EAS Update). When the app opens, and when it comes back to the
 * screen, it quietly downloads any newer version of the app's code. The new
 * version is used the next time the app is opened. It never restarts the app
 * while someone is using it: an earlier version restarted straight away when an
 * update arrived during the first few seconds, which made opening feel slow.
 */
export function useAppUpdates() {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let running = false;

    async function check() {
      if (running) return;
      running = true;
      try {
        const found = await Updates.checkForUpdateAsync();
        if (found.isAvailable) await Updates.fetchUpdateAsync();
      } catch {
        // No internet or the update service is down: carry on with this version.
      } finally {
        running = false;
      }
    }

    // Let the first screen load its data before downloading anything.
    const first = setTimeout(() => void check(), 4000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    return () => { clearTimeout(first); sub.remove(); };
  }, []);
}

export function appUpdateLabel(): string {
  if (!Updates.isEnabled || !Updates.updateId || Updates.isEmbeddedLaunch) return 'built-in version';
  const when = Updates.createdAt
    ? Updates.createdAt.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : '';
  return `update ${Updates.updateId.slice(0, 8)}${when ? `, ${when}` : ''}`;
}
