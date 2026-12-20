import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getSpeed } from '@/lib/siteStats';

/**
 * Admin-only PageSpeed Insights test for one page of ruledesk.in.
 * GET ?path=/&strategy=mobile[&fresh=1]. A result is kept for 6 hours
 * unless fresh=1 asks for a new test (takes about 20 seconds).
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Please log in.' }, { status: 401 });
  const { data: profile } = await supabase.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
  if (!profile?.is_admin) return NextResponse.json({ error: 'Admins only.' }, { status: 403 });

  const q = new URL(request.url).searchParams;
  const strategy = q.get('strategy') === 'desktop' ? 'desktop' : 'mobile';
  const result = await getSpeed(q.get('path') ?? '/', strategy, q.get('fresh') === '1');
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
