'use client';

import { useEffect, useState } from 'react';

const now = () => new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date());

/** The running year in India. Checked again in the browser, since a page can be kept from the year before. */
export default function ThisYear() {
  const [year, setYear] = useState(now);
  useEffect(() => { setYear(now()); }, []);
  return <span suppressHydrationWarning>{year}</span>;
}
