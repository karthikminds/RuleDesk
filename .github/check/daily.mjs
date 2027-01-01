// The Daily quiz of the stand-in database: made-up questions, students and scores, kept apart for each check run.
import fs from 'node:fs';
const S = JSON.parse(fs.readFileSync(new URL('./sample.json', import.meta.url)));
const L = 'ABCD', uuid = (a, n) => `${a}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const iso = (add) => new Date(Date.now() + 5.5 * 36e5 + add * 864e5).toISOString().slice(0, 10);
const label = (d) => { const [y, m, x] = d.split('-').map(Number); return `${x} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`; };
export const QS = Array.from({ length: 30 }, (_, i) => { const q = S.QS[i % S.QS.length]; return { id: uuid('d', i + 1), q: q.q, o: q.o, k: q.k, e: q.e, r: q.r, l: i < 10 || i % 7 === 0 ? 'easy' : 'medium' }; });
const NAMES = ['Asha', 'Ravi', 'Meena', 'Imran', 'Lakshmi', 'Name hidden', 'Sunil', 'Farida', 'Joseph', 'Kiran', 'Deepa', 'Harish'];
export const live = { on: false };
export const modes = {};
const boxes = new Map();
const box = (who, sh) => { const k = `${sh}/${who}`; if (!boxes.has(k)) { const today = who === 'admin' ? 1 : 12;
  boxes.set(k, { today, tries: [], name: null, hide: false, seen: [], old: who === 'sample' ? { [today - 1]: [22, 30, 900], [today - 2]: [25, 30, 1100], [today - 4]: [18, 30, 1500] } : {} }); } return boxes.get(k); };
export const daily = (fn, b, who, sh) => {
  if (who && fn === 'daily_quiz_home' && modes[sh] === 'fail') return { error: 'made-up failure' };
  if (who && fn === 'daily_quiz_home' && modes[sh] === 'off') return { v: null };
  const out = daily2(fn, b, who, sh);
  if (who && fn === 'daily_quiz_home' && modes[sh] === 'notready' && out?.v) { out.v.ready = false; out.v.quizzes = out.v.quizzes.filter((q) => q.set_no < out.v.today); }
  return out;
};
const daily2 = (fn, b, who, sh) => {
  if (who === 'new') return ['daily_quiz_visible', 'daily_quiz_home'].includes(fn) ? { v: fn === 'daily_quiz_home' ? null : false } : /daily/.test(fn) ? { error: 'DAILY_QUIZ_OFF' } : undefined;
  if (!who) { if (fn === 'daily_quiz_visible' && live.on) return { v: true }; if (fn !== 'daily_quiz_home' || !live.on) return undefined; }
  const B = box(who ?? 'out', sh), day = (n) => iso(n - B.today);
  const T = B.tries.find((t) => t.id === (b.p_id ?? b.p_attempt ?? b.p_attempt_id));
  const row = (q, i, c) => ({ question_id: q.id, q_no: i + 1, chosen: c ?? null, correct: L[q.k], is_correct: c === L[q.k], explanation: q.e, rule_citation: q.r, rule_notes: null, similar_example: null, locked: false });
  const ranked = (t) => Boolean(t) && t.mode === 'exam' && t.set === B.today && t === B.tries.find((x) => x.set === t.set) && !B.tries.some((x) => x.set === t.set && x.mode === 'practice');
  const left = (t) => Math.max(0, 1200 - Math.round((Date.now() - t.at) / 1000));
  if (fn === 'daily_quiz_visible') return { v: true };
  if (fn === 'daily_quiz_home') { const done = B.tries.find((t) => t.set === B.today && t.score != null);
    return { v: { live: who !== 'admin', is_admin: who === 'admin', today: B.today, today_date: day(B.today), ready: true, minutes: 20, can_rank: !B.tries.some((t) => t.set === B.today && !(t.score == null && ranked(t) && left(t) > 0)), streak: who ? (who === 'sample' ? 2 : 0) + (done ? 1 : 0) : 0, best_streak: who === 'sample' ? 6 : done ? 1 : 0, done_today: Boolean(done), board_name: B.name, hide_name: B.hide, days_left: who === 'admin' ? 36 : null,
      quizzes: Array.from({ length: B.today }, (_, i) => { const n = B.today - i, t = B.tries.find((x) => x.set === n && x.score != null), o = who ? B.old[n] : null; return { set_no: n, quiz_date: day(n), questions: 30, score: t?.score ?? o?.[0] ?? null, total: t || o ? 30 : null, seconds: t?.seconds ?? o?.[2] ?? null, done_attempt: t?.id ?? (o ? uuid('c', 900 + n) : null), ...((x) => ({ open_attempt: x?.id ?? null, open_ranked: ranked(x), open_left: x && ranked(x) ? left(x) : null }))(B.tries.find((x) => x.set === n && x.score == null && x.saved)) }; }) } }; }
  if (fn === 'daily_quiz_board') { const others = who === 'admin' || b.p_set !== B.today ? [] : NAMES.map((name, i) => ({ name, score: 29 - i, total: 30, seconds: 611 + i * 47, me: false }));
    const mine = B.tries.find((t) => t.set === b.p_set && t.counts); if (mine) others.push({ name: B.hide ? 'Name hidden' : B.name ?? 'Ravikumar', score: mine.score, total: 30, seconds: mine.seconds, me: true });
    others.sort((x, y) => y.score - x.score || x.seconds - y.seconds); const rows = others.map((r, i) => ({ place: i + 1, ...r })), me = rows.find((r) => r.me);
    return { v: { set_no: b.p_set, quiz_date: day(b.p_set), students: rows.length, rows: rows.slice(0, 10), me: me ? { place: me.place, score: me.score, total: 30, seconds: me.seconds, in_top: me.place <= 10 } : null } }; }
  if (fn === 'set_daily_quiz_name') { const n = (b.p_name ?? '').trim(); if (n && (n.length < 2 || /[@/]/.test(n))) return { error: 'BAD_NAME' }; B.name = n || null; B.hide = b.p_hide; return { v: null }; }
  if (fn === 'start_daily_quiz') { let t = B.tries.find((x) => x.set === b.p_set && b.p_mode === 'exam' && x.score == null && ranked(x)); if (!t) { t = { at: Date.now(), id: uuid('c', B.tries.length + 1 + (who === 'admin' ? 100 : 0)), set: b.p_set, mode: b.p_mode, score: null, picks: {} }; B.tries.push(t); }
    return { v: QS.map((q, i) => ({ attempt_id: t.id, question_id: q.id, pos: i + 1, question: q.q, option_a: q.o[0], option_b: q.o[1], option_c: q.o[2], option_d: q.o[3], topic_code: 'X', difficulty: q.l, set_no: b.p_set, quiz_date: day(b.p_set), minutes: 20, ranked: ranked(t), seconds_left: ranked(t) ? left(t) : 1200 })) }; }
  if (fn === 'my_paused_tests' && B.tries.some((t) => t.saved && t.score == null)) return { add: B.tries.filter((t) => t.saved && t.score == null).map((t) => ({ kind: 'attempt', id: t.id, title: `Daily quiz, ${label(day(t.set))}`, mode: t.mode, seconds_left: t.saved.seconds_left, limit_seconds: 1200, answered: Object.keys(t.saved.answers).length, total: 30, paper_slug: null, topic_set: null, custom: true, revision_mode: null, updated_at: new Date().toISOString() })) };
  if (!T) return undefined;
  if (fn === 'check_practice_answer') { const i = QS.findIndex((q) => q.id === b.p_question); T.picks[b.p_question] ??= b.p_choice; return { v: [row(QS[i], i, T.picks[b.p_question])] }; }
  if (fn === 'save_test_progress') { if (T.score == null) T.saved = b.p_state; return { v: true }; }
  if (fn === 'grade_attempt') { const g = QS.map((q, i) => row(q, i, T.mode === 'practice' ? T.picks[q.id] : b.p_answers[q.id])); T.score = g.filter((x) => x.is_correct).length; T.seconds = 754; T.counts = ranked(T); return { v: g }; }
  if (fn === 'resume_test') return { v: { kind: 'attempt', id: T.id, mode: T.mode, title: `Daily quiz, ${label(day(T.set))}`, seconds_left: T.saved.seconds_left, limit_seconds: 1200, elapsed_seconds: 60, current_index: T.saved.current_index, answers: T.saved.answers, marked: {}, visited: {}, questions: QS.map((q, i) => ({ id: q.id, q_no: i + 1, question: q.q, option_a: q.o[0], option_b: q.o[1], option_c: q.o[2], option_d: q.o[3], topic_code: 'X', difficulty: null })), checked: [], paper_id: null, paper_slug: null, topic_set: null, custom: true, revision_mode: null } };
  if (fn === 'test_review') return { v: QS.map((q, i) => ({ ...row(q, i, L[q.k]), question: q.q, option_a: q.o[0], option_b: q.o[1], option_c: q.o[2], option_d: q.o[3] })) };
  return undefined;
};
/** Finished daily quizzes as rows of `attempts`. */
export const dailyAttempts = (who, sh) => { if (who !== 'sample' && who !== 'admin') return []; const B = box(who, sh); return B.tries.filter((t) => t.score != null).map((t) => ({ id: t.id, started_at: new Date().toISOString(), submitted_at: new Date().toISOString(), score: t.score, total: 30, attempted: 30, seconds_taken: 754, mode: t.mode, custom_title: `Daily quiz, ${label(iso(t.set - B.today))}`, papers: null, topic_sets: null })); };
