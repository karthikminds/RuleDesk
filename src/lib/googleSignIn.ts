/**
 * "Continue with Google" straight from ruledesk.in.
 *
 * Google names the site that its answer goes back to. With Supabase's own
 * sign-in address, that was a random-looking supabase.co name. Here Google
 * answers to https://ruledesk.in/auth/google/callback, so its page says
 * "to continue to ruledesk.in". The signed ID token it sends is then handed to
 * Supabase, which checks it and opens the same account as before (accounts are
 * matched by the person's Google id, not by how they came in).
 *
 * To go back to the old way at once, on the website and in the app, set
 * GOOGLE_DIRECT to false. The old way also takes over by itself when this one
 * fails.
 */
export const GOOGLE_DIRECT = true;

export const GOOGLE_HOST = 'ruledesk.in';
/** Must be listed under "Authorized redirect URIs" of the client in Google Cloud. */
export const GOOGLE_RETURN = `https://${GOOGLE_HOST}/auth/google/callback`;
/** Public: it is in the address of every Google sign-in page. */
export const GOOGLE_CLIENT_ID =
  '1008782611843-q44sr3pnnjtfbbgs1jff75kdmggs8u0a.apps.googleusercontent.com';

/** A sign-in the Android app started: its state begins with this. */
export const APP_STATE = 'app.';

/** Only same-site paths, so a crafted link can't send people elsewhere. */
export function safeNext(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/dashboard';
  return raw;
}

export function randomText(): string {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sha256(text: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** One cookie per sign-in, so two open tabs don't spoil each other's. */
export function googleCookie(state: string): string {
  return `__Host-rd-google-${state.slice(0, 16)}`;
}

/** Google's page. It gets the nonce hashed; Supabase wants the plain one back. */
export async function googleUrl(state: string, nonce: string): Promise<string> {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: GOOGLE_RETURN,
    response_type: 'id_token',
    response_mode: 'form_post',
    scope: 'openid email profile',
    prompt: 'select_account',
    state,
    nonce: await sha256(nonce),
  }).toString();
  return url.toString();
}

/**
 * Made for this site, and for this very sign-in? Supabase checks Google's
 * signature and the same two things; this only refuses a wrong token sooner.
 */
export async function tokenFits(token: string, nonce: string): Promise<boolean> {
  try {
    const body = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(body)) as { aud?: unknown; nonce?: unknown };
    return claims.aud === GOOGLE_CLIENT_ID && claims.nonce === (await sha256(nonce));
  } catch {
    return false;
  }
}
