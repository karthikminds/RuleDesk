'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import { isActive, type MenuItem } from './menuItems';

// Test screens have their own bar at the bottom, so the tab bar steps aside there.
const TEST_SCREEN = /^\/(paper\/[^/]+\/practice|revision\/test|custom-test\/start|daily-quiz\/start|concepts\/most-asked\/start|topic-tests\/[^/]+|resume\/)/;

const NOTES: Record<string, string> = {
  '/daily-quiz': '30 office rules questions every day',
  '/custom-test': 'Exam patterns, 100 questions each',
  '/concepts': 'Topic tests, most asked rules and search',
  '/discuss': 'Ask other candidates about a question',
  '/pay-calculator': '8th Pay Commission salary estimate',
  '/vacancies': 'Current central government job openings',
  '/contribute': 'Share a paper we don\'t have',
};

/**
 * Phones and tablets: Home, Papers, Tests, Discuss and More, fixed at the bottom
 * of the screen. More opens the rest of the menu as a list.
 */
export default function PhoneTabs({ items }: { items: MenuItem[] }) {
  const path = usePathname() ?? '/';
  // The sheet remembers the page it was opened on, so it closes by itself on the next page.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = (o: boolean) => setOpenOn(o ? path : null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenOn(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (TEST_SCREEN.test(path)) return null;

  const find = (href: string) => items.find((i) => i.href === href);
  // The Topics tab is the one page for topic tests, chapters and concept search.
  const tests = find('/concepts');
  const discuss = find('/discuss') ?? find('/custom-test');
  const home: MenuItem = { href: '/', label: 'Home', icon: 'home', tone: 'home' };
  const tabs = [home, find('/papers'), tests && { ...tests, label: 'Topics' }, discuss && { ...discuss, label: discuss.href === '/discuss' ? 'Discuss' : 'Mock' }]
    .filter((t): t is MenuItem => Boolean(t));
  const onTabs = new Set(tabs.map((t) => t.href));
  const more: MenuItem[] = [
    ...items.filter((i) => !onTabs.has(i.href)),
    { href: '/contribute', label: 'Upload a paper', icon: 'upload', tone: 'plans' },
  ];
  const testsActive = Boolean(tests) && isActive('/concepts', path);
  const moreActive = !tabs.some((t) => isActive(t.href, path)) && !testsActive
    && more.some((i) => isActive(i.href, path));

  return (
    <>
      {/* Room under the footer, so the bar never covers it. */}
      <div aria-hidden className="h-[72px] lg:hidden" />

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="More on RuleDesk">
          <button aria-label="Close" className="absolute inset-0 bg-navy/45" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-surface px-4 pt-2.5 pb-[calc(84px+env(safe-area-inset-bottom))]">
            <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-line-strong" />
            <p className="mb-2.5 font-display font-bold text-ink">More on RuleDesk</p>
            <div>
              {more.map((i) => (
                <Link key={i.href} href={i.href}
                  className={`tone-${i.tone} flex items-center gap-3 border-t border-line px-1 py-2.5 font-semibold text-ink`}>
                  <span className="grid h-9 w-9 place-items-center rounded-[12px] bg-(--c) text-white"><Icon name={i.icon} size={18} /></span>
                  <span className="flex flex-col">
                    {i.label}
                    {NOTES[i.href] && <span className="text-xs font-normal text-muted">{NOTES[i.href]}</span>}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <nav aria-label="Main"
        style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}
        className="fixed inset-x-0 bottom-0 z-50 grid border-t border-line bg-surface px-1 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] shadow-[0_-6px_18px_rgba(15,27,45,.06)] lg:hidden">
        {tabs.map((t) => {
          const active = t.href === tests?.href ? testsActive : isActive(t.href, path);
          return (
            <Link key={t.href} href={t.href} aria-current={active ? 'page' : undefined}
              className={`tab-link tone-${t.tone}`}>
              <span className="tab-pip"><Icon name={t.icon} size={22} /></span>
              {t.label}
            </Link>
          );
        })}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
          aria-current={moreActive || open ? 'page' : undefined}
          className="tab-link tone-more">
          <span className="tab-pip"><Icon name="more" size={22} /></span>
          More
        </button>
      </nav>
    </>
  );
}
