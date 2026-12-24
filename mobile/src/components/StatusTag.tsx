import type { Status } from '../lib/vacancies';
import { Tag } from './ui';

/** Where an advert's last date stands today. */
export function StatusTag({ status, days }: { status: Status; days: number | null }) {
  switch (status) {
    case 'closed': return <Tag text="Closed" tone="muted" />;
    case 'today': return <Tag text="Closes today" tone="bad" />;
    case 'soon': return <Tag text={days === 1 ? 'Closes tomorrow' : `${days} days left`} tone="warn" />;
    case 'open': return <Tag text="Open" tone="ok" />;
    default: return <Tag text="See last date" tone="brand" />;
  }
}
