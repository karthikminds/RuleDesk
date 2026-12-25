'use client';

import Link from 'next/link';
import { useState } from 'react';
import HomePart from './HomePart';

export type OrgBox = { short: string; full: string; count: number; href: string };
export type OrgLink = { slug: string; name: string; count: number };

/**
 * Papers by organisation: a box for each of the biggest ones, and every
 * organisation behind "See all". The full list is always in the page, so
 * search engines get every link.
 */
export default function HomeOrgs({ boxes, all }: { boxes: OrgBox[]; all: OrgLink[] }) {
  const [open, setOpen] = useState(false);
  return (
    <HomePart
      id="by-org" title="Papers by organisation"
      more={(
        <button type="button" aria-expanded={open} aria-controls="all-orgs" onClick={() => setOpen(!open)}>
          {open ? 'Show less' : `See all ${all.length}`}
        </button>
      )}
    >
      <div className="hm-orgs">
        {boxes.map((o) => (
          <Link key={o.short} href={o.href} title={o.full} className="card">
            <b>{o.short}</b><span>{o.count} paper{o.count === 1 ? '' : 's'}</span>
          </Link>
        ))}
      </div>
      <ul id="all-orgs" className="hm-all" hidden={!open}>
        {all.map((o) => (
          <li key={o.slug}><Link href={`/papers?org=${o.slug}`}>{o.name} <span>{o.count}</span></Link></li>
        ))}
      </ul>
    </HomePart>
  );
}
