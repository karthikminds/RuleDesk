import Link from 'next/link';
import { ANDROID_APP } from '@/lib/androidApp';
import Icon from './Icon';

/**
 * Thin strip at the very top of every page that leads to the Android app's
 * download page. The message stands still (Karthik, Dec 18 2026: "Show the
 * banner, not required to scroll"). It scrolls away with the page, so it never
 * covers content. It is there while ANDROID_APP.live is true.
 */
export default function AppBanner() {
  if (!ANDROID_APP.live) return null;
  return (
    <div className="bg-brand-soft text-brand border-b border-brand-line print:hidden" role="note">
      <Link href="/download" className="mx-auto max-w-7xl px-3 sm:px-4 py-1.5 min-h-10 flex items-center justify-center gap-2 text-center text-[0.82rem] sm:text-sm font-semibold leading-snug">
        <Icon name="phone" size={16} />
        <span>The RuleDesk Android app is here</span>
        <span className="rounded-full bg-brand text-white px-3 py-1 text-xs">Download</span>
      </Link>
    </div>
  );
}
