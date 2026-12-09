/**
 * Shows a post as plain text. Nothing a visitor writes is read as HTML; line
 * breaks are kept, and only http(s) web addresses become links, which open in
 * a new tab and are marked as user content for search engines.
 */
const URL_RE = /(https?:\/\/[^\s<>"']+)/g;

export default function PostText({ text, className = '' }: { text: string; className?: string }) {
  const parts = text.split(URL_RE);
  return (
    <div className={`whitespace-pre-wrap break-words ${className}`}>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part;
        // Leave a full stop or bracket at the end of a sentence outside the link.
        const m = part.match(/^(.*?)([.,;:!?)\]]*)$/);
        const href = m?.[1] ?? part;
        const tail = m?.[2] ?? '';
        return (
          <span key={i}>
            <a href={href} target="_blank" rel="nofollow ugc noopener noreferrer"
              className="text-brand underline underline-offset-2 break-all">{href}</a>
            {tail}
          </span>
        );
      })}
    </div>
  );
}
