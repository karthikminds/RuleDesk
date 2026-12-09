import { navFlags } from '@/lib/navFlags';
import NavLink from './NavLink';

/**
 * The Topic-wise exams link. Shown to everyone once app_settings.topic_tests_live
 * is 'true'; until then only admins see it, as a preview.
 */
export default async function TopicNavLink({ className, label = 'Topic-wise exams' }: { className: string; label?: string }) {
  if (!(await navFlags()).topicTests) return null;
  return <NavLink href="/topic-tests" className={className}>{label}</NavLink>;
}
