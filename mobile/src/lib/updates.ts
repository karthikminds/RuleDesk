import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

/** Only switch to a new version straight away while the app is just opening. */
const APPLY_WINDOW_MS = 10_000;

/**
 * App updates (EAS Update). When the app opens it asks for a newer version of
 * the app's code; if one arrives within the first few seconds the app restarts
 * into it at once, otherwise it is used the next time the app opens. Coming
 * back to the app also downloads anything new, for the next open, so nobody is
 * thrown out of a test mid-way.
 */
export function useAppUpdates() {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    const openedAt = Date.now();
    let running = false;

    async function check(mayRestart: boolean) {
      if (running) return;
      running = true;
      try {
        const found = await Updates.checkForUpdateAsync();
        if (!found.isAvailable) return;
        const got = await Updates.fetchUpdateAsync();
        if (got.isNew && mayRestart && Date.now() - openedAt < APPLY_WINDOW_MS) await Updates.reloadAsync();
      } catch {
        // No internet or the update service is down: carry on with this version.
      } finally {
        running = false;
      }
    }

    void check(true);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check(false);
    });
    return () => sub.remove();
  }, []);
}

/** Short label for the Me screen, so a tester can tell which version is running. */
export function appUpdateLabel(): string {
  if (!Updates.isEnabled || !Updates.updateId || Updates.isEmbeddedLaunch) return 'built-in version';
  const when = Updates.createdAt
    ? Updates.createdAt.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : '';
  return `update ${Updates.updateId.slice(0, 8)}${when ? `, ${when}` : ''}`;
}
