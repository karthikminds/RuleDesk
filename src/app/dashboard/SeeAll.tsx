import Link from 'next/link';

/** The last row of a short list: opens the whole one. */
export default function SeeAll({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li className="st-li">
      <Link href={href} className="st-more">
        {children}
        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
      </Link>
    </li>
  );
}
