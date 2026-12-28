import AsyncStorage from '@react-native-async-storage/async-storage';
import { SITE, supabase } from './supabase';

/**
 * Google sign-in through ruledesk.in, so Google's page says "to continue to
 * ruledesk.in" and not Supabase's address. The website makes the address of
 * Google's page, Google answers to the website, and the website hands the
 * answer to ruledesk://auth-callback?state=...&id_token=...
 *
 * `nonce` never leaves this phone until Supabase asks for it, so the answer is
 * of no use to any other app. The website can switch this off (GOOGLE_DIRECT
 * in its src/lib/googleSignIn.ts); then the app signs in the old way.
 */
type Started = { url: string; state: string; nonce: string };

/** Kept on the phone too, for when Android closes the app behind Google's page. */
const PENDING = 'google-direct';

/** Null when the website is switched off for this, slow or out of reach. */
export async function startGoogleDirect(): Promise<Started | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 6000);
  try {
    const res = await fetch(`${SITE}/auth/google/app`, { method: 'POST', signal: stop.signal });
    if (!res.ok) return null;
    const { url, state, nonce } = (await res.json()) as Partial<Started>;
    if (!url?.startsWith('https://accounts.google.com/') || !state || !nonce) return null;
    await AsyncStorage.setItem(PENDING, JSON.stringify({ state, nonce })).catch(() => {});
    return { url, state, nonce };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Signs in with what came back. False when it is not the answer we asked for, or was refused. */
export async function finishGoogleDirect(state: unknown, token: unknown, started?: Started): Promise<boolean> {
  let mine: { state: string; nonce: string } | null = started ?? null;
  try {
    if (!mine) mine = JSON.parse((await AsyncStorage.getItem(PENDING)) ?? 'null');
    await AsyncStorage.removeItem(PENDING);
  } catch {
    // Nothing kept: `mine` stays as it is.
  }
  if (!mine || typeof token !== 'string' || state !== mine.state) return false;
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token, nonce: mine.nonce });
  return !error;
}
