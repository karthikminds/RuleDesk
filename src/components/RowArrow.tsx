/** What pressing a row does, at its end. `main` draws it as the page's one filled button (on computers). */
export default function RowArrow({ children, main = false, down = false }: {
  children: React.ReactNode; main?: boolean; down?: boolean;
}) {
  return (
    <span className={`st-go ${main ? 'st-main' : ''}`}>
      {children}
      <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={down ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'} /></svg>
    </span>
  );
}
