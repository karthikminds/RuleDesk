import { SITE } from './supabase';
import type { PaperRowT } from './types';

/**
 * The message sent when a paper is shared, with the paper's public page on the
 * website. The website uses the same words (src/lib/paperShare.ts on main); change both.
 */
export function paperShareMessage({ title, slug, paper_type, count }: Pick<PaperRowT, 'title' | 'slug' | 'paper_type'> & { count: number }): string {
  const questions = `${count} question${count === 1 ? '' : 's'}`;
  const inside = count < 1 || paper_type === 'skill_test' ? null
    : paper_type === 'descriptive' ? `${questions} with model answers` : `${questions} with answers`;
  return `${title}${inside ? `. ${inside}` : ''}, on RuleDesk: ${SITE}/paper/${slug}`;
}
