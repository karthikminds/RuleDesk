/**
 * Google sign-in comes back to the app at ruledesk://auth-callback while the
 * log-in screen is open; that screen finishes sign-in itself, so don't also
 * open a second screen for the same link. Only a cold start from that link
 * (for example the button on the "email confirmed" page) goes to /auth-callback.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  try {
    if (path.includes('auth-callback') && !initial) return null;
    return path;
  } catch {
    return path;
  }
}
