'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import Icon from './Icon';

/**
 * A drop-down group in the top bar on desktop. It opens on hover with a mouse
 * and on click or Enter with a keyboard or touch. The links come in as children,
 * so the server still decides which ones show. The label is highlighted while
 * you are on one of the group's pages (hrefs).
 */
export default function NavDropdown({
  label, hrefs, children,
}: { label: string; hrefs: string[]; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname() ?? '/';
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const active = hrefs.some((h) => path === h || path.startsWith(`${h}/`)
    || (h === '/papers' && path.startsWith('/paper/')));

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); }
    };
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const hoverOpen = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    if (timer.current) clearTimeout(timer.current);
    setOpen(true);
  };
  const hoverClose = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    timer.current = setTimeout(() => setOpen(false), 150);
  };

  return (
    <div
      ref={box}
      className="relative"
      onPointerEnter={hoverOpen}
      onPointerLeave={hoverClose}
      onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}
    >
      <button
        ref={btn}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        className={`flex items-center gap-1 py-1.5 whitespace-nowrap cursor-pointer hover:text-brand ${
          active || open ? 'text-brand' : 'text-ink-2'} ${active ? 'font-semibold' : ''}`}
      >
        {label}
        <Icon name="chevronDown" size={15} className={`transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>
      {/* The top padding bridges the gap to the button, so the mouse can cross it. */}
      <div id={id} hidden={!open} className="absolute left-0 top-full z-50 pt-2"
        onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpen(false); }}>
        <div className="min-w-56 rounded-xl border border-line bg-surface p-1.5 shadow-card grid gap-0.5">
          {children}
        </div>
      </div>
    </div>
  );
}
