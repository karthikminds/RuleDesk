import { NextResponse, type NextRequest } from 'next/server';
import { GOOGLE_DIRECT, GOOGLE_HOST, googleCookie, googleUrl, randomText, safeNext } from '@/lib/googleSignIn';
import { googleOldWay } from '@/lib/googleOldWay';

export const dynamic = 'force-dynamic';

/** The website's "Continue with Google" button opens this; it goes on to Google. */
export async function GET(request: NextRequest) {
  const { searchParams, origin, hostname } = request.nextUrl;
  const next = safeNext(searchParams.get('next'));
  if (!GOOGLE_DIRECT || hostname !== GOOGLE_HOST) return googleOldWay(origin, next);

  const state = randomText();
  const nonce = randomText();
  const response = NextResponse.redirect(await googleUrl(state, nonce), 303);
  response.headers.set('cache-control', 'no-store');
  // Google's answer is a form posted from its own site, and browsers send only
  // SameSite=None cookies with that.
  response.cookies.set(googleCookie(state), JSON.stringify({ state, nonce, next }), {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
    maxAge: 15 * 60,
  });
  return response;
}
