/** Shared shapes and helpers for the signed-in study pages. */

export type DashboardData = {
  tests_done: number; answered: number; correct: number; answered_today: number;
  streak: number; best_streak: number; practised_today: boolean;
  open_wrong: number; open_skipped: number; cleared: number; saved: number;
  weak_topics: { code: string; name: string; answered: number; correct: number }[];
  recent: { kind: 'paper' | 'topic' | 'revision' | 'custom'; title: string | null; href: string | null;
            submitted_at: string; score: number | null; total: number | null; attempted: number | null }[];
  trend: { at: string; title: string | null; pct: number }[];
  goal: { target_exam: string | null; exam_date: string | null; daily_goal: number } | null;
};

export type DailyQuestion = {
  question_id: string; question: string;
  option_a: string; option_b: string; option_c: string | null; option_d: string | null;
  topic_name: string | null; paper_title: string; paper_slug: string;
  chosen: string | null; correct: string | null; is_correct: boolean | null;
  explanation: string | null; rule_citation: string | null;
};

export type StudyQuestion = {
  question_id: string; paper_slug: string; paper_title: string; paper_code: string; q_no: number;
  topic_code: string | null; topic_name: string | null; question: string;
  option_a: string | null; option_b: string | null; option_c: string | null; option_d: string | null;
  chosen: string | null; correct: string; explanation: string | null;
  rule_citation: string | null; rule_notes: string | null; locked: boolean;
  times_wrong: number; times_seen: number; last_answered: string;
  learned: boolean; saved: boolean; note: string | null; total_count: number;
};

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

/** Whole days from today (India time) to an ISO date, or null. */
export function daysUntil(isoDate: string | null): number | null {
  if (!isoDate) return null;
  const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

/** Link to start a revision test. */
export const revisionHref = (mode: string, opts: { topic?: string | null; count?: number } = {}) => {
  const p = new URLSearchParams({ mode, count: String(opts.count ?? 20) });
  if (opts.topic) p.set('topic', opts.topic);
  return `/revision/test?${p.toString()}`;
};

/** Rule notes are kept as lines that start with * or a bullet. */
export const ruleNotes = (notes: string | null) =>
  (notes ?? '').split('\n').map((n) => n.replace(/^[*•]\s*/, '').trim()).filter(Boolean);
