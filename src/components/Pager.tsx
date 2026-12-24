import Link from 'next/link';

/** Previous, page numbers (computers) or "Page 2 of 9" (phones), Next. */
export default function Pager({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages < 2) return <div className="h-5" />;
  const first = Math.max(1, Math.min(page - 2, pages - 4));
  const numbers = Array.from({ length: Math.min(5, pages) }, (_, i) => first + i);
  const step = (to: number, label: string) => (to < 1 || to > pages
    ? <span className="pg-off">{label}</span>
    : <Link href={href(to)} rel={to < page ? 'prev' : 'next'}>{label}</Link>);
  return (
    <nav className="pg" aria-label="Pages">
      {step(page - 1, 'Previous')}
      <span className="sm:hidden">Page {page} of {pages}</span>
      {numbers.map((n) => (
        <Link key={n} href={href(n)} aria-label={`Page ${n}`} aria-current={n === page ? 'page' : undefined}
          className="max-sm:hidden!">{n}</Link>
      ))}
      {numbers[numbers.length - 1] < pages && <span className="max-sm:hidden">of {pages}</span>}
      {step(page + 1, 'Next')}
    </nav>
  );
}
