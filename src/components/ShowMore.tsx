'use client';

import { Children, useState } from 'react';

/** A list that starts with `step` rows; "Show more" adds as many again. */
export default function ShowMore({ step, children }: { step: number; children: React.ReactNode }) {
  const [shown, setShown] = useState(step);
  const rows = Children.toArray(children);
  const left = rows.length - shown;
  return (
    <>
      <ul>{rows.slice(0, shown)}</ul>
      {left > 0 && (
        <div className="st-foot">
          <button type="button" className="btn btn-outline w-full" onClick={() => setShown(shown + step)}>
            Show {Math.min(step, left)} more
          </button>
        </div>
      )}
    </>
  );
}
