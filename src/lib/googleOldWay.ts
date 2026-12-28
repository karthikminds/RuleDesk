import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/** Google sign-in through Supabase's own address; ends at /auth/callback. */
export async function googleOldWay(origin: string, next: string): Promise<NextResponse> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      queryParams: { prompt: 'select_account' },
    },
  });
  return NextResponse.redirect(error || !data.url ? `${origin}/login?error=google_failed` : data.url, 303);
}
