import { DAILY_PATH, scoreText } from '@/lib/dailyQuiz';
import ShareIcon, { shareIconStyle } from './ShareIcons';

/** Opens WhatsApp with the student's score and the link to the Daily quiz filled in. */
export default function WhatsAppScore({ score, total, date }: { score: number; total: number; date: string }) {
  const text = `${scoreText(score, total, date)} https://ruledesk.in${DAILY_PATH}`;
  return (
    <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"
      className="btn text-white hover:brightness-90" style={shareIconStyle('whatsapp')}>
      <ShareIcon app="whatsapp" />Share my score
    </a>
  );
}
