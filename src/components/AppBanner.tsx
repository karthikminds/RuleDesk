import Icon from './Icon';

/**
 * Thin strip at the very top of every page telling visitors the Android app
 * is on its way. The message scrolls right to left (see .app-banner-track in
 * globals.css); people whose device asks for less motion see it standing
 * still. It scrolls away with the page, so it never covers content.
 * To take it down, set APP_BANNER_LIVE to false.
 */
export const APP_BANNER_LIVE = false;

const MESSAGE = 'RuleDesk Android app is releasing soon on Google Play Store';
// Copies of the message in each half of the moving track: enough to fill a wide screen.
const COPIES = 4;

function Item() {
  return (
    <span className="inline-flex items-center gap-2 pr-16 shrink-0">
      <Icon name="phone" size={16} />
      {MESSAGE}
    </span>
  );
}

export default function AppBanner() {
  if (!APP_BANNER_LIVE) return null;
  const half = Array.from({ length: COPIES }, (_, i) => <Item key={i} />);
  return (
    <div className="app-banner bg-brand-soft text-brand border-b border-brand-line overflow-hidden print:hidden" role="note">
      <span className="sr-only">{MESSAGE}</span>
      <div aria-hidden className="app-banner-track flex w-max py-1.5 text-[0.8rem] sm:text-sm font-semibold leading-snug whitespace-nowrap">
        <div className="flex shrink-0">{half}</div>
        <div className="flex shrink-0">{half}</div>
      </div>
      <p aria-hidden className="app-banner-static mx-auto max-w-7xl px-3 sm:px-4 py-1.5 items-center justify-center gap-2 text-center text-[0.8rem] sm:text-sm font-semibold leading-snug">
        <Icon name="phone" size={16} />
        <span>{MESSAGE}</span>
      </p>
    </div>
  );
}
