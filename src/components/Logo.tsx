/**
 * RuleDesk mark: a blue tile holding a bookmark with a tick.
 * inverse: white tile with a blue bookmark, for the royal blue banner.
 */
export default function Logo({ size = 28, className = '', inverse = false }: {
  size?: number; className?: string; inverse?: boolean;
}) {
  const tile = inverse ? 'bg-white' : 'bg-brand';
  const mark = inverse ? 'var(--masthead)' : '#fff';
  const tick = inverse ? '#fff' : 'var(--brand)';
  return (
    <span
      aria-hidden
      className={`grid place-items-center shrink-0 ${tile} ${className}`}
      style={{ width: size, height: size, borderRadius: Math.round(size / 4) }}
    >
      <svg width={size * 0.64} height={size * 0.64} viewBox="0 0 24 24">
        <path d="M5 4h14v16l-7-4-7 4z" fill={mark} />
        <path d="M9 9.5l2 2 4-4" fill="none" stroke={tick} strokeWidth="2.4"
          strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
