import type { ListQuestion } from '@/components/QuestionList';
import { postLabel, type PaperItem } from './paperList';
import { shortName } from './shortName';
import { ruleNotes, shortDate, type StudyQuestion } from './study';

/** The lists of a student's questions, as the database function my_questions names them. */
export const MISTAKE_TABS = [
  { key: 'wrong', view: 'open', kind: 'wrong', label: 'To revise' },
  { key: 'skipped', view: 'open', kind: 'skipped', label: 'Skipped' },
  { key: 'learned', view: 'learned', kind: 'all', label: 'Learned' },
  { key: 'saved', view: 'saved', kind: 'all', label: 'Saved' },
] as const;
export type MistakeTab = (typeof MISTAKE_TABS)[number]['key'];

/** A question of the student as a row, with what opens under it. */
export function mistakeRow(q: StudyQuestion, tab: MistakeTab, bySlug: Map<string, PaperItem>): ListQuestion {
  const p = bySlug.get(q.paper_slug);
  const held = q.paper_code === 'RD-HOLD';
  const chapter = /^RD-MCQ-CH/.test(q.paper_code);
  const topicName = q.topic_name ?? '';
  const times = q.times_wrong > 1 ? `wrong ${q.times_wrong} times` : '';
  const state = tab === 'learned' ? (q.learned ? 'marked learned' : 'got it right later') : times;
  const meta = [topicName, state, `last seen ${shortDate(q.last_answered)}`].filter(Boolean).join(', ');
  return {
    id: q.question_id, box: p ? shortName(p.org) : chapter ? 'Chapter' : held ? 'Held' : 'Paper',
    sub: topicName, subPhone: tab === 'wrong' && times ? [`${times[0].toUpperCase()}${times.slice(1)}`, topicName].filter(Boolean).join(', ') : topicName,
    end: shortDate(q.last_answered), endTone: '',
    question: q.question, options: [q.option_a, q.option_b, q.option_c, q.option_d], chosen: q.chosen, correct: q.correct,
    explanation: q.explanation, rule: q.rule_citation, notes: ruleNotes(q.rule_notes), similar: null, locked: q.locked,
    meta: meta[0].toUpperCase() + meta.slice(1),
    source: held ? { label: 'This question is being corrected', href: null }
      : { label: `${p ? `${p.org}: ${postLabel(p.post)} ${p.year}` : q.paper_title}, Q${q.q_no}`, href: `/paper/${q.paper_slug}` },
    learned: tab === 'saved' ? null : tab === 'learned' && q.learned,
    saved: q.saved, note: q.note,
  };
}
