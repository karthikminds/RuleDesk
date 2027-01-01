import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { clearUserCache } from './cache';
import { finishGoogleDirect, startGoogleDirect } from './googleDirect';
import { SITE, supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

type AuthState = {
  session: Session | null;
  ready: boolean;
  signInWithGoogle: () => Promise<string | null>;
  signInWithEmail: (email: string, password: string) => Promise<string | null>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Deletes the signed-in person's own account; null when it worked, else what to tell them. */
  deleteAccount: () => Promise<string | null>;
};

const Ctx = createContext<AuthState | null>(null);

/** Where Google sends people back: the website, which hands the code on to the app. */
const GOOGLE_RETURN = `${SITE}/auth/callback?app=1`;
/** The app's own address that the website passes the code to. */
const APP_RETURN = 'ruledesk://auth-callback';

/** The same words as the website (src/lib/friendlyError.ts), never the technical text. */
function friendly(message: string): string {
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Screens reload when the session changes, so keep the same session object
    // while the same person stays signed in. Token refreshes (which happen on
    // open and every hour) used to make every screen load its data again.
    const keep = (s: Session | null) => setSession((prev) => (prev?.user.id === s?.user.id ? prev ?? s : s));
    supabase.auth.getSession().then(({ data }) => {
      keep(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      keep(s);
      if (!s) void clearUserCache();
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Each tap that starts Google sign-in stores a fresh PKCE verifier. A second
  // tap while the first is still opening used to overwrite it, so the code that
  // came back no longer matched ("code challenge does not match"). Only one
  // sign-in runs at a time, and the code is swapped with its own flow's verifier.
  const googleBusy = useRef(false);

  async function signInWithGoogle(): Promise<string | null> {
    if (googleBusy.current) return null;
    googleBusy.current = true;
    try {
      // Through ruledesk.in, so that Google's page names it.
      const started = Platform.OS === 'web' ? null : await startGoogleDirect();
      if (started) {
        const back = await WebBrowser.openAuthSessionAsync(started.url, APP_RETURN);
        if (back.type === 'cancel' || back.type === 'dismiss') return null;
        if (back.type === 'success') {
          const { queryParams } = Linking.parse(back.url);
          if (await finishGoogleDirect(queryParams?.state, queryParams?.id_token, started)) return null;
          // Cancel pressed on Google's own page.
          if (queryParams?.error) return 'Google sign-in did not finish. Please try again.';
        }
      }

      // The old way, through Supabase's own address, when that did not work.
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: Platform.OS === 'web' ? `${SITE}/auth/callback` : GOOGLE_RETURN,
          skipBrowserRedirect: true,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error || !data?.url) return 'Google sign-in is not available right now. Please use your email instead.';

      const result = await WebBrowser.openAuthSessionAsync(data.url, APP_RETURN);
      if (result.type !== 'success') return result.type === 'cancel' || result.type === 'dismiss' ? null : 'Google sign-in did not finish. Please try again.';

      const { queryParams } = Linking.parse(result.url);
      const code = typeof queryParams?.code === 'string' ? queryParams.code : null;
      if (!code) return 'Google sign-in did not finish. Please try again.';
      const { error: exErr } = await supabase.auth.exchangeCodeForSession(code, data.flowId ? { flowId: data.flowId } : undefined);
      return exErr ? 'Google sign-in did not finish. Please try again.' : null;
    } catch {
      return 'Google sign-in did not finish. Please try again.';
    } finally {
      googleBusy.current = false;
    }
  }

  async function signInWithEmail(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return error ? friendly(error.message) : null;
  }

  async function signUpWithEmail(name: string, email: string, password: string) {
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim() }, emailRedirectTo: `${SITE}/auth/callback?app=signup` },
    });
    return error ? friendly(error.message) : null;
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  async function deleteAccount(): Promise<string | null> {
    // The server works out whose account it is from this session; no id is sent.
    const { data, error } = await supabase.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
    if (error || !(data as { deleted?: boolean } | null)?.deleted) {
      const status = (error as { context?: { status?: number } } | null)?.context?.status;
      if (status === 401) return 'Your session ended. Please log out, log in again and then delete your account.';
      if (status === 403) return 'This account runs RuleDesk, so it cannot be deleted here.';
      return 'Your account was not deleted. Please check your internet and try again.';
    }
    // The account is gone: forget its session and saved screens on this phone.
    await supabase.auth.signOut({ scope: 'local' });
    await clearUserCache();
    return null;
  }

  return (
    <Ctx.Provider value={{ session, ready, signInWithGoogle, signInWithEmail, signUpWithEmail, signOut, deleteAccount }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
