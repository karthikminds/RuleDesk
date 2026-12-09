'use client';

import { useEffect } from 'react';

/**
 * Sun/moon button in the header that switches between day and night mode.
 * The choice is saved in localStorage ('theme'); with no saved choice the
 * site follows the visitor's system setting. THEME_SCRIPT (lib/theme.ts)
 * applies it before the first paint, so the page never flashes white.
 * Both icons are rendered and CSS shows the right one, so the server HTML
 * and the first client render always match.
 */

function apply(dark: boolean) {
  document.documentElement.classList.toggle('dark', dark);
}

export default function ThemeToggle({ className = '' }: { className?: string }) {
  // Follow the system setting live until the visitor picks one themselves.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      try { if (localStorage.getItem('theme')) return; } catch { /* ignore */ }
      apply(e.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  function toggle() {
    const dark = !document.documentElement.classList.contains('dark');
    apply(dark);
    try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch { /* ignore */ }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={`grid place-items-center size-9 rounded-lg text-muted hover:text-brand hover:bg-brand-soft cursor-pointer ${className}`}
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
