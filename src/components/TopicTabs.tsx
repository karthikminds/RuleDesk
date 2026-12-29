import Link from 'next/link';
import { MOST_ASKED_PATH } from '@/lib/mostAsked';

/** The two pages under Topics: Topic tests and Most asked. */
export default function TopicTabs({ on }: { on: 'tests' | 'asked' }) {
  return (
    <nav aria-label="Topics" className="mb-4 inline-flex rounded-full bg-surface p-1 shadow-[var(--soft-shadow)]">
      {([['tests', '/concepts', 'Topic tests'], ['asked', MOST_ASKED_PATH, 'Most asked']] as const).map(([k, href, label]) => (
        <Link key={k} href={href} aria-current={k === on ? 'page' : undefined}
          className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold ${k === on ? 'bg-brand text-white' : 'text-muted hover:text-brand'}`}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
