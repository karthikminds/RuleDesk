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
        <Link href="/login" className="px-3 py-2 rounded-lg hover:bg-brand-soft">
          Log in
        </Link>
        <Link
          href="/signup"
          className="px-4 py-2 rounded-xl bg-brand text-white font-semibold hover:opacity-90"
        >
          Sign up free
        </Link>
      </>
    );
  }

  const { data: profile } = await supabase
    .from('profiles').select('is_admin').eq('id', user.id).maybeSingle();

  return (
    <>
      {profile?.is_admin && (
        <Link href="/admin" className="px-3 py-2 rounded-lg text-warn hover:bg-brand-soft">
          Admin
        </Link>
      )}
      <Link href="/attempts" className="hidden sm:block px-3 py-2 rounded-lg hover:bg-brand-soft">
        My attempts
      </Link>
      <SignOutButton />
    </>
  );
}
