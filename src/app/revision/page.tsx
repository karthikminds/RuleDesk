import { redirect } from 'next/navigation';
import { sectionHref } from '@/lib/studySections';

/** Revision is a section of the student's one page now; old links still land there. */
export default function RevisionPage() {
  redirect(sectionHref('revision'));
}
