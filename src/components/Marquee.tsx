/**
 * A row of cards that keeps moving sideways: right to left, or left to right with `reverse`.
 * The cards are drawn twice so the row loops without a gap; the second copy is hidden from
 * screen readers and the keyboard. The row stops while the pointer or focus is on it, and
 * people whose device asks for less motion get a still row they can swipe (see .marquee in
 * globals.css).
 */
export default function Marquee({ children, reverse = false, seconds, label }: {
  children: React.ReactNode;
  reverse?: boolean;
  /** Time for one full loop; more cards need more time to keep the same speed. */
  seconds: number;
  label: string;
}) {
  return (
    <div className={`marquee ${reverse ? 'marquee-reverse' : ''}`} role="region" aria-label={label}>
      <div className="marquee-track" style={{ ['--marquee-duration' as string]: `${seconds}s` }}>
        <div className="marquee-group">{children}</div>
        <div className="marquee-group marquee-copy" aria-hidden inert>{children}</div>
      </div>
    </div>
  );
}
