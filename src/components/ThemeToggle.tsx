'use client';

/**
 * Sun/moon button in the header that switches between day and night mode.
 * The choice is saved in localStorage ('theme'); with no saved choice the
 * site opens in day mode. THEME_SCRIPT (lib/theme.ts)
 * applies it before the first paint, so the page never flashes white.
 * Both icons are rendered and CSS shows the right one, so the server HTML
 * and the first client render always match.
 */

function apply(dark: boolean) {
  document.documentElement.classList.toggle('dark', dark);
}

export default function ThemeToggle({ className = '', tone = 'light' }: {
  className?: string;
  /** 'dark' when the button sits on the dark RuleDesk.in banner. */
  tone?: 'light' | 'dark';
}) {
  const colours = tone === 'dark'
    ? 'text-masthead-muted hover:text-white hover:bg-white/10'
    : 'text-muted hover:text-brand hover:bg-brand-soft';
  function toggle() {
    const dark = !document.documentElement.classList.contains('dark');
    apply(dark);
    try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch { /* ignore */ }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={`grid place-items-center size-9 sm:size-10 rounded-full cursor-pointer ${colours} ${className}`}
      aria-label="Switch between day and night mode"
      title="Day / night mode"
    >
      {/* Moon: shown in day mode, switches to night. */}
      <svg aria-hidden width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="dark:hidden">
        <path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" />
      </svg>
      {/* Sun: shown in night mode, switches to day. */}
      <svg aria-hidden width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="hidden dark:block">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    </button>
  );
}
