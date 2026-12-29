import { NextResponse } from 'next/server';
import { ANDROID_APP, androidFile } from '@/lib/androidApp';

export const dynamic = 'force-dynamic';

/** One address for the app's file that never changes; it leads to the newest version. */
export function GET(req: Request) {
  const to = ANDROID_APP.live ? androidFile() : new URL('/', req.url);
  return NextResponse.redirect(to, { status: 302, headers: { 'cache-control': 'no-store' } });
}
