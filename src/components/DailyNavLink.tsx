import { navFlags } from '@/lib/navFlags';
import NavLink from './NavLink';

/**
 * The Daily quiz link in the footer. Shown to everyone once
 * app_settings.daily_quiz_live is 'true'; until then only admins see it.
 */
export default async function DailyNavLink({ className }: { className: string }) {
  if (!(await navFlags()).dailyQuiz) return null;
  return <NavLink href="/daily-quiz" className={className}>Daily quiz</NavLink>;
}
