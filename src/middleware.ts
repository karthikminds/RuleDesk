import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// The catalogue and concept search stay public so search engines can index
// them. Opening a paper is gated inside the page and by row level security.
const PROTECTED = ['/attempts', '/admin', '/dashboard', '/mistakes', '/revision', '/progress'];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Refreshes an expiring session cookie. Must run before any redirect check.
  // getClaims checks the token's signature here, without a trip to the auth
  // server in Tokyo on every page (it still asks the server when the project
  // signs tokens with a shared secret).
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;

  const path = request.nextUrl.pathname;
  const needsUser = PROTECTED.some((p) => path === p || path.startsWith(p + '/'));

  if (needsUser && !user) {
    const login = request.nextUrl.clone();
    login.pathname = '/login';
    login.searchParams.set('next', path + request.nextUrl.search);
    return NextResponse.redirect(login);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline|\\.well-known/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|pdf)$).*)'],
};
