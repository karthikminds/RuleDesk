/**
 * Turns a sign-in service message into words a student can act on. Anything
 * not listed becomes one plain line, never the technical text. The app has the
 * same words in mobile/src/lib/auth.tsx.
 */
export function friendlyAuthError(message: string | undefined): string {
  const m = message ?? '';
  if (/invalid login credentials/i.test(m)) return 'That email and password do not match. Please try again.';
  if (/email not confirmed/i.test(m)) return 'Please confirm your email first. We sent you a link when you signed up.';
  if (/already (been )?registered/i.test(m)) return 'An account with this email already exists. Please log in instead.';
  if (/different from the old/i.test(m)) return 'Please choose a password you have not used before.';
  if (/password/i.test(m) && /\b\d+ characters/i.test(m)) return `The password must be at least ${/(\d+) characters/i.exec(m)?.[1] ?? 6} characters.`;
  if (/weak|easy to guess|pwned/i.test(m)) return 'That password is easy to guess. Please choose a stronger one.';
  if (/rate limit|security purposes|too many/i.test(m)) return 'Too many tries just now. Please wait a minute and try again.';
  if (/invalid.*email|email.*invalid|validate email/i.test(m)) return 'Please check the email address and try again.';
  if (/session|jwt|expired/i.test(m)) return 'Your link or session has expired. Please ask for a new link.';
  if (/network|fetch|load failed/i.test(m)) return 'No internet connection. Please check it and try again.';
  return 'Something went wrong. Please try again in a minute.';
}

/** For every other form: no internet, or one plain line. */
export const friendlyError = (message: string | undefined, fallback: string) =>
  /network|fetch|load failed/i.test(message ?? '') ? 'No internet connection. Please check it and try again.' : fallback;
