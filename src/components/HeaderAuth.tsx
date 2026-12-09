import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import SignOutButton from './SignOutButton';

/** Streams in after the static shell, because it depends on the session cookie. */
export default async function HeaderAuth() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <>
        <Link href="/login" className="px-2 sm:px-3 py-2 font-medium text-ink-2 hover:text-brand whitespace-nowrap">
          Log in
        </Link>
        <Link href="/signup" className="btn btn-primary btn-sm">
          <span className="sm:hidden">Sign up</span><span className="hidden sm:inline">Sign up free</span>
        </Link>
      </>
    );
  }

  const { data: profile } = await supabase
    .from('profiles').select('is_admin').eq('id', user.id).maybeSingle();

  return (
    <>
      {profile?.is_admin && (
        <Link href="/admin" className="px-3 py-2 text-warn font-semibold hover:underline">
          Admin
        </Link>
      )}
      <Link href="/dashboard" className="px-3 py-2 font-semibold text-brand hover:underline">
        Dashboard
      </Link>
      <SignOutButton />
    </>
  );
}
