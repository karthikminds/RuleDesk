import { createClient } from '@/lib/supabase/server';
import { topicTestsVisible } from '@/lib/topicTests';
import NavLink from './NavLink';

/**
 * The Topic-wise exams link. Shown to everyone once app_settings.topic_tests_live
 * is 'true'; until then only admins see it, as a preview.
 */
export default async function TopicNavLink({ className, label = 'Topic-wise exams' }: { className: string; label?: string }) {
  const supabase = await createClient();
  if (!(await topicTestsVisible(supabase))) return null;
  return <NavLink href="/topic-tests" className={className}>{label}</NavLink>;
}
