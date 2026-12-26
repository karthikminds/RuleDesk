'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const KEY = 'rd-vacancies-list';

/** On the vacancies list: keeps its address, with the filters and the page, for BackToList. */
export function RememberList({ href }: { href: string }) {
  useEffect(() => {
    try { sessionStorage.setItem(KEY, href); } catch { /* storage is off: the plain list opens */ }
  }, [href]);
  return null;
}

/** On a vacancy's page: a link to the list as the reader left it in this tab, or to the whole list. */
export default function BackToList({ className, children }: { className: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <Link href="/vacancies" className={className} onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      let last: string | null = null;
      try { last = sessionStorage.getItem(KEY); } catch { /* storage is off */ }
      if (!last || !/^\/vacancies[?#]/.test(last)) return;
      e.preventDefault();
      router.push(last);
    }}>
      {children}
    </Link>
  );
}
