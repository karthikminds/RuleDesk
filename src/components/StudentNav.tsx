import NavLink from './NavLink';

const items = [
  ['/dashboard', 'Dashboard'],
  ['/mistakes', 'Mistakes'],
  ['/revision', 'Revision'],
  ['/progress', 'Progress'],
  ['/attempts', 'My tests'],
] as const;

/** Tabs across the signed-in student pages. */
export default function StudentNav() {
  return (
    <nav aria-label="My study" className="border-b border-line bg-surface">
      <div className="st-tabs no-scrollbar mx-auto max-w-7xl px-3.5 sm:px-6 flex gap-1 overflow-x-auto text-sm">
        {items.map(([href, label]) => (
          <NavLink key={href} href={href}
            className="whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-ink-2 hover:text-brand aria-[current=page]:border-brand aria-[current=page]:font-semibold aria-[current=page]:text-brand">
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
