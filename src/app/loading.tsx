/**
 * Shown the moment a menu link or any other link is clicked, while the next
 * page is fetched from the server. Without it the old page stayed on screen
 * for a second or two and the click looked like it had done nothing.
 */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="animate-pulse">
      <span className="sr-only">Loading…</span>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-6xl px-4 pt-5 pb-6">
          <div className="h-3 w-32 rounded bg-line" />
          <div className="mt-4 h-7 w-64 max-w-full rounded bg-line" />
          <div className="mt-3 h-4 w-full max-w-xl rounded bg-line" />
          <div className="mt-2 h-4 w-3/4 max-w-md rounded bg-line" />
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4 py-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="card p-5 flex flex-col gap-3">
            <div className="h-4 w-12 rounded bg-line" />
            <div className="h-5 w-4/5 rounded bg-line" />
            <div className="h-3 w-3/5 rounded bg-line" />
            <div className="mt-2 h-9 w-28 self-end rounded-full bg-line" />
          </div>
        ))}
      </div>
    </div>
  );
}
