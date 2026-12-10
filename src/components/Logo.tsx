/** RuleDesk mark: a blue tile holding a bookmark with a tick. */
export default function Logo({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={`grid place-items-center bg-brand shrink-0 ${className}`}
      style={{ width: size, height: size, borderRadius: Math.round(size / 4) }}
    >
      <svg width={size * 0.64} height={size * 0.64} viewBox="0 0 24 24">
        <path d="M5 4h14v16l-7-4-7 4z" fill="#fff" />
        <path d="M9 9.5l2 2 4-4" fill="none" stroke="var(--brand)" strokeWidth="2.4"
          strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
