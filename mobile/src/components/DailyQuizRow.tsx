import type { ReactNode } from 'react';
import { openDailyQuiz, useDailyHome } from '../lib/dailyQuiz';
import { Go, StudyRow } from './StudyRows';

/** The way to the Daily quiz from Home and My study. Nothing while the quiz is hidden from this person. */
export function DailyQuizRow({ first, wrap }: { first?: boolean; wrap?: (row: ReactNode) => ReactNode }) {
  const { home } = useDailyHome();
  const q = home?.quizzes.find((x) => x.set_no === home.today);
  if (!q) return null;
  const row = (
    <StudyRow box="Quiz" title="Today's Daily quiz" first={first} end={<Go text={q.done_attempt ? 'Top 10' : 'Open'} />} onPress={openDailyQuiz}
      sub={q.done_attempt ? `You got ${q.score} of ${q.total}` : `${q.questions} office rules questions`} />
  );
  return wrap ? wrap(row) : row;
}
