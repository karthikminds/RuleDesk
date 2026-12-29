const http = require('http'), fs = require('fs');
const EX = require('./exams.json');
const org = (n, s, id) => ({ id, name: n, slug: s });
const P = (code, slug, title, post, year, date, type, n, min, o) => ({ id: code, code, slug, title, post, exam_year: year, exam_date_text: date, paper_type: type, question_count: n, duration_min: min, org_id: 'o1', access: 'free_quota', focus: 'office', has_pdf: true, has_answer_pdf: true, organisations: { name: o, slug: 'x' } });
const papers = [
  P('RD-312', 'rd-312', 'Reference IIT Tirupati Question Paper - Deputy Registrar 2024', 'Deputy Registrar', 2024, 'Adv. 02/2024', 'objective', 60, 60, 'IIT Tirupati'),
  P('RD-319', 'rd-319', 'Reference IIT Tirupati Question Paper - Junior Superintendent - CPT & Subjective 2018', 'JS', 2018, '15 Nov 2018', 'descriptive', 10, null, 'IIT Tirupati'),
  P('RD-314', 'rd-314', 'Reference IIT Ropar Question Paper - Superintendent 2023', 'Superintendent', 2023, '17 Nov 2023', 'objective', 69, 90, 'IIT Ropar'),
  P('RD-MCQ-CH15', 'ch15', 'RuleDesk Chapter Practice - Chapter 15: General Financial Rules (GFR 2017)', 'x', 2026, null, 'objective', 300, 300, 'RuleDesk')];
