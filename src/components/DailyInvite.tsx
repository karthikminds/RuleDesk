import { dailyTitle, dayPath, inviteText } from '@/lib/dailyQuiz';
import ShareButtons from './ShareButtons';

/** The share row that invites others to take one day's quiz, whether or not the reader has taken it. */
export default function DailyInvite({ date, today, questions, minutes }: {
  date: string; today: boolean; questions: number; minutes: number;
}) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="mb-2.5 text-sm font-semibold">Invite others to take {today ? 'today’s' : 'this'} quiz</p>
      <ShareButtons title={dailyTitle(date)} text={inviteText(questions, minutes, date, today)} path={dayPath(date, today)} />
    </div>
  );
}
