import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { topicTestsVisible } from '@/lib/topicTests';

/**
 * The Topic-wise exams link. Shown to everyone once app_settings.topic_tests_live
 * is 'true'; until then only admins see it, as a preview.
 */
export default async function TopicNavLink({ className }: { className: string }) {
  const supabase = await createClient();
  if (!(await topicTestsVisible(supabase))) return null;
  return <Link href="/topic-tests" className={className}>Topic-wise exams</Link>;
}
