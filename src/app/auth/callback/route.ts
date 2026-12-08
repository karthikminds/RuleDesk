import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/** Only same-site paths, so a crafted link can't send people elsewhere. */
function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/dashboard';
  return raw;
}

/**
 * Where the email confirmation link and Google sign-in land.
 * Exchanges the one-time code for a session, then goes on to `next`
 * (the dashboard by default).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const next = safeNext(searchParams.get('next'));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  // Google (or Supabase) sends ?error=... when the person cancels or the
  // provider refuses; show a plain message on the log-in page.
  const reason = searchParams.get('error') ? 'google_failed' : 'confirmation_failed';
  return NextResponse.redirect(`${origin}/login?error=${reason}`);
}
