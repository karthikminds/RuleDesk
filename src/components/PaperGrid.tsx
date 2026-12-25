'use client';

import { useState } from 'react';

/**
 * One page of the papers list, 15 to a column: three columns on computers, two
 * on small ones, one on phones. Where there are fewer columns, the page starts
 * with 15 in each and "Show more" adds the rest of the same page, so page
 * numbers mean the same on every screen (see .nl-grid in globals.css).
 */
export default function PaperGrid({ count, children }: { count: number; children: React.ReactNode }) {
  const [more, setMore] = useState(0);
  return (
    <>
      <div className="nl-grid" data-more={more}>{children}</div>
      <button type="button" className="nl-more btn btn-outline" onClick={() => setMore(more + 1)}
        data-two={more === 0 && count > 30 ? '' : undefined}
        data-one={count > 15 * (more + 1) ? '' : undefined}>
        Show more
      </button>
    </>
  );
}
