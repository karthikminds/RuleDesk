import Icon from './Icon';

/**
 * Thin strip at the very top of every page telling visitors the Android app
 * is on its way. It scrolls away with the page, so it never covers content.
 * To take it down, set APP_BANNER_LIVE to false (or delete this component
 * and its line in src/app/layout.tsx).
 */
export const APP_BANNER_LIVE = true;

export default function AppBanner() {
  if (!APP_BANNER_LIVE) return null;
  return (
    <div className="bg-brand-soft text-brand border-b border-brand-line print:hidden" role="note">
      <p className="mx-auto max-w-7xl px-3 sm:px-4 py-1.5 flex items-center justify-center gap-2 text-center text-[0.8rem] sm:text-sm font-semibold leading-snug">
        <Icon name="phone" size={16} />
        <span>RuleDesk Android app releasing soon</span>
      </p>
    </div>
  );
}
