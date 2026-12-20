import type { ReactNode } from 'react';

/**
 * Bento blocks for the admin page: a 12-column grid on computers, two
 * columns on tablets and one on phones. Each block is a card with a coloured
 * title bar. Tailwind needs the class names written out, hence the maps.
 */

const SPAN = {
  4: 'md:col-span-6 lg:col-span-4',
  5: 'md:col-span-12 lg:col-span-5',
  6: 'md:col-span-6',
  7: 'md:col-span-12 lg:col-span-7',
  8: 'md:col-span-12 lg:col-span-8',
  12: 'md:col-span-12',
} as const;

const TONE = {
  brand: 'bg-brand text-white',
  bad: 'bg-bad text-white',
  dark: 'bg-brand-dark text-white',
} as const;

export function Grid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3.5 grid-cols-1 md:grid-cols-12">{children}</div>;
}

export function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-2.5 scroll-mt-24">
      <h2 id={id} className="text-lg font-bold text-brand-dark">{title}</h2>
      <Grid>{children}</Grid>
    </section>
  );
}

export function Block({
  title, note, span = 4, tone = 'brand', id, children,
}: {
  title: ReactNode; note?: ReactNode; span?: keyof typeof SPAN; tone?: keyof typeof TONE;
  id?: string; children: ReactNode;
}) {
  return (
    <div id={id} className={`bg-surface border border-line rounded-xl overflow-hidden flex flex-col min-w-0 scroll-mt-24 ${SPAN[span]}`}>
      <h3 className={`px-3.5 py-2.5 text-[15px] font-bold flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 ${TONE[tone]}`}>
        <span>{title}</span>
        {note && <span className="text-xs font-medium opacity-90">{note}</span>}
      </h3>
      <div className="p-3.5 flex flex-col gap-2.5 flex-1 min-w-0">{children}</div>
    </div>
  );
}

/** Small number tiles inside a block. */
export function Tiles({ children, cols }: { children: ReactNode; cols?: 2 | 3 }) {
  const grid = cols === 2 ? 'grid-cols-2' : cols === 3 ? 'grid-cols-3' : 'grid-cols-[repeat(auto-fit,minmax(104px,1fr))]';
  return <div className={`grid gap-2 ${grid}`}>{children}</div>;
}

export function Tile({ label, value, note, tone }: { label: string; value: ReactNode; note?: string; tone?: 'ok' | 'bad' }) {
  const bg = tone === 'ok' ? 'bg-ok-soft' : tone === 'bad' ? 'bg-bad-soft' : 'bg-muted-soft';
  return (
    <div className={`rounded-lg px-2.5 py-2 ${bg}`}>
      <span className="block text-[22px] leading-tight font-extrabold tabular-nums">{value}</span>
      <span className="text-xs text-muted">{label}</span>
      {note && <span className="block text-[11px] text-muted mt-0.5">{note}</span>}
    </div>
  );
}

/** A label and a value on one line, with a thin rule under it. */
export function Line({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex justify-between items-center gap-3 py-1.5 border-b border-line last:border-b-0 text-sm">
      <span className="min-w-0">{label}</span>
      <span className="text-right">{children}</span>
    </div>
  );
}

export function Pill({ tone, children }: { tone: 'ok' | 'warn' | 'bad'; children: ReactNode }) {
  const cls = tone === 'ok' ? 'bg-ok-soft text-ok' : tone === 'warn' ? 'bg-warn-soft text-warn' : 'bg-bad-soft text-bad';
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`}>{children}</span>;
}

/** Folded extra detail: closed until clicked. */
export function More({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group text-sm">
      <summary className="cursor-pointer text-brand font-semibold select-none">{label}</summary>
      <div className="mt-2 space-y-4">{children}</div>
    </details>
  );
}
