'use client';

import { useEffect, useRef, useState } from 'react';
import { TAB, TAB_ROW } from '@/components/StudentNav';
import { SECTIONS, type SectionId } from '@/lib/studySections';

const isSection = (id: string): id is SectionId => SECTIONS.some(([s]) => s === id);
const GO = 'study:go';

/** A link to a section of this page: goes there smoothly and marks its tab. */
export function SectionLink({ to, children }: { to: SectionId; children: React.ReactNode }) {
  return (
    <a href={`#${to}`} onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      window.dispatchEvent(new CustomEvent(GO, { detail: to }));
    }}>
      {children}
    </a>
  );
}

/**
 * The tabs of the one signed-in page. They stay under the header, mark the
 * section in view while scrolling, and go to a section when pressed.
 */
export default function StudyTabs() {
  const nav = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState<SectionId>('dashboard');

  useEffect(() => {
    const bar = nav.current;
    if (!bar) return;
    // Next's own replaceState re-renders the page; this only touches the address.
    const setHash = (id: SectionId | null) =>
      History.prototype.replaceState.call(window.history, window.history.state, '', `${location.pathname}${location.search}${id && id !== 'dashboard' ? `#${id}` : ''}`);
    const under = () => (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight;
    const top = (id: SectionId) => {
      const el = document.getElementById(id);
      return id === 'dashboard' || !el ? 0 : el.getBoundingClientRect().top + window.scrollY - under();
    };

    // A section being gone to: its tab stays marked on the way, and it is kept
    // under the tabs while the sections above it are still loading.
    let target: SectionId | null = null;
    let pinned = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => { target = null; pinned = false; }, ms); };

    function go(id: SectionId, smooth: boolean) {
      target = id;
      pinned = !smooth;
      setCurrent(id);
      setHash(id);
      settle(smooth ? 1500 : 6000);
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: top(id), behavior: smooth && !still ? 'smooth' : 'instant' });
    }

    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (target) return;
        const line = under() + (window.innerHeight - under()) * 0.3;
        let id: SectionId = 'dashboard';
        for (const [s] of SECTIONS) {
          const el = document.getElementById(s);
          if (el && el.getBoundingClientRect().top <= line) id = s;
        }
        if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) id = 'tests';
        setCurrent(id);
        // Scrolled away from the section in the address: a reload or Back then returns to the same place.
        if (location.hash && location.hash.slice(1) !== id) setHash(null);
      });
    };
    const free = () => { target = null; pinned = false; clearTimeout(timer); };
    const onGo = (e: Event) => go((e as CustomEvent<SectionId>).detail, true);
    const fromAddress = () => { const id = location.hash.slice(1); if (isSection(id)) go(id, false); };

    const grow = new ResizeObserver(() => {
      if (pinned && target) window.scrollTo({ top: top(target), behavior: 'instant' });
    });
    const page = document.getElementById('study');
    if (page) grow.observe(page);

    if (location.hash) fromAddress(); else onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', free, { passive: true });
    window.addEventListener('touchmove', free, { passive: true });
    window.addEventListener('keydown', free);
    window.addEventListener('hashchange', fromAddress);
    window.addEventListener(GO, onGo);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      grow.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', free);
      window.removeEventListener('touchmove', free);
      window.removeEventListener('keydown', free);
      window.removeEventListener('hashchange', fromAddress);
      window.removeEventListener(GO, onGo);
    };
  }, []);

  return (
    <nav ref={nav} aria-label="My study" className="st-tabs sticky z-30 border-b border-line bg-surface">
      <div className={TAB_ROW}>
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`} aria-current={id === current ? 'true' : undefined} className={TAB}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              window.dispatchEvent(new CustomEvent(GO, { detail: id }));
            }}>
            {label}
          </a>
        ))}
      </div>
    </nav>
  );
}
