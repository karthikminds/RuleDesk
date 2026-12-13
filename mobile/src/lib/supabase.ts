import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

// The same public project address and publishable key the website uses.
// Both are meant to be public; the database's row rules decide what anyone can read.
export const SUPABASE_URL = 'https://sksypwrdjlosmzwjmfwk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_JqWt-Cx0w9BGxTH-IhgLuw_7yOdqE6f';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // Google sign-in sends back a one-time code that only this app can swap
    // for a session, because only it holds the matching secret.
    flowType: 'pkce',
  },
});

// Keep the session fresh only while the app is on screen.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Chapter practice papers are listed under Topics, not in the papers library. */
export const CHAPTER_CODE_LIKE = 'RD-MCQ-CH%';

export const SITE = 'https://ruledesk.in';

/** Reads a yes/no database setting, with one retry for a network hiccup. */
export async function rpcFlag(fn: string): Promise<boolean> {
  for (let i = 0; i < 2; i++) {
    const { data, error } = await supabase.rpc(fn);
    if (!error) return Boolean(data);
  }
  return false;
}
