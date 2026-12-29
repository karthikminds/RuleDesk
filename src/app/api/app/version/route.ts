import { ANDROID_APP } from '@/lib/androidApp';

/**
 * The newest Android app, asked by the app itself when it opens, so it can say
 * that a new version is out (its src/lib/newVersion.ts). Nothing about the
 * person or the phone is sent with the question.
 */
export const dynamic = 'force-static';

export function GET() {
  const { live, version, oldest } = ANDROID_APP;
  return Response.json(
    live ? { version, oldest } : { version: null },
    { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=600' } },
  );
}
