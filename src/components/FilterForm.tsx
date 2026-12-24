'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useTransition } from 'react';
import Icon from './Icon';

/**
 * The search box and filters above a list. A choice in a drop-down or a tick
 * applies at once; words apply on Enter or Search. Only filters in use go into
 * the address. Without JavaScript it is a plain form that still works.
 */
export default function FilterForm({ action, values, placeholder, className, children }: {
  action: string;
  /** What the address holds now, by field name. */
  values: Record<string, string>;
  placeholder: string;
  className: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const now = JSON.stringify(values);

  // Back, forward and "Clear filters" change the address, not the fields: bring them in line.
  useEffect(() => {
    const v = JSON.parse(now) as Record<string, string>;
    for (const el of ref.current?.elements ?? []) {
      if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = v[el.name] === el.value;
      else if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
        if (el.name) el.value = v[el.name] ?? '';
      }
    }
  }, [now]);

  return (
    <form
      ref={ref} action={action} role="search" aria-busy={pending} className={`fl ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        const params = new URLSearchParams();
        for (const [k, v] of new FormData(e.currentTarget)) {
          if (typeof v === 'string' && v.trim()) params.set(k, v.trim());
        }
        const s = params.toString();
        start(() => router.push(s ? `${action}?${s}` : action, { scroll: false }));
      }}
      onChange={(e) => {
        const t = e.target as EventTarget;
        if (t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && t.type === 'checkbox')) {
          e.currentTarget.requestSubmit();
        }
      }}
    >
      <span className="fl-search">
        <Icon name="search" size={18} />
        <input type="search" name="q" defaultValue={values.q ?? ''} maxLength={80} autoComplete="off"
          enterKeyHint="search" placeholder={placeholder} aria-label={placeholder} />
        <button type="submit">Search</button>
      </span>
      {children}
    </form>
  );
}
