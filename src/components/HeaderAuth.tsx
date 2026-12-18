import Link from 'next/link';
import { currentUser } from '@/lib/currentUser';
import { createClient } from '@/lib/supabase/server';
import Icon from './Icon';
import SignOutButton from './SignOutButton';

/**
 * Log in / Sign up, or Admin / Dashboard / Log out, in the header.
 * Streams in after the static shell, because it depends on the session cookie.
 * tone 'dark' styles it for the dark RuleDesk.in banner.
 */
export default async function HeaderAuth({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const user = await currentUser();
  const dark = tone === 'dark';

  if (!user) {
    return (
      <>
        <Link
          href="/login"
          className={`px-2 sm:px-3 py-2 font-medium whitespace-nowrap max-[379px]:hidden ${
            dark ? 'text-white hover:text-gold' : 'text-ink-2 hover:text-brand'
          }`}
        >
          Log in
        </Link>
        <Link
          href="/signup"
          className={dark
            ? 'btn btn-sm bg-gold text-navy font-bold hover:brightness-95'
            : 'btn btn-primary btn-sm'}
        >
          <span className="sm:hidden">Sign up</span><span className="hidden sm:inline">Sign up free</span>
        </Link>
      </>
    );
  }

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from('profiles').select('is_admin').eq('id', user.id).maybeSingle();

  return (
    <>
      {profile?.is_admin && (
        <Link
          href="/admin"
          className={`px-1.5 sm:px-3 py-2 font-semibold hover:underline max-[379px]:hidden ${dark ? 'text-gold' : 'text-warn'}`}
        >
          Admin
        </Link>
      )}
      <Link
        href="/dashboard"
        aria-label="Dashboard"
        className={`px-1.5 sm:px-3 py-2 font-semibold hover:underline ${dark ? 'text-white' : 'text-brand'}`}
      >
        <Icon name="user" size={20} className="sm:hidden" />
        <span className="max-sm:hidden">Dashboard</span>
      </Link>
      <SignOutButton tone={tone} />
    </>
  );
}
