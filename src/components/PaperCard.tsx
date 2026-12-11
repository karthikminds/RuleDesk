import Link from 'next/link';
import Icon from '@/components/Icon';
import { PAPER_TYPE_LABEL, type Paper } from '@/lib/types';

/** One paper as a card: post, organisation, size and a clear action. */
export default function PaperCard({ p, openAccess, compact = false }: {
  p: Paper; openAccess: boolean; compact?: boolean;
}) {
  const org = (p.organisations as { name?: string } | null | undefined)?.name;
  const objective = p.paper_type === 'objective';
  const ready = !objective || p.question_count > 0;
  const action = !ready ? 'View paper' : objective ? 'Start test' : p.paper_type === 'descriptive' ? 'Read answers' : 'View paper';

  let tag: React.ReactNode = null;
  if (!ready) tag = <span className="tag tag-muted">Coming soon</span>;
  else if (p.paper_type === 'descriptive') tag = <span className="tag tag-warn">Model answers</span>;
  else if (openAccess || p.access === 'free_sample') tag = <span className="tag tag-ok">Free</span>;
  else if (p.access === 'premium') tag = <span className="tag tag-brand">Pass</span>;

  return (
    <Link
      href={`/paper/${p.slug}`}
      className="group card flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-3 px-4 py-3.5 sm:px-5 sm:py-4 hover:border-brand transition-colors"
    >
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold group-hover:text-brand">{p.title || p.post}</span>
          {tag}
        </span>
        <span className="block text-sm text-muted mt-0.5 truncate">
          {org}{(p.exam_date_text || p.exam_year) && <> · {p.exam_date_text ?? p.exam_year}</>}
          {!compact && <> · {PAPER_TYPE_LABEL[p.paper_type]}</>}
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8rem] text-muted">
          {p.question_count > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="questions" size={14} />{p.question_count} Questions
            </span>
          )}
          {p.duration_min ? (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="clock" size={14} />{p.duration_min} Mins
            </span>
          ) : null}
          {p.has_answer_key && objective && (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="check" size={14} className="text-ok" />Answer key
            </span>
          )}
          <span className="code">{p.code}</span>
        </span>
      </span>
      <span className={`btn ${objective && ready ? 'btn-primary' : 'btn-outline'} w-full sm:w-auto`}>
        {action}
      </span>
    </Link>
  );
}
