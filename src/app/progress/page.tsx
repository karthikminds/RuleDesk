import { redirect } from 'next/navigation';
import { sectionHref } from '@/lib/studySections';

/** Progress is a section of the student's one page now; old links still land there. */
export default function ProgressPage() {
  redirect(sectionHref('progress'));
}
