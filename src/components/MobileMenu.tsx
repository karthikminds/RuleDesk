'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import Icon from './Icon';

/**
 * The menu button in the compact top bar below desktop width. It opens a panel
 * under the bar with the menu links (passed in as children, so the server can
 * decide which links show). The panel closes on a tap of a link, on Escape and
 * when the page changes.
 */
export default function MobileMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const id = useId();

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        aria-label={open ? 'Close menu' : 'Open menu'}
        className="grid place-items-center size-10 rounded-lg text-ink-2 hover:text-brand hover:bg-brand-soft cursor-pointer"
      >
        <Icon name={open ? 'close' : 'menu'} size={22} />
      </button>
      <nav
        id={id}
        aria-label="Main"
        hidden={!open}
        onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpen(false); }}
        className="absolute inset-x-0 top-full bg-surface border-b border-line shadow-card"
      >
        <div className="mx-auto max-w-7xl px-2 py-2 grid sm:grid-cols-2 gap-0.5">{children}</div>
      </nav>
    </>
  );
}