const orgId = (o) => 'o' + o.length + o.charCodeAt(o.length - 1);
for (const [i, o, l, y, sl] of EX) if (!papers.some((x) => x.slug === sl)) papers.push({ ...P('RD-' + (400 + i), sl, `Reference ${o} Question Paper - ${l}`, l.replace(/ 20\d\d.*/, ''), y, null, i % 9 ? 'objective' : 'descriptive', 100, 120, o), org_id: orgId(o), status: 'published', organisations: { name: o, slug: 's' + orgId(o) } });
const QZ = (o) => ({ score: null, total: null, set_no: 2, seconds: null, open_left: null, questions: 30, quiz_date: '2026-12-29', open_ranked: false, done_attempt: null, open_attempt: null, ...o });
const qs = [
  ['Under which rule of the CCS (CCA) Rules, 1965 is a Government servant placed under suspension?', 'Rule 3', 'Rule 8', 'Rule 14', 'Rule 10', 'D'],
  ['Fill in the blank with the appropriate preposition: Do you agree ________ me?', 'on', 'to', 'with', 'at', 'C'],
  ['The Sarva Shiksha Abhiyan (SSA) was launched to:', 'Promote higher education in technical institutes', 'Ensure free and compulsory education for children aged 6–14 years', 'Provide vocational training to adults', 'Offer scholarships to postgraduate students', 'B'],
].map((q, i) => ({ id: 'q' + i, question_id: 'q' + i, attempt_id: 'att1', pos: i + 1, q_no: i + 1, question: q[0], option_a: q[1], option_b: q[2], option_c: q[3], option_d: q[4], correct: q[5], topic_code: 'ENG', difficulty: null }));
const graded = (ans) => qs.map((q) => ({ question_id: q.id, q_no: q.q_no, chosen: ans[q.id] || null, correct: q.correct, is_correct: ans[q.id] === q.correct, explanation: 'Rule 10 says who may place a Government servant under suspension, and when.', rule_citation: 'Rule 10, CCS (CCA) Rules, 1965', rule_notes: '* More than 48 hours in custody means deemed suspension.\n* Suspension is not a penalty.', similar_example: null, locked: false }));
const calls = []; let mode = { del: 200 };
async function api(route) {
  const u = new URL(route.request().url()); const m = route.request().method(); const b = route.request().postData(); const p = u.pathname;
  const J = (x, s = 200, h = {}) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*', ...h }, body: JSON.stringify(x) });
  if (m === 'OPTIONS') return J({});
  const one = (route.request().headers()['accept'] || '').includes('pgrst.object');
  calls.push(m + ' ' + p + u.search.slice(0, 700));
  if (p.includes('/functions/v1/delete-account')) { calls.push('DELETE BODY ' + b); return mode.del === 200 ? J({ deleted: true }) : J({ error: 'X' }, mode.del); }
  if (p.startsWith('/auth/v1')) { const user = { id: 'u1', email: 's@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' };
    if (p.includes('logout')) return J({}, 204); if (p.includes('/user')) return J(user);
    if (p.includes('token')) return JSON.parse(b || '{}').password === 'right-one' || p.includes('refresh') || u.search.includes('refresh') ? J({ access_token: 'mock', refresh_token: 'mock', token_type: 'bearer', expires_in: 9e6, expires_at: 4e9, user }) : J({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400); return J({}); }
  if (p === '/api/app/version') return J({ version: '9.0.0', oldest: '2.0.0' });
  if (p === '/download') return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1 style="font-size:60px">Download page</h1>' });
  if (p.startsWith('/api/') || p.startsWith('/auth/google')) return J({}, 404);
  if (p.includes('/rest/v1/papers')) { const sl = u.searchParams.get('slug'); if (sl) { const x = papers.find((y) => 'eq.' + y.slug === sl); return J(one ? x : [x]); } return J(papers, 200, { 'content-range': '0-2/3' }); }
  if (p.includes('/rest/v1/questions')) return m === 'HEAD' ? route.fulfill({ status: 200, headers: { 'content-range': '0-2/3', 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' } }) : J(qs);
  if (p.includes('/rest/v1/organisations')) return J([org('IIT Tirupati', 'x', 'o1'), org('IIT Ropar', 'y', 'o2')]);
  if (p.includes('/rest/v1/profiles')) return J(one ? { full_name: 'Test Student' } : [{ full_name: 'Test Student' }]);
  if (p.includes('/rest/v1/topic_sets')) return J([{ code: 'TW-01', slug: 'g', title: 'GFR 2017 & Public Procurement', description: null, sort_order: 1, topic_codes: ['GFR'] }, { code: 'TW-02', slug: 'c', title: 'CCS Service, Conduct, CCA, Leave & Pension Rules', description: null, sort_order: 2, topic_codes: ['FRSR-PAY'] }]);
  if (p.includes('/rest/v1/attempts')) return m === 'POST' ? J(one ? { id: 'att1' } : [{ id: 'att1' }], 201) : J([{ id: 'a1', submitted_at: '2026-12-20T10:00:00Z', score: 41, total: 60, custom_title: null, mode: 'exam', papers: { slug: 'rd-312', title: papers[0].title }, topic_sets: null }, { id: 'a2', submitted_at: '2026-12-21T10:00:00Z', score: 20, total: 25, custom_title: 'Chapter 15: General Financial Rules (GFR 2017)', mode: 'practice', papers: null, topic_sets: null }]);
  if (p.includes('/rest/v1/revision_sessions')) return J([{ id: 'r1', submitted_at: '2026-12-19T10:00:00Z', score: 7, total: 20, mode: 'saved' }]);
  const f = p.split('/rpc/')[1];
  const body = b ? JSON.parse(b) : {};
  if (p.includes('/rest/v1/saved_questions')) return J([{ question_id: 'q1' }]);
  if (f) calls.push('RPC ' + f + ' ' + JSON.stringify(body).slice(0, 300));
  if (mode.fail === f) return J({ code: 'P0001', message: mode.failMsg || 'boom' }, 400);
  const daily = (c) => [{ ...qs[2], topic_name: 'Polity and governance', paper_title: 'x', paper_slug: 'x', chosen: c, correct: c ? 'B' : null, is_correct: c ? c === 'B' : null, explanation: c ? 'SSA was launched in 2001 for universal elementary education.' : null, rule_citation: c ? 'Article 21A' : null }];
  switch (f) {
    case 'daily_quiz_home': return J({ live: true, ready: true, today: 2, streak: mode.quizDone ? 2 : 1, minutes: 20, can_rank: !mode.quizDone, is_admin: false, days_left: null, hide_name: false, board_name: null, done_today: !!mode.quizDone, today_date: '2026-12-29', best_streak: 2,
      quizzes: [QZ(mode.quizDone ? { score: 24, total: 30, seconds: 725, done_attempt: 'd1' } : {}), QZ({ set_no: 1, quiz_date: '2026-12-28', score: 21, total: 30, seconds: 900, done_attempt: 'd0' })] });
    case 'daily_quiz_board': return J({ set_no: 2, quiz_date: '2026-12-29', students: 3, rows: [{ place: 1, name: 'Ravi', score: 28, total: 30, seconds: 610, me: false }, { place: 2, name: 'Test', score: 24, total: 30, seconds: 725, me: true }, { place: 3, name: 'Venkatasubramaniyam', score: 20, total: 30, seconds: 1100, me: false }], me: { place: 2, score: 24, total: 30, seconds: 725, in_top: true } });
    case 'start_daily_quiz': return J(qs.map((q) => ({ ...q, set_no: 2, quiz_date: '2026-12-29', minutes: 20, ranked: body.p_mode === 'exam', seconds_left: 1200 })));
    case 'most_asked_visible': return J(true);
    case 'most_asked': return J(require('./asked.json'));
    case 'most_asked_test_info': return J({ title: 'Most asked: GFR test', questions: 50 });
    case 'start_most_asked_test': case 'start_custom_test': return J(qs);
    case 'start_revision_practice': return J(qs.map((q) => ({ ...q, session_id: 's1' })));
    case 'my_question_filters': return J({ counts: { wrong: 3, skipped: 1, learned: 2, saved: 2 }, topics: [{ code: 'ENG', name: 'English', n: 3 }], papers: [{ id: 'RD-312', title: papers[0].title, code: 'RD-312', n: 3 }] });
    case 'revision_options': return J({ open_wrong: 9, open_skipped: 3, saved: 2, weak_topics: [{ code: 'CCA', name: 'CCS (CCA) Rules, 1965', answered: 30, correct: 8 }], premium: true });
    case 'descriptive_paper': return J([{ id: 'd1', q_no: 1, sub_part: null, q_label: null, question: 'Write a note on delegation of financial powers.', marks: 10, word_limit: 200, topic_name: 'GFR', core_thesis: 'Powers flow from the DFPR.', model_answer: 'The Delegation of Financial Powers Rules lay down who may sanction what.', rule_citation: 'Rule 13, DFPR', locked: false }]);
    case 'resume_test': return J({ kind: 'attempt', id: 'a9', mode: 'practice', title: 'Chapter 15: General Financial Rules (GFR 2017)', paper_id: null, paper_slug: null, topic_set: null, custom: true, seconds_left: null, limit_seconds: 1500, elapsed_seconds: 30, current_index: 1, answers: { q0: 'A' }, marked: {}, visited: {}, questions: qs, checked: graded({ q0: 'A' }).slice(0, 1) });
    case 'daily_question': return J(daily(mode.daily || null));
    case 'answer_daily_question': mode.daily = body.p_choice; return J(daily(body.p_choice));
    case 'start_chapter_test': return J(qs);
    case 'start_revision_test': return J(qs.map((q) => ({ ...q, session_id: 's1' })));
    case 'grade_revision': return J(graded(body.p_answers));
    case 'save_question': return J(body.p_saved);
    case 'mark_mistake_learned': return J(true);
    case 'test_review': return J(graded({ q0: 'A', q1: 'C' }).map((g) => ({ ...qs.find((q) => q.id === g.question_id), ...g })));
    case 'log_app_error': return J(null);
    case 'my_progress': { const wk = [...Array(12)].map((_, i) => { const d = new Date(Date.UTC(2026, 9, 5 + 7 * i)); return { week: d.toISOString().slice(0, 10), answered: [0, 0, 12, 40, 25, 0, 60, 88, 31, 20, 24, 12][i], correct: 5 }; });
      return J({ weeks: wk, days: [], totals: { answered: 312, correct: 214, skipped: 20, questions_seen: 300 }, topics: [
        { code: 'GFR', name: 'General Financial Rules and public procurement', answered: 120, correct: 90, skipped: 2, last_at: '2026-12-20T10:00:00Z' }, { code: 'ENG', name: 'English', answered: 80, correct: 40, skipped: 0, last_at: '2026-12-22T10:00:00Z' }, { code: 'CCA', name: 'CCS (CCA) Rules, 1965', answered: 30, correct: 8, skipped: 0, last_at: '2026-12-01T10:00:00Z' }] }); }
    case 'my_dashboard': return J({ tests_done: 6, answered: 312, correct: 214, answered_today: 12, streak: 3, best_streak: 5, open_wrong: 9, saved: 2, goal: { daily_goal: 20 } });
    case 'my_paused_tests': return J([{ kind: 'attempt', id: 'p1', title: 'GFR 2017 & Public Procurement', mode: 'exam', seconds_left: 810, limit_seconds: 1500, answered: 11, total: 25, paper_slug: null, topic_set: 'TW-01', custom: false, revision_mode: null, updated_at: '2026-12-24T09:00:00Z' }]);
    case 'topic_tests_visible': case 'custom_tests_visible': case 'can_open_paper': return J(true);
    case 'topic_set_counts': return J([{ code: 'TW-01', questions: 781 }, { code: 'TW-02', questions: 3682 }]);
    case 'topic_test_config': return J([{ questions: 25, minutes: 25 }]);
    case 'concept_chapters': return J([{ code: 'RD-MCQ-CH15', slug: 'ch15', title: 'RuleDesk Chapter Practice - Chapter 15: General Financial Rules (GFR 2017)', question_count: 300, topic_code: 'GFR', topic_name: 'GFR', topic_sort: 1 }]);
    case 'my_questions': return mode.empty || body.p_offset > 0 ? J([]) : J((body.p_view === 'saved' ? qs.slice(0, 2) : qs).map((q) => ({ saved: body.p_view === 'saved', note: body.p_view === 'saved' && q.id === 'q0' ? 'Look at the prefix im-' : null, rule_notes: '* A note', ...q, question_id: q.id, paper_title: 'x', paper_code: 'RD-204', topic_name: 'English', chosen: 'A', explanation: 'Because of the meaning.', rule_citation: null, locked: false, times_wrong: 2, times_seen: 2, last_answered: '2026-12-28T10:00:00Z', paper_slug: 'rd-312', learned: false, total_count: body.p_view === 'saved' ? 5 : 3 })));
    case 'start_topic_test': return J(qs);
    case 'check_practice_answer': return J(graded({ [body.p_question]: body.p_choice }).filter((x) => x.question_id === body.p_question));
    case 'grade_attempt': return J(graded(body.p_answers));
    case 'save_test_progress': return J(null);
    case 'search_concepts': return J([{ question_id: 'h1', paper_code: 'RD-204', paper_slug: 'x', question: 'Under FR 56(j), who may retire a Government servant in public interest?', correct_text: 'The appropriate authority', explanation: 'FR 56(j) gives the appropriate authority this power.', topic_name: 'Service', rule_citation: 'FR 56(j)', locked: false }]);
  }
  calls.push('UNMOCKED ' + p); return J([]);
}

http.createServer((q, r) => { let body = ''; q.on('data', (c) => { body += c; }); q.on('end', async () => {
  const route = { request: () => ({ url: () => 'http://x' + q.url, method: () => q.method, postData: () => body || null, headers: () => q.headers }),
    fulfill: (o) => { r.writeHead(o.status || 200, { ...(o.contentType ? { 'content-type': o.contentType } : {}), ...(o.headers || {}) }); r.end(o.status === 204 ? undefined : o.body); } };
  const n = calls.length;
  try { await api(route); } catch (e) { r.writeHead(500); r.end(String(e)); calls.push('ERR ' + q.url + ' ' + e.message); }
  fs.appendFileSync('/tmp/calls.txt', calls.slice(n).join('\n') + '\n'); }); }).listen(4400, '0.0.0.0', () => console.log('up'));
