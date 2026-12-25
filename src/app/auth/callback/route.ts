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
const APP_RETURN = 'ruledesk://auth-callback';

/** Plain page for someone who confirmed their email from the Android app. */
function appSignupPage(code: string | null): NextResponse {
  const open = code ? `${APP_RETURN}?code=${encodeURIComponent(code)}` : APP_RETURN;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Email confirmed - RuleDesk</title>
<style>body{font-family:system-ui,sans-serif;background:#f5f7fb;color:#14213d;margin:0;padding:48px 20px;text-align:center}
.card{max-width:420px;margin:0 auto;background:#fff;border:1px solid #dbe2ee;border-radius:16px;padding:28px 22px}
h1{font-size:22px;margin:0 0 10px}p{line-height:1.5;color:#4a5876}
a.btn{display:inline-block;margin-top:14px;background:#2155d6;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px}</style>
</head><body><div class="card"><h1>Your email is confirmed</h1>
<p>Go back to the RuleDesk app and log in with your email and password.</p>
<a class="btn" href="${open}">Open the RuleDesk app</a></div></body></html>`;
  return new NextResponse(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const next = safeNext(searchParams.get('next'));
  const app = searchParams.get('app');

  // Google sign-in started in the Android app. The app holds the PKCE
  // verifier, so hand the one-time code back to it instead of using it here.
  if (app === '1') {
    const back = new URL(APP_RETURN);
    if (code) back.searchParams.set('code', code);
    else back.searchParams.set('error', searchParams.get('error') ?? 'sign_in_failed');
    return NextResponse.redirect(back.toString(), 302);
  }
  // Email confirmation for an account made in the app: the email is already
  // confirmed by this point, so just tell them to go back and log in.
  if (app === 'signup') return appSignupPage(code);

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
