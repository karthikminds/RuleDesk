// A stand-in for the database, for checking the signed-in pages with a made-up student. Reads of public lists go
// to the real site's public API; nothing here ever writes to it.
import http from 'node:http'; import fs from 'node:fs'; import { daily as dailyQuiz, dailyAttempts, live, modes } from './daily.mjs';
const REAL = 'https://sksypwrdjlosmzwjmfwk.supabase.co', KEY = 'sb_publishable_JqWt-Cx0w9BGxTH-IhgLuw_7yOdqE6f';
const S = JSON.parse(fs.readFileSync(new URL('./sample.json', import.meta.url)));
const uuid = (a, n) => `${a}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const L = 'ABCD', ago = (d) => new Date(Date.now() - d * 864e5 - 36e5).toISOString();
const USERS = { sample: uuid('a', 1), new: uuid('a', 2), admin: uuid('a', 3) };
let testCalls = [], checkedNow = {};
const TQ = (n = 8) => Array.from({ length: n }, (_, i) => S.QS[i]);
const tq = (q, i) => ({ id: uuid('9', q.id), q_no: i + 1, question: q.q, ...opts(q), topic_code: code(q.t), difficulty: ['easy', 'medium', 'hard'][i % 3] });
const drawn = (key) => () => TQ().map((q, i) => { const { id, q_no, ...x } = tq(q, i); return { [key]: uuid('7', 1), question_id: id, pos: q_no, ...x }; });
const graded = (q, i, c) => ({ question_id: uuid('9', q.id), q_no: i + 1, chosen: c ?? null, correct: L[q.k], is_correct: c === L[q.k], explanation: q.e, rule_citation: q.r, rule_notes: 'Sample note one\nSample note two', similar_example: i === 1 ? 'A sample similar example.' : null, locked: i === 5 });
const grade = (b) => TQ().map((q, i) => graded(q, i, (b.p_answers ?? {})[uuid('9', q.id)]));
const THREADS = [1, 2, 3].map((i) => ({ id: uuid('8', i), user_id: i === 1 ? USERS.sample : uuid('a', 9), author_name: i === 2 ? 'RuleDesk' : 'Sample Student', author_is_team: i === 2, title: ['Which rule covers leave during probation?', 'How to read the pay matrix, step by step', 'A made-up discussion about an exam'][i - 1], body: 'A made-up post for this check.\n\nSecond paragraph of the made-up post, long enough to take more than one line on a phone.', topic: 'GENERAL', question_id: i === 1 ? uuid('9', S.QS[0].id) : null, status: 'visible', reply_count: 3 - i, created_at: ago(i), last_activity_at: ago(i) }));
const REPLIES = [1, 2].map((i) => ({ id: uuid('6', i), thread_id: THREADS[0].id, user_id: i === 1 ? USERS.sample : uuid('a', 9), author_name: i === 1 ? 'Sample Student' : 'RuleDesk', author_is_team: i === 2, body: 'A made-up reply.', status: 'visible', created_at: ago(0) }));
const st = Object.fromEntries(S.QS.map((q) => [q.id, { st: q.st, saved: q.saved, note: q.note || null }]));
let goal = { target_exam: 'SSC CGL 2027', exam_date: new Date(Date.now() + 74 * 864e5).toISOString().slice(0, 10), daily_goal: 20 };
let newGoal = null, daily = {}, gone = new Set(); const log = [];
const SETS = (await (await fetch(REAL + '/rest/v1/topic_sets?select=slug&order=sort_order&limit=1', { headers: { apikey: KEY } })).json()).map((x) => x.slug);
const title = (t) => `Reference ${t.org ?? ''} ${t.title} Question Paper - ${t.y ?? ''}`;
const REV = { 'My mistakes': 'mistakes', 'Weak topics': 'weak' };
const slugOf = (t) => t.slug;
const attempts = S.TESTS.filter((t) => t.k !== 'revision').map((t) => ({
  id: uuid('b', t.id), started_at: ago(t.d), submitted_at: ago(t.d), score: t.s, total: t.tot, attempted: t.a, seconds_taken: t.sec, mode: t.m,
  custom_title: t.k === 'mock' || t.k === 'chapter' ? t.title : null,
  papers: t.k === 'paper' ? { slug: slugOf(t), title: title(t) } : null, topic_sets: t.k === 'topic' ? { slug: 'leave', title: t.title } : null }));
const revisions = S.TESTS.filter((t) => t.k === 'revision').map((t) => ({ id: uuid('c', t.id), submitted_at: ago(t.d), score: t.s, total: t.tot, attempted: t.a, seconds_taken: t.sec, mode: REV[t.title], test_mode: t.m }));
const opts = (q) => ({ option_a: q.o[0], option_b: q.o[1], option_c: q.o[2], option_d: q.o[3] });
const code = (t) => t.toUpperCase().replace(/\W+/g, '-').slice(0, 20);
const inView = (v, k) => S.QS.filter((q) => { const s = st[q.id]; return v === 'saved' ? s.saved : v === 'learned' ? s.st === 'l' : s.st === (k === 'skipped' ? 's' : 'w'); }).sort((a, b) => a.d - b.d);
const counts = () => ({ wrong: inView('open', 'wrong').length, skipped: inView('open', 'skipped').length, learned: inView('learned').length, saved: inView('saved').length });
const group = (l, f) => [...l.reduce((m, q) => m.set(f(q), (m.get(f(q)) ?? 0) + 1), new Map())];
const paperId = (pc) => uuid('d', Number(/\d+/.exec(pc)[0]));
const dq = (u) => { const D = S.DAILY, c = daily[u]; return { question_id: uuid('e', 1), question: D.q, ...opts(D), topic_name: D.t, paper_title: `Reference ${D.org} ${D.post} Question Paper - ${D.y}`, paper_slug: D.slug, chosen: c ?? null, correct: c ? L[D.k] : null, is_correct: c ? c === L[D.k] : null, explanation: c ? D.e : null, rule_citation: c ? D.r : null }; };
const rpc = {
  my_dashboard: (b, u) => { const n = u === 'new', c = counts(), today = (n ? 0 : 12) + (daily[u] ? 1 : 0), sum = (k) => S.TESTS.reduce((s, t) => s + t[k], 0);
    return { tests_done: n ? 0 : S.TESTS.length, answered: n ? (daily[u] ? 1 : 0) : sum('a'), correct: n ? 0 : sum('s'), answered_today: today, streak: n ? 0 : 4, best_streak: n ? 0 : 9, practised_today: !n,
      open_wrong: n ? 0 : c.wrong, open_skipped: n ? 0 : c.skipped, cleared: n ? 0 : c.learned, saved: n ? 0 : c.saved, weak_topics: n ? [] : S.WEAK.map(([a, r, t]) => ({ code: code(a), name: a, answered: t, correct: r })), recent: [], trend: [], goal: n ? newGoal : goal }; },
  daily_question: (b, u) => [dq(u)],
  answer_daily_question: (b, u) => { daily[u] = b.p_choice; return [dq(u)]; },
  my_paused_tests: (b, u) => (u === 'new' ? [] : S.PAUSED.filter((p) => !gone.has(uuid('f', p.id))).map((p) => ({ kind: 'attempt', id: uuid('f', p.id), title: p.k === 'paper' ? title(p) : p.title, mode: p.m, seconds_left: p.left, limit_seconds: 3600, answered: p.a, total: p.tot, paper_slug: p.k === 'paper' ? 'rd-cgl26-s04-ssc-cgl-tier-1-2026-shift-04' : null, topic_set: p.k === 'topic' ? 'PAY' : null, custom: false, revision_mode: null, updated_at: ago(0) }))),
  discard_paused_test: (b) => { gone.add(b.p_id); return null; },
  my_question_filters: (b, u) => { if (u === 'new') return { counts: { wrong: 0, skipped: 0, learned: 0, saved: 0 }, topics: [], papers: [] }; const l = inView(b.p_view, b.p_kind);
    return { counts: counts(), topics: group(l, (q) => q.t).map(([t, n]) => ({ code: code(t), name: t, n })).sort((a, c) => c.n - a.n), papers: group(l, (q) => q.pc).map(([p, n]) => ({ id: paperId(p), title: p, code: p, n })) }; },
  my_questions: (b, u) => { if (u === 'new') return []; const l = inView(b.p_view, b.p_kind).filter((q) => (!b.p_topic || code(q.t) === b.p_topic) && (!b.p_paper || paperId(q.pc) === b.p_paper)); const o = b.p_offset ?? 0;
    return l.slice(o, o + (b.p_limit ?? 20)).map((q) => ({ question_id: uuid('9', q.id), paper_slug: q.slug, paper_title: title({ org: q.org, title: q.post, y: q.y }), paper_code: q.pc, q_no: q.n, topic_code: code(q.t), topic_name: q.t, question: q.q, ...opts(q), chosen: q.c < 0 ? null : L[q.c], correct: L[q.k], explanation: q.e, rule_citation: q.r, rule_notes: q.rn.map((n) => '* ' + n).join('\n') || null, locked: false, times_wrong: q.w, times_seen: q.w, last_answered: ago(q.d), learned: st[q.id].st === 'l' && Boolean(st[q.id].by), saved: st[q.id].saved, note: st[q.id].note, total_count: l.length })); },
  topic_tests_visible: () => true, can_open_paper: () => true, is_premium: () => false, discussions_live: () => true, is_admin: (b, u) => u === 'admin', plans_visible: (b, u) => u === 'admin',
  start_topic_test: drawn('attempt_id'), start_custom_test: drawn('attempt_id'), start_chapter_test: drawn('attempt_id'), start_revision_test: drawn('session_id'), start_revision_practice: drawn('session_id'),
  check_practice_answer: (b) => { const i = TQ().findIndex((q) => uuid('9', q.id) === b.p_question); const c = (checkedNow[b.p_question] ??= b.p_choice); return [graded(S.QS[i], i, c)]; },
  save_test_progress: () => true, grade_attempt: grade, grade_revision: grade, log_search: () => null, log_app_error: () => null,
  resume_test: (b) => ({ kind: b.p_kind, id: b.p_id, mode: 'exam', title: 'Sample paused test', seconds_left: 1500, limit_seconds: 3000, elapsed_seconds: 1500, current_index: 2, answers: { [uuid('9', S.QS[0].id)]: 'B', [uuid('9', S.QS[1].id)]: 'A' }, marked: { [uuid('9', S.QS[1].id)]: true }, visited: { [uuid('9', S.QS[0].id)]: true, [uuid('9', S.QS[1].id)]: true, [uuid('9', S.QS[2].id)]: true }, questions: TQ().map(tq), checked: [], paper_id: null, paper_slug: null, topic_set: 'TW-01', custom: false, revision_mode: null }),
  discussion_question_ref: () => [{ paper_code: 'RD-317', paper_slug: S.QS[0].slug, paper_title: 'A sample paper', q_no: 22 }],
  descriptive_paper: () => [1, 2, 3].map((i) => ({ id: uuid('5', i), q_no: i, sub_part: '', q_label: `Q${i}`, question: 'A made-up descriptive question about noting and drafting in a government office?', marks: 10, word_limit: 200, topic_code: 'X', topic_name: 'Office procedure', core_thesis: 'A made-up main point.', model_answer: i === 3 ? null : 'A made-up answer.\n\nWith a second paragraph.', rule_citation: i === 3 ? null : 'Sample Rules, Rule 1 (made up)', rule_notes: '* One note\n* Another note', locked: i === 3 })),
  revision_options: (b, u) => { const n = u === 'new', c = counts(); return { open_wrong: n ? 0 : c.wrong, open_skipped: n ? 0 : c.skipped, saved: n ? 0 : c.saved, premium: false, weak_topics: n ? [] : S.WEAK.map(([a, r, t]) => ({ code: code(a), name: a, answered: t, correct: r })) }; },
  my_progress: (b, u) => { const day = (i) => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    if (u === 'new') return { topics: [], weeks: [], days: [], totals: { answered: 0, correct: 0, skipped: 0, questions_seen: 0 } };
    const names = [['Leave rules', 'Service rules', 44, 19], ['General Financial Rules', 'Finance', 48, 23], ['Constitution of India', 'Polity', 26, 14], ['Conduct rules', 'Service rules', 90, 74], ['Pension rules', 'Service rules', 62, 41], ['Pay and allowances', 'Service rules', 58, 44], ['Office procedure', 'Office work', 71, 58], ['Right to Information', 'Acts', 53, 40], ['English: grammar', 'English', 120, 79], ['Reasoning: series', 'Reasoning', 88, 52], ['Quantitative aptitude: percentages', 'Maths', 76, 31], ['Computer basics', 'Computers', 64, 55], ['Current affairs', 'General awareness', 70, 33], ['Disciplinary proceedings under the Central Civil Services rules', 'Service rules', 45, 20], ['Official Language', 'Acts', 21, 16], ['Vigilance', 'Office work', 18, 9], ['Reservation in services', 'Service rules', 2, 1], ['History', 'General awareness', 2, 0]];
    const topics = names.map(([name, grp, a, c], i) => ({ code: code(name), name, group: grp, answered: a, correct: c, skipped: i % 5, recent_answered: a > 40 ? 14 : 1, recent_correct: a > 40 ? 9 - (i % 3) : 1, earlier_answered: a > 40 ? a - 14 : a - 1, earlier_correct: a > 40 ? c - 9 + (i % 3) : 0, last_at: ago((i * 5) % 17), set_slug: i % 2 ? null : SETS[0] })).sort((x, y) => y.answered - x.answered);
    const w = [12, 40, 0, 66, 81, 95, 58, 120, 102, 74, 160, 150];
    return { topics, weeks: w.map((n, i) => ({ week: day(77 - i * 7), answered: n, correct: Math.round(n * (0.5 + i / 60)) })), days: Array.from({ length: 84 }, (_, i) => ({ day: day(83 - i), answered: (i * 7) % 5 === 0 ? 10 + (i % 4) * 14 : 0 })), totals: { answered: 958, correct: 592, skipped: 40, questions_seen: 700 } }; },
  mark_mistake_learned: (b) => { const s = st[Number(b.p_question.slice(-12))]; s.st = b.p_learned ? 'l' : 'w'; s.by = b.p_learned; return true; },
  save_question: (b) => { const s = st[Number(b.p_question.slice(-12)) % 1000]; s.saved = b.p_saved; if (!b.p_saved) s.note = null; else if (b.p_note != null) s.note = b.p_note.trim() || null; return b.p_saved; },
  test_review: (b, u) => { const t = [...attempts, ...revisions].find((x) => x.id === b.p_id); if (!t || u === 'new') return { error: 'TEST_NOT_FOUND' };
    return Array.from({ length: t.total }, (_, i) => { const q = S.QS[(i + 7) % S.QS.length], k = (i * 7) % t.total, r = k < t.score ? 'r' : k < t.attempted ? 'w' : 's'; const c = r === 'r' ? q.k : r === 's' ? -1 : q.c < 0 ? (q.k + 1) % 4 : q.c;
      return { question_id: uuid('9', q.id + 1000 * (1 + Math.floor((i + 7) / S.QS.length))), q_no: i + 1, question: q.q, ...opts(q), chosen: c < 0 ? null : L[c], correct: L[q.k], is_correct: r === 'r', explanation: q.e, rule_citation: q.r, rule_notes: q.rn.join('\n') || null, similar_example: i === 1 ? 'A sample similar example.' : null, locked: false }; }); },
};
const jwt = (who, sh = process.env.SHARD ?? '') => [{ alg: 'HS256', typ: 'JWT' }, { sub: USERS[who], who, sh, role: 'authenticated', aud: 'authenticated', email: 'sample@example.com', exp: 4102444800, iat: 1766600000 }].map((x) => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.') + '.c2ln';
export const session = (who) => ({ access_token: jwt(who), token_type: 'bearer', expires_in: 3600000, expires_at: 4102444800, refresh_token: 'none', user: user(who) });
const user = (who) => ({ id: USERS[who], aud: 'authenticated', role: 'authenticated', email: 'sample@example.com', app_metadata: {}, user_metadata: {}, created_at: ago(30) });
const public_ = new Map();
const READS = new Set(['site_flags', 'daily_quiz_home', 'daily_quiz_visible', 'home_data', 'topic_set_counts', 'search_concepts', 'search_questions', 'question_options', 'custom_tests_visible', 'topic_tests_visible', 'discussions_visible', 'open_access', 'plans_visible', 'topic_test_config', 'concept_chapters', 'descriptive_paper']);
export const calls = log;
export const server = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x'), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  if (q.method === 'OPTIONS') { r.writeHead(200, cors); return r.end(); }
  let raw = ''; for await (const c of q) raw += c;
  const send = (v, s = 200) => { r.writeHead(s, { ...cors, 'content-type': 'application/json' }); r.end(JSON.stringify(v)); };
  let who = null, sh = ''; try { ({ who, sh } = JSON.parse(Buffer.from((q.headers.authorization ?? '').split('.')[1], 'base64url'))); who ??= null; } catch {}
  const p = u.pathname;
  if (p === '/__calls') { const v = testCalls; testCalls = []; checkedNow = {}; return send(v); }
  const one = (q.headers.accept ?? '').includes('pgrst.object'), sendRows = (l) => { const n = l.length; r.writeHead(200, { ...cors, 'content-type': 'application/json', 'content-range': `${n ? `0-${n - 1}` : '*'}/${n}` }); r.end(q.method === 'HEAD' ? undefined : JSON.stringify(one ? l[0] ?? null : l)); };
  if (/start_|check_practice|save_test|grade_|resume_test/.test(p) || (p === '/rest/v1/attempts' && q.method === 'POST')) testCalls.push([p.split('/').pop(), raw]);
  if (p === '/__quiz') { modes[u.searchParams.get('sh')] = u.searchParams.get('v'); return send(1); }
  if (p === '/__live') { live.on = true; return send(1); }
  if (p === '/auth/v1/user') return who ? send(user(who)) : send({ message: 'no user' }, 401);
  if (p.startsWith('/auth/')) return send({ keys: [] });
  const fn = p.match(/^\/rest\/v1\/rpc\/(\w+)/)?.[1];
  const dq0 = fn ? dailyQuiz(fn, raw ? JSON.parse(raw) : {}, who, sh) : undefined;
  if (dq0 && !dq0.add) { log.push(fn); return dq0.error ? send({ message: dq0.error, code: 'P0001' }, 400) : send(dq0.v); }
  if (dq0?.add) return send([...dq0.add, ...(rpc.my_paused_tests({}, who))]);
  if (fn && rpc[fn] && !(fn === 'topic_tests_visible' && !who)) { if (!who) return send({ message: 'NOT_SIGNED_IN' }, 400); await new Promise((d) => setTimeout(d, { my_questions: 500, revision_options: 900, my_progress: 1300 }[fn] ?? 0)); const v = rpc[fn](raw ? JSON.parse(raw) : {}, who); log.push(fn); return v?.error ? send({ message: v.error, code: 'P0001' }, 400) : send(v); }
  if (who && q.method === 'POST' && p === '/rest/v1/attempts') return send(one ? { id: uuid('7', 1) } : [{ id: uuid('7', 1) }], 201);
  if (who && q.method === 'POST' && p === '/rest/v1/paper_views') return send(null, 201);
  if (who && p === '/rest/v1/questions' && q.method === 'GET') return sendRows(u.searchParams.get('id') ? [tq(S.QS[0], 21)] : TQ().map(tq));
  if (who && p === '/rest/v1/discussion_threads') return sendRows(THREADS.filter((t) => !u.searchParams.get('id') || u.searchParams.get('id') === `eq.${t.id}`));
  if (who && p === '/rest/v1/discussion_replies') return sendRows(REPLIES.filter((t) => !u.searchParams.get('thread_id') || u.searchParams.get('thread_id') === `eq.${t.thread_id}`));
  if (who && p === '/rest/v1/paper_submissions') return sendRows(['pending', 'approved', 'rejected'].map((status, i) => ({ id: uuid('4', i), organisation: 'Sample Institute', post: 'Junior Assistant', exam_year: 2025, file_name: 'sample.pdf', file_path: 'x/sample.pdf', status, created_at: ago(i), user_id: USERS.sample, note: null, admin_note: status === 'rejected' ? 'Made-up reason.' : null, reject_reason: null, file_size: 1000 })));
  if (who && p === '/rest/v1/plans') return sendRows([['m1', 'One month', 9900, 30], ['m3', 'Three months', 19900, 90], ['y1', 'One year', 49900, 365]].map(([code, name, price_paise, days]) => ({ code, name, price_paise, days })));
  if (who && /^\/rest\/v1\/(paper_views|subscriptions|payments|feedback)$/.test(p)) return sendRows([]);
  if (who === 'admin' && p === '/rest/v1/profiles') return sendRows([{ id: USERS.admin, full_name: 'Sample Admin', email: 'sample@example.com', is_admin: true, created_at: ago(1) }]);
  if (who === 'admin' && p === '/rest/v1/attempts' && q.method === 'GET') { const id = u.searchParams.get('id')?.replace('eq.', ''); return sendRows(dailyAttempts(who, sh).filter((x) => !id || x.id === id)); }
  if (who && fn === 'site_flags') { const a = await fetch(REAL + q.url, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: raw || '{}' }); return send({ ...(await a.json()), topic_tests: true, custom_tests: true, discussions: true, plans: who === 'admin', plans_live: false, is_admin: who === 'admin', daily_quiz: who !== 'new' }); }
  if (who && /^\/rest\/v1\/(attempts|revision_sessions|saved_questions|profiles|student_goals)$/.test(p)) {
    const t = p.split('/').pop(), id = u.searchParams.get('id')?.replace('eq.', ''), lim = Number(u.searchParams.get('limit') ?? 1000);
    if (t === 'profiles') return send([{ full_name: 'Ravi Kumar', is_admin: false }]);
    if (t === 'student_goals') { const g = JSON.parse(raw); if (who === 'new') newGoal = g; else goal = g; return send(null, 201); }
    if (u.searchParams.get('user_id') !== `eq.${USERS[who]}`) { log.push(`NO USER FILTER on ${t}`); return send({ message: 'no user filter' }, 400); }
    if (who === 'new') return send([]);
    if (t === 'saved_questions') return send(S.QS.filter((x) => st[x.id].saved).map((x) => ({ question_id: uuid('9', x.id + 1000), note: st[x.id].note })));
    return sendRows((t === 'attempts' ? [...dailyAttempts(who, sh), ...attempts] : revisions).filter((x) => !id || x.id === id).slice(0, lim));
  }
  // A draft paper, which only the admin can read.
  if (who === 'admin' && p === '/rest/v1/papers' && u.searchParams.get('slug') === 'eq.zz-draft') { const a = await fetch(REAL + q.url.replace('zz-draft', 'rd-312-iit-tirupati-deputy-registrar-2024'), { headers: { apikey: KEY } }); const l = await a.json(); return sendRows((Array.isArray(l) ? l : []).map((x) => ({ ...x, slug: 'zz-draft', status: 'draft', title: 'A made-up draft paper' }))); }
  // Public lists: only reads, without the made-up sign-in.
  if (q.method !== 'GET' && q.method !== 'HEAD' && !READS.has(fn)) { log.push(`REFUSED ${q.method} ${p}`); return send({ message: 'not in the stand-in' }, 404); }
  const key = q.method + q.url + (q.headers.range ?? '') + raw;
  if (!public_.has(key)) public_.set(key, (async () => { const a = await fetch(REAL + q.url, { method: q.method, headers: { apikey: KEY, 'content-type': 'application/json', ...(q.headers.range ? { range: q.headers.range } : {}), ...(q.headers.prefer ? { prefer: q.headers.prefer } : {}) }, body: raw || undefined }); return { s: a.status, t: await a.text(), h: { 'content-range': a.headers.get('content-range') ?? '' } }; })());
  const a = await public_.get(key); if (a.s >= 400) { public_.delete(key); log.push(`REAL ${a.s} ${p} ${a.t.slice(0, 200)}`); } r.writeHead(a.s, { ...cors, 'content-type': 'application/json', ...a.h }); r.end(q.method === 'HEAD' ? undefined : a.t);
});
if (process.argv[2] === 'serve') { server.listen(4100); setInterval(() => fs.writeFileSync('/tmp/mock-calls.json', JSON.stringify(log)), 500); }
