/** A drop-down filter: the first choice ("All years") means no filter. */
export default function Select({ name, label, value, options }: {
  name: string; label: string; value: string; options: [string, string][];
}) {
  return (
    <span className="fl-select">
      <select name={name} defaultValue={value} aria-label={label} data-on={value ? '' : undefined}>
        <option value="">{label}</option>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
    </span>
  );
}
