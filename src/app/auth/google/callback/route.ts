import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { googleCookie, safeNext, tokenFits } from '@/lib/googleSignIn';
import { googleOldWay } from '@/lib/googleOldWay';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const APP_RETURN = 'ruledesk://auth-callback';

/** Google posts its answer here after "Continue with Google". */
export async function POST(request: NextRequest) {
  const { origin } = request.nextUrl;
  const form = await request.formData().catch(() => null);
  const field = (name: string) => {
    const v = form?.get(name);
    return typeof v === 'string' ? v : '';
  };
  const state = field('state');
  const token = /^[\w-]+\.[\w-]+\.[\w-]+$/.test(field('id_token')) ? field('id_token') : '';

  if (/^app\.[0-9a-f]{64}$/.test(state)) return backToApp(state, token);

  const jar = await cookies();
  const name = googleCookie(state);
  const started = /^[0-9a-f]{64}$/.test(state) ? read(jar.get(name)?.value) : null;
  if (started) jar.set(name, '', { httpOnly: true, secure: true, sameSite: 'none', path: '/', maxAge: 0 });
  const next = safeNext(started?.next);

  // The person pressed Cancel, or Google refused.
  if (!token) return NextResponse.redirect(`${origin}/login?error=google_failed`, 303);

  // Only an answer to a sign-in that this browser started, and only once.
  if (started && started.state === state && (await tokenFits(token, started.nonce))) {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token, nonce: started.nonce });
    if (!error) return NextResponse.redirect(`${origin}${next}`, 303);
    console.error('google sign-in: token refused, using the old way:', error.message);
  } else {
    console.error('google sign-in: answer did not match a started sign-in, using the old way');
  }
  return googleOldWay(origin, next);
}

/** Someone opened or reloaded this address by hand. */
export async function GET(request: NextRequest) {
  return NextResponse.redirect(`${request.nextUrl.origin}/login`, 303);
}

function read(raw: string | undefined): { state: string; nonce: string; next: string } | null {
  try {
    const v = JSON.parse(raw ?? '');
    return typeof v?.state === 'string' && typeof v?.nonce === 'string' ? v : null;
  } catch {
    return null;
  }
}

/** Hands the answer to the Android app, which checks it and signs in. */
function backToApp(state: string, token: string): NextResponse {
  // Both were checked against plain patterns above, so they are safe in the page.
  const open = `${APP_RETURN}?state=${state}&${token ? `id_token=${token}` : 'error=sign_in_failed'}`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Back to RuleDesk</title>
<style>body{font-family:system-ui,sans-serif;background:#f5f7fb;color:#14213d;margin:0;padding:48px 20px;text-align:center}
.card{max-width:420px;margin:0 auto;background:#fff;border:1px solid #dbe2ee;border-radius:16px;padding:28px 22px}
h1{font-size:22px;margin:0 0 10px}p{line-height:1.5;color:#4a5876}
a{display:inline-block;margin-top:14px;background:#2155d6;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px}</style>
</head><body><div class="card"><h1>Going back to the app</h1>
<p>If the RuleDesk app does not open by itself, press the button.</p>
<a href="${open.replace(/&/g, '&amp;')}">Open the RuleDesk app</a></div>
<script>location.replace(document.querySelector('a').href)</script></body></html>`;
  return new NextResponse(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
  });
}
