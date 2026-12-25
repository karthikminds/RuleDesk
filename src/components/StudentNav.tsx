import Link from 'next/link';
import { SECTIONS, sectionHref, type SectionId } from '@/lib/studySections';

export const TAB_ROW = 'no-scrollbar mx-auto max-w-7xl px-1.5 min-[700px]:px-6 flex min-[700px]:gap-1 max-[699px]:justify-between overflow-x-auto text-[13px] min-[700px]:text-sm';
export const TAB = 'whitespace-nowrap border-b-2 border-transparent px-[7px] min-[700px]:px-3 py-2.5 text-ink-2 hover:text-brand aria-[current=true]:border-brand aria-[current=true]:font-semibold aria-[current=true]:text-brand';

/**
 * The student tabs on the full lists (all mistakes, all tests, one test's
 * answers). Each goes to its section of the one page at /dashboard, which has
 * its own tabs that follow the scrolling (StudyTabs).
 */
export default function StudentNav({ current }: { current: SectionId }) {
  return (
    <nav aria-label="My study" className="border-b border-line bg-surface">
      <div className={TAB_ROW}>
        {SECTIONS.map(([id, label]) => (
          <Link key={id} href={sectionHref(id)} aria-current={id === current ? 'true' : undefined} className={TAB}>{label}</Link>
        ))}
      </div>
    </nav>
  );
}

/** "< My study", above the heading of a full list: back to its section. */
export function BackToStudy({ to, label = 'My study' }: { to: SectionId; label?: string }) {
  return (
    <Link href={sectionHref(to)} className="inline-flex items-center py-1 text-sm font-semibold text-brand hover:underline">
      <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
      {label}
    </Link>
  );
}
