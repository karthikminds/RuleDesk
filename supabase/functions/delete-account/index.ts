import { createClient } from 'npm:@supabase/supabase-js@2';

/**
 * Deletes the account of the person who calls it, and only that account.
 *
 * Used by "Delete my account" in the Android app and on ruledesk.in/delete-account.
 * The account to delete is always the one the caller's own session belongs to,
 * checked with the auth server; no id is ever read from the request.
 * The database part is public.delete_account (db/20261224_delete_account.sql).
 */
const BUCKET = 'paper-uploads';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function secretKey(): string {
  const all = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (all) {
    try {
      const k = JSON.parse(all)?.default;
      if (typeof k === 'string' && k) return k;
    } catch { /* fall through to the older key */ }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'POST_ONLY' });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return reply(401, { error: 'NOT_SIGNED_IN' });

  const body = await req.json().catch(() => null) as { confirm?: unknown } | null;
  if (body?.confirm !== 'DELETE') return reply(400, { error: 'NOT_CONFIRMED' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Who is asking? The auth server checks the token and that the session is still live.
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  const user = who?.user;
  if (whoErr || !user) return reply(401, { error: 'NOT_SIGNED_IN' });

  // The admin account runs the site: stop before touching its files.
  const { data: isAdmin, error: adminErr } = await admin.rpc('is_admin_account', { p_user: user.id });
  if (adminErr) { console.error('admin check failed', adminErr.message); return reply(500, { error: 'FAILED' }); }
  if (isAdmin) return reply(403, { error: 'ADMIN_ACCOUNT' });

  // Uploaded papers live in the person's own folder. Files go first: if this
  // fails, the account is still there and they can simply try again.
  const store = admin.storage.from(BUCKET);
  for (let round = 0; round < 50; round++) {
    const { data: files, error } = await store.list(user.id, { limit: 100 });
    if (error) { console.error('list failed', error.message); return reply(500, { error: 'FAILED' }); }
    if (!files || files.length === 0) break;
    const { data: gone, error: rmErr } = await store.remove(files.map((f) => `${user.id}/${f.name}`));
    if (rmErr || !gone?.length) { console.error('remove failed', rmErr?.message); return reply(500, { error: 'FAILED' }); }
  }

  const { error } = await admin.rpc('delete_account', { p_user: user.id });
  if (error) { console.error('delete failed', error.message); return reply(500, { error: 'FAILED' }); }
  return reply(200, { deleted: true });
});
