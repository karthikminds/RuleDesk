import { openDailyQuiz, useDailyHome } from '../lib/dailyQuiz';
import { Go, StudyRow } from './StudyRows';

/** The way to the Daily quiz from My study (Home has DailyQuizBand). Nothing while the quiz is hidden from this person. */
export function DailyQuizRow() {
  const { home } = useDailyHome();
  const q = home?.quizzes.find((x) => x.set_no === home.today);
  if (!q) return null;
  return (
    <StudyRow box="Quiz" title="Today's Daily quiz" end={<Go text={q.done_attempt ? 'Top 10' : 'Open'} />} onPress={openDailyQuiz}
      sub={q.done_attempt ? `You got ${q.score} of ${q.total}` : `${q.questions} office rules questions`} />
  );
}
