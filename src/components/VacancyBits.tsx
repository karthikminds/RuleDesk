import { linkText, safeLink, type Status } from '@/lib/vacancies';

/** Coloured tag for where an advert's last date stands today. */
export function StatusTag({ status, days }: { status: Status; days: number | null }) {
  switch (status) {
    case 'closed': return <span className="tag tag-muted">Closed</span>;
    case 'today': return <span className="tag tag-bad">Closes today</span>;
    case 'soon':
      return <span className="tag tag-warn">{days === 1 ? 'Closes tomorrow' : `${days} days left`}</span>;
    case 'open': return <span className="tag tag-ok">Open</span>;
    default: return <span className="tag tag-brand">See last date</span>;
  }
}

/** The advert's website: a link only for a plain https address, otherwise its text. */
export function Website({ site }: { site: string }) {
  const link = safeLink(site);
  if (!link) return <span className="break-words">{site}</span>;
  return (
    <a href={link} target="_blank" rel="noopener noreferrer nofollow"
      className="break-all font-medium text-brand hover:underline">
      {linkText(site)}
    </a>
  );
}
