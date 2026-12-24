import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import { supabase } from './supabase';

/**
 * Crash reports. When something in the app breaks, one short report goes to
 * RuleDesk's own database: what broke, on which screen, and the app and
 * Android version. No name, e-mail, account or device id is sent, and the
 * database removes e-mails, long numbers and link details again.
 */
type Report = { message: string; stack: string; screen: string; version: string; update: string; platform: string; fatal: boolean };

const KEY = 'rd:crash';
const MAX_PER_RUN = 5;
const sent = new Set<string>();
let screen = '/';

export const setCrashScreen = (path: string) => { screen = path; };

const isOffline = (m: string) => /network request failed|failed to fetch|network error|aborted/i.test(m);

function build(error: unknown, fatal: boolean): Report | null {
  const e = error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Unknown error');
  const message = `${e.name}: ${e.message}`.slice(0, 500);
  if (isOffline(message)) return null; // no internet is not a fault in the app
  const key = `${screen}|${message}`;
  if (sent.has(key) || sent.size >= MAX_PER_RUN) return null;
  sent.add(key);
  return {
    message, stack: (e.stack ?? '').slice(0, 4000), screen, fatal,
    version: Constants.expoConfig?.version ?? '',
    update: Updates.updateId ?? 'built-in',
    platform: `${Platform.OS} ${Platform.Version ?? ''}`.trim(),
  };
}

async function send(r: Report) {
  const { error } = await supabase.rpc('log_app_error', { p: r });
  return !error;
}

/** Report something that broke but did not close the app. */
export function reportError(error: unknown, fatal = false) {
  const r = build(error, fatal);
  if (r) void send(r).catch(() => {});
}

type ErrorUtilsT = { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void };
let started = false;

export function startCrashReports() {
  if (started || __DEV__ || Platform.OS === 'web') return;
  started = true;

  // A report kept from a crash last time goes out now.
  void AsyncStorage.getItem(KEY).then(async (kept) => {
    if (kept && await send(JSON.parse(kept) as Report)) await AsyncStorage.removeItem(KEY);
  }).catch(() => {});

  const utils = (globalThis as { ErrorUtils?: ErrorUtilsT }).ErrorUtils;
  if (!utils) return;
  const before = utils.getGlobalHandler();
  utils.setGlobalHandler((e, fatal) => {
    const r = build(e, Boolean(fatal));
    if (!r) { before(e, fatal); return; }
    if (!fatal) { void send(r).catch(() => {}); before(e, fatal); return; }
    // The app is about to close: keep the report on the phone first, for the next start.
    const close = () => before(e, fatal);
    const t = setTimeout(close, 1500);
    AsyncStorage.setItem(KEY, JSON.stringify(r)).then(() => { clearTimeout(t); close(); }, () => { clearTimeout(t); close(); });
  });
}
