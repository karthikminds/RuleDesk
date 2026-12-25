import type { PaperType } from './types';

/**
 * Words that go with a shared question paper. The app sends the same words
 * (mobile/src/lib/paperShare.ts on the native-app branch); change both.
 */
type Shared = { title: string; paper_type: PaperType; count: number };

/** "100 questions with answers", or null when nothing is loaded for the paper. */
function whatIsInside({ paper_type, count }: Shared): string | null {
  if (count < 1 || paper_type === 'skill_test') return null;
  const questions = `${count} question${count === 1 ? '' : 's'}`;
  return paper_type === 'descriptive' ? `${questions} with model answers` : `${questions} with answers`;
}

/** The message; the link itself is added after it. */
export function paperShareText(p: Shared): string {
  const inside = whatIsInside(p);
  return inside ? `${p.title}. ${inside}, on RuleDesk:` : `${p.title}, on RuleDesk:`;
}

/** The line under the title when the link is previewed (WhatsApp, Telegram, Google). */
export function paperShareDescription(p: Shared, exam: string | null): string {
  const inside = whatIsInside(p);
  const parts = [
    inside ? `${inside} and the rule position.` : null,
    exam ? `Exam: ${exam}.` : null,
    'Practise previous central government question papers on RuleDesk.in.',
  ];
  return parts.filter(Boolean).join(' ');
}
