import { NextResponse } from 'next/server';
import { APP_STATE, GOOGLE_DIRECT, googleUrl, randomText } from '@/lib/googleSignIn';

export const dynamic = 'force-dynamic';

/**
 * The Android app asks for this before it opens Google. It keeps `state` and
 * `nonce` to itself: without that nonce, the token that comes back through
 * ruledesk://auth-callback is of no use to another app. On any answer but 200
 * the app signs in the old way.
 */
export async function POST() {
  const headers = { 'cache-control': 'no-store' };
  if (!GOOGLE_DIRECT) return NextResponse.json({ off: true }, { status: 404, headers });
  const state = APP_STATE + randomText();
  const nonce = randomText();
  return NextResponse.json({ url: await googleUrl(state, nonce), state, nonce }, { headers });
}
