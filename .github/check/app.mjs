// Opens the web build of the app in the runner's own Chrome; no packages needed.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { session } from './mock.mjs';
const ROOT = '/tmp/web', OUT = 'out/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png' };
http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, 'index.html'); r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(3200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chrome, ws;
for (let t = 0; t < 3 && !ws; t++) {
  chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-web-security', `--remote-debugging-port=${9333 + t}`, `--user-data-dir=/tmp/cdp${t}`, 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${9333 + t}/json`)).json(); const u = l.find((x) => x.type === 'page')?.webSocketDebuggerUrl; if (u) ws = new WebSocket(u); else await sleep(250); } catch { await sleep(250); } }
}
await new Promise((r) => { ws.onopen = r; });
let id = 0; const wait = new Map(); const errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d.result ?? d); wait.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 300) ?? d.params.exceptionDetails.text);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)); };
const cmd = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (e) => { const r = await cmd('Runtime.evaluate', { expression: `(async()=>{${e}})()`, awaitPromise: true, returnByValue: true }); return r.result?.value ?? r.exceptionDetails?.exception?.description; };
await cmd('Page.enable'); await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
const size = (width, height) => cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
const go = async (p, ms = 5000) => { await cmd('Page.navigate', { url: 'http://localhost:3200' + p }); await sleep(900); let was = '', same = 0; for (let i = 0; i < ms / 300 + 10 && same < 4; i++) { await sleep(300); const now = await js("return document.querySelector('[role=progressbar]') ? Math.random()+'' : document.body.innerText+document.querySelectorAll('*').length"); same = now === was && String(now).length > 60 ? same + 1 : 0; was = now; } };
const shot = async (n) => { const r = await cmd('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`${OUT}${n}.png`, Buffer.from(r.data, 'base64')); };
let checks = 0, failed = 0;
const ok = (v, name, more) => { checks++; if (v !== true) { failed++; console.log('FAIL', name, JSON.stringify(more ?? v)); } };
// Only what is on the screen now (older screens of the stack stay in the page, hidden).
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `
window.vis=(e)=>{const b=e.getBoundingClientRect(); if(!b.width||!b.height) return false; for(let x=e;x;x=x.parentElement){const c=getComputedStyle(x); if(c.display==='none'||c.visibility==='hidden'||x.getAttribute('aria-hidden')==='true') return false;} return true};
window.leaf=()=>[...document.querySelectorAll('[dir=auto],[dir]')].filter(e=>e.tagName!=='SPAN'&&vis(e)&&!e.parentElement.closest('[dir]')).map(e=>e.innerText.trim()).filter(x=>x&&x.charCodeAt(0)<0xe000).join(' | ');
window.qs=()=>[...document.querySelectorAll('[role=button]')].filter(e=>vis(e)&&/\\d+ [A-Z][a-z]{2}$/.test(e.innerText.trim())&&e.getAttribute('aria-label'));
window.press=(t,nth)=>{const a=[...document.querySelectorAll('[role],[tabindex="0"]')].filter(x=>vis(x)&&((x.getAttribute('aria-label')||'').includes(t)||x.innerText.includes(t)));const l=a.filter(x=>!a.some(y=>y!==x&&x.contains(y)));const e=l[nth];if(!e)return 'NOT FOUND '+t;e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return {x:b.x+Math.min(30,b.width/2),y:b.y+Math.min(14,b.height/2),h:b.height,w:b.width}};
` });
const text = async () => (await js('return leaf()')) ?? '';
const tap = async (t, nth = 0, ms = 900) => { const b = await js(`const p=press(${JSON.stringify(t)},${nth}); await new Promise(r=>setTimeout(r,150)); return typeof p==='string'?p:press(${JSON.stringify(t)},${nth})`);
  if (typeof b !== 'object') { ok(false, `tap ${t}`, b); return null; }
  for (const type of ['mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: 'left', clickCount: 1 });
  await sleep(ms); return b; };
const has = (t, words, name) => { for (const w of words) ok(t.includes(w), `${name}: "${w}"`, t.slice(0, 1500)); };
const not = (t, words, name) => { for (const w of words) ok(!t.includes(w), `${name}: no "${w}"`, t.slice(0, 1500)); };
const wide = (name) => js(`const W=innerWidth; return [...document.querySelectorAll('*')].filter(e=>vis(e)&&e.getBoundingClientRect().right>W+1).filter(e=>{for(let x=e.parentElement;x;x=x.parentElement){if(['auto','scroll'].includes(getComputedStyle(x).overflowX)&&x.scrollWidth>x.clientWidth)return false}return true}).slice(0,3).map(e=>e.innerText.slice(0,60)+' '+Math.round(e.getBoundingClientRect().right))`).then((v) => ok(Array.isArray(v) && v.length === 0, `${name} fits`, v));
const heights = (re) => js(`return [...document.querySelectorAll('[role=button]')].filter(e=>vis(e)&&${re}.test(e.getAttribute('aria-label')||'')).map(e=>Math.round(e.getBoundingClientRect().height))`);
let who = null, script = null;
const as = async (w) => { who = w; if (script) await cmd('Page.removeScriptToEvaluateOnNewDocument', { identifier: script });
  script = (await cmd('Page.addScriptToEvaluateOnNewDocument', { source: w ? `localStorage.setItem('sb-localhost-auth-token', ${JSON.stringify(JSON.stringify(session(w)))})` : `localStorage.removeItem('sb-localhost-auth-token')` })).identifier;
  await go('/', 1500); await js('localStorage.clear()'); };


const path_ = () => js('return location.pathname+location.search');
const sc = `const S=[...document.querySelectorAll('div')].filter(d=>vis(d)&&d.scrollHeight>d.clientHeight+50&&['auto','scroll'].includes(getComputedStyle(d).overflowY)).at(-1);`;
const cur = () => js(`return [...document.querySelectorAll('[role=tab][aria-selected=true]')].filter(e=>vis(e)&&['Dashboard','Mistakes','Revision','Progress','My tests'].includes(e.innerText.trim())).map(e=>e.innerText.trim()).join()`);
const NAMES = ['Dashboard', 'Mistakes', 'Revision', 'Progress', 'My tests'];
const headGap = (n) => js(`const h=[...document.querySelectorAll('[role=heading]')].filter(e=>vis(e)&&e.innerText.trim()==='${n === 'Dashboard' ? 'What to do now' : n}').find(e=>{for(let x=e;x;x=x.parentElement)if(['auto','scroll'].includes(getComputedStyle(x).overflowY))return true}); if(!h) return ['none',location.pathname]; let S=h; while(!['auto','scroll'].includes(getComputedStyle(S).overflowY)) S=S.parentElement; return [Math.round(h.getBoundingClientRect().top-S.getBoundingClientRect().top), Math.round(S.scrollTop), S.scrollTop+S.clientHeight>=S.scrollHeight-3]`);
const tabPress = async (n, ms) => { const b = await js(`const e=[...document.querySelectorAll('[role=tab]')].filter(e=>vis(e)&&e.innerText.trim()==='${n}')[0]; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}`); for (const type of ['mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: 'left', clickCount: 1 }); await sleep(ms); };
const at = async (n, name) => { const g = await headGap(n); ok(await cur() === n && (n === 'Dashboard' ? g[1] === 0 : (g[0] >= 8 && g[0] <= 24) || g[2]), name, [g, await cur()]); };

// ---- Home ----
await as('sample');
for (const W of [360, 390]) { await size(W, 1500); await go('/', 7000); await shot(`home-${W}`); await wide(`home ${W}`); }
let t = await text(); console.log('HOME', t);
has(t, ['Hello, Ravi', 'SSC CGL 2027, 74 days to go. Change', '12 of 20', 'day streak', '18', '958', '62%', '24', 'Open My study', 'Pay calculator', 'My mistakes', 'My tests', 'My study'], 'home');
not(t, ['What to do now', 'Recent tests', 'See my progress', 'undefined', 'NaN'], 'home');
await tap('4 day streak'); has(await text(), ['best streak'], 'best streak');
await size(390, 844);
for (const [press, n] of [['Open My study', 'Dashboard'], ['24 mistakes', 'Mistakes'], ['958 answered', 'Progress'], ['18 tests', 'My tests'], ['Revise what you missed', 'Mistakes'], ['Scores and history', 'My tests']]) { await go('/', 5000); await tap(press, 0, 4500); ok((await path_()).startsWith('/study'), `${press} opens My study`, await path_()); await at(n, `${press} lands on ${n}`); }
// and again without a fresh start: the tab is already loaded
await tabPress('Progress', 1700); await at('Progress', 'then Progress');

// ---- My study ----
for (const W of [360, 390]) { await size(W, 4300); await go('/study', 7000); await sleep(1500); await shot(`study-${W}`); await wide(`study ${W}`); ok(await js(`const e=[...document.querySelectorAll('[role=tab]')].filter(e=>vis(e)&&e.innerText.trim()==='My tests')[0]; return e.getBoundingClientRect().right<=innerWidth+1`), `tabs fit ${W}`); }
t = await text(); console.log('STUDY', t);
has(t, ['My study', 'Hello, Ravi', '74 days to go. Change', 'What to do now', '38 of 100, 22m left', 'Your 24 mistakes', 'Question of the day', 'Take a full paper', 'Last 10 scores', 'To revise 24', 'Skipped 6', 'Learned 6', 'Saved 5', 'See all 24 to revise', 'Pick how many questions. No negative marks.', '24 wrong, 6 skipped', '3 topics', 'Both together', '5 saved', 'One weak topic', '19 of 44 right, 43%', '958 answered, 62% right. Practised 17 of 84 days.', 'Questions per week', 'This week', 'Practice calendar', 'By topic', 'Getting there, 79 of 120', 'See all 18 topics', '18 tests, 62% right. Tap a test', 'Assistant Registrar (LDE)', 'See all 18 tests'], 'study');
not(t, ['undefined', 'NaN', 'null', 'Recent tests', 'could not load'], 'study');
await size(390, 844); await go('/study', 6000); await sleep(1500); await at('Dashboard', 'starts on Dashboard');
for (const n of ['Revision', 'My tests', 'Mistakes', 'Progress', 'Dashboard']) { await tabPress(n, 120); ok(await cur() === n, `marked at once ${n}`, await cur()); await sleep(1600); await at(n, `tab goes to ${n}`); if (n !== 'Dashboard') await shot(`at-${n.replace(' ', '-')}`); }
const seen = []; const H = await js(`${sc} return S.scrollHeight`); for (let y = 0; y <= H; y += 100) { await js(`${sc} S.scrollTop=${y}`); await sleep(70); const c = await cur(); if (seen.at(-1) !== c) seen.push(c); } ok(seen.join() === NAMES.join(), 'tabs follow scrolling', seen);
// question of the day, goal, discard
await tabPress('Dashboard', 1600); await tap('Question of the day'); has(await text(), ['Check answer', 'One try.'], 'daily'); await js(`const e=[...document.querySelectorAll('[role=radio]')].filter(vis)[0]; e.click()`); await sleep(300); await tap('Check answer', 0, 2500); t = await text(); has(t, ['Right answer', '13 of 20'], 'daily done'); await tap('Question of the day');
await js(`${sc} S.scrollTop=0`); await sleep(200); await js(`const e=[...document.querySelectorAll('[role=button]')].filter(e=>vis(e)&&e.innerText.trim()==='Change')[0]; e.click()`); await sleep(700); t = await text(); has(t, ['My goal', 'Exam date', 'Questions a day', 'Save goal'], 'goal'); await shot('goal');
const type_ = (label, v) => js(`const e=[...document.querySelectorAll('input[aria-label="${label}"]')].filter(vis)[0]; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'${v}'); e.dispatchEvent(new Event('input',{bubbles:true})); return e.value`);
await type_('Exam date', '31/02/2027'); await sleep(200); await tap('Save goal', 0, 700); has(await text(), ['like 09/03/2027'], 'wrong date is told'); await type_('Exam date', new Date(Date.now() + 100 * 864e5 + 198e5).toISOString().slice(0, 10).split('-').reverse().join('/')); await type_('Questions a day', '40'); await sleep(200); await tap('Save goal', 0, 2500); t = await text(); has(t, ['100 days to go', '13 of 40'], 'goal saved'); not(t, ['Save goal'], 'goal closed');
await tap('Discard Pay', 0, 500); ok(await js('return __alert.b.length') === 2, 'asks before discarding'); await js(`await __alert.b[1].onPress()`); await sleep(700); not(await text(), ['6 of 25, practice'], 'discarded');
// Mistakes in the section
await tabPress('Mistakes', 1700); let q5 = await js(`return qs().map(e=>e.getAttribute('aria-label'))`); q5 = q5.slice(0, 5); console.log('five', q5);
await tap(q5[0], 0); has(await text(), ['Explanation:', 'Rule position:', 'Mark as learned'], 'answer opens'); await shot('study-open'); await wide('study open');
await js(`press(${JSON.stringify(q5[3])},0)`); await sleep(200); const y0 = await js(`return Math.round(press(${JSON.stringify(q5[3])},0).y)`); await sleep(200); await tap(q5[3], 0, 0); await sleep(700); const y1 = await js(`return Math.round(qs().find(e=>e.getAttribute('aria-label')===${JSON.stringify(q5[3])}).getBoundingClientRect().y)+14`); ok(Math.abs(y1 - y0) <= 3, 'pressed row stays', [y0, y1]); ok((await text()).split('Explanation:').length === 2, 'one at a time'); await shot('study-open2');
await tap('Mark as learned', 0, 2500); t = await text(); has(t, ['To revise 23', 'Learned 7', 'See all 23 to revise'], 'learned'); not(t, ['Explanation:'], 'learned'); ok(await js(`return [...document.querySelectorAll('[role=button]')].some(e=>vis(e)&&e.getAttribute('aria-label')==='23 mistakes')`), 'number on top follows');
await tap('Learned 7', 0, 700); t = await text(); has(t, ['See all 7 learned'], 'learned tab'); await tap(q5[3], 0); await tap('Move back to revise', 0, 2500); has(await text(), ['To revise 24', 'Learned 6'], 'moved back');
await tap('Saved 5', 0, 700); not(await text(), ['See all 5 saved'], 'saved tab'); await tap('Skipped 6', 0, 700); await tap('See all 6 skipped', 0, 3000); ok(await path_() === '/mistakes?tab=skipped', 'see all skipped', await path_()); has(await text(), ['Revise 6 now'], 'full list');
await js('history.back()'); await sleep(1500); ok((await path_()).startsWith('/study') && await cur() === 'Mistakes' && (await headGap('Mistakes'))[0] > -400, 'back to the same place', [await path_(), await cur()]);
// Revision, topics, tests
await tabPress('Revision', 1700); await tap('Mixed revision, 20', 0, 2500); ok(/mode=mixed/.test(await path_()) && /count=20/.test(await path_()), 'mixed starts', await path_()); await shot('mixed-start'); await go('/study', 6000); await tabPress('Revision', 1700); await tap('Revise my mistakes in Leave rules', 0, 2500); ok(/mode=mistakes/.test(await path_()) && /topic=LEAVE/.test(await path_()) && /count=10/.test(await path_()), 'topic revise', await path_());
await go('/study', 6000); await tabPress('Progress', 1700); await tap('See all 18 topics'); t = await text(); has(t, ['History', 'Too few to judge'], 'all topics'); await tap('Weakest first'); await tap('Quantitative', 0); t = await text(); has(t, ['skipped, last practised', 'Practise', 'Topic test'], 'topic opens'); console.log('topic', t.slice(t.indexOf('Quantitative'), t.indexOf('Quantitative') + 300)); await shot('topic-open'); await tap('Topic test', 0, 3000); ok(/kind=topic/.test(await path_()) && /set=/.test(await path_()), 'topic test', await path_()); await shot('topic-test');
await go('/study', 6000); await tabPress('Progress', 1700); await tap('English: grammar'); const mb = await js(`return [...document.querySelectorAll('[role=button]')].filter(e=>vis(e)&&e.innerText.trim()==='Mistakes').length`); ok(mb === 1, 'mistakes button', mb); await js(`[...document.querySelectorAll('[role=button]')].filter(e=>vis(e)&&e.innerText.trim()==='Mistakes')[0].click()`); await sleep(2500); ok(/^\/mistakes\?topic=ENGLISH/.test(await path_()), 'topic mistakes', await path_()); await shot('topic-mist');
await go('/study', 6000); await tabPress('My tests', 1700); await tap('See all 18 tests', 0, 2500); ok(await path_() === '/history', 'all tests', await path_()); await go('/study', 6000); await tabPress('My tests', 1700); await tap('Assistant Registrar (LDE)', -1 + 1, 3000); ok((await path_()).startsWith('/review'), 'test opens', await path_());
await go('/study', 6000); await tap('Resume CGL', 0, 3000); ok(/resume=attempt/.test(await path_()), 'resume', await path_());
// Me
await go('/more', 4000); await tap('My progress', 0, 4500); await at('Progress', 'Me: My progress'); await go('/more', 4000); await tap('Saved questions', 0, 3000); ok(await path_() === '/mistakes?tab=saved', 'Me: saved', await path_()); await go('/more', 4000); await tap('My tests and scores', 0, 2500); ok(await path_() === '/history', 'Me: tests');

let _x;
// My tests
for (const W of [360, 390]) { await size(W, 1300); await go('/history', 5000); await shot(`tests-${W}`); await wide(`tests ${W}`); }
t = await text(); console.log('TESTS', t); has(t, ['My tests', '18', '62%', 'Tap a test', 'Paused tests', 'Finished tests', 'Assistant Registrar (LDE)', 'Exam, 24 Dec'.slice(0, 5), 'Show 3 more'], 'tests'); not(t, ['undefined', 'NaN'], 'tests');
ok((await heights('/of [0-9]+ right$/')).length === 15, 'fifteen first'); await tap('Show 3 more'); ok((await heights('/of [0-9]+ right$/')).length === 18, 'then all'); not(await text(), ['Show 3 more'], 'tests all');
// a paper test
await tap('Assistant Registrar (LDE)', 0, 3500); console.log('at', await path_()); for (const W of [360, 390]) { await size(W, 1300); await sleep(400); await shot(`review-${W}`); await wide(`review ${W}`); }
t = await text(); console.log('REVIEW', t.slice(0, 900)); has(t, ['Your answers', 'Assistant Registrar (LDE)', '31 of 50 right, 62%', 'All 50', 'Right 31', 'Wrong', 'Skipped', 'Q1', 'Exam on'], 'review'); not(t, ['Explanation:', 'undefined'], 'review');
await tap('Question 1,'); t = await text(); has(t, ['Explanation:', 'Rule position:', 'Save'], 'review open'); ok(/Right answer|Your answer, right/.test(t), 'review marks', t.slice(0, 900)); await shot('review-open'); await wide('review open');
await tap('Question 2,'); t = await text(); ok(t.split('Explanation:').length === 2, 'one answer open at a time'); 
await js(`const e=[...document.querySelectorAll('[aria-label="Save this question"],[aria-label="Remove from saved questions"]')].filter(vis)[0]; window.__was=e.getAttribute('aria-label'); e.click()`); await sleep(900);
ok(await js(`const e=[...document.querySelectorAll('[aria-label="Save this question"],[aria-label="Remove from saved questions"]')].filter(vis)[0]; const r=e.getAttribute('aria-label')!==window.__was; e.click(); await new Promise(r=>setTimeout(r,700)); return r`), 'save changes');
await tap('Wrong ', 0); t = await text(); ok(!/\| Right \|/.test(t.slice(t.indexOf('Q'))), 'only wrong', t.slice(0, 700)); await shot('review-wrong');
await tap('Skipped ', 0); t = await text(); await shot('review-skipped'); ok(!/\| Wrong \|/.test(t.slice(t.indexOf('Q'))), 'only skipped', t.slice(0, 700));
await tap('All 50'); await js(`const s=[...document.querySelectorAll('div')].filter(d=>vis(d)&&d.scrollHeight>d.clientHeight+50&&getComputedStyle(d).overflowY!=='visible').at(-1); for(let i=0;i<8;i++){s&&s.scrollTo(0,99999); await new Promise(r=>setTimeout(r,250));}`); t = await text(); has(t, ['Q50', 'Open this paper'], 'review end'); await shot('review-end');
// a revision test and a topic test open too
await go('/history', 5000); await tap('My mistakes', 0, 3500); t = await text(); has(t, ['Your answers', '14 of 20 right, 70%', 'Revision test. Practice on'], 'revision review'); not(t, ['Open this paper'], 'revision review');

// Mistakes
for (const W of [360, 390]) { await size(W, 1300); await go('/mistakes', 6000); await shot(`mist-${W}`); await wide(`mist ${W}`); }
t = await text(); console.log('MIST', t); has(t, ['To revise 24', 'Skipped 6', 'Learned 6', 'Saved 5', 'All topics', 'All papers', 'Revise 20 now', 'Wrong 3 times'.slice(0, 5), 'IIT'], 'mistakes'); not(t, ['undefined', 'NaN', 'Show answer'], 'mistakes');
const first = await js(`return qs().map(e=>[e.getAttribute('aria-label'),Math.round(e.getBoundingClientRect().height)])`); console.log('rows', first?.length, first?.map((x) => x[1]).join()); ok(first?.every((x) => x[1] >= 44 && x[1] <= 52), 'question rows', first?.map((x) => x[1]));
await tap(first[1][0], 0); t = await text(); has(t, ['Explanation:', 'Rule position:', 'Last seen', 'Mark as learned', 'Save', ', Q'], 'mistake open'); await shot('mist-open'); await wide('mist open');
await tap('Mark as learned', 0, 1500); t = await text(); has(t, ['To revise 23', 'Learned 7'], 'learned'); not(t, ['Explanation:'], 'learned closes');
await js(`const s=[...document.querySelectorAll('div')].filter(d=>vis(d)&&d.scrollHeight>d.clientHeight+20&&getComputedStyle(d).overflowY!=='visible').at(-1); for(let i=0;i<5;i++){s&&s.scrollTo(0,99999); await new Promise(r=>setTimeout(r,500));}`); const all = await js(`return qs().map(e=>e.getAttribute('aria-label'))`); console.log('after the end', all?.length, new Set(all).size); ok(new Set(all).size === all.length, 'no question twice', all?.length); await shot('mist-end');
await tap('Learned 7', 0, 2000); t = await text(); not(t, ['Revise '], 'learned tab'); await shot('mist-learned'); const lr = await js(`return qs().map(e=>e.getAttribute('aria-label'))`); ok(lr?.length === 7, 'seven learned', lr?.length);
await tap(first[1][0], 0); has(await text(), ['Move back to revise', 'Marked learned'], 'learned open'); await tap('Move back to revise', 0, 1500); has(await text(), ['To revise 24', 'Learned 6'], 'moved back');
await tap('Skipped 6', 0, 2000); await shot('mist-skipped'); has(await text(), ['Revise 6 now'], 'skipped');
await tap('Saved 5', 0, 2000); await shot('mist-saved'); has(await text(), ['Revise 5 now'], 'saved'); await tap((await js(`return qs()[0].getAttribute('aria-label')`)), 0); await shot('mist-saved-open');
await js(`const e=[...document.querySelectorAll('textarea')].filter(vis)[0]; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,'My own words'); e.dispatchEvent(new Event('input',{bubbles:true}))`); await sleep(400); await tap('Save note', 0, 1200); not(await text(), ['Save note'], 'note kept');
// filters
await tap('To revise', 0, 2000); await tap('All topics', 0, 1200); await shot('filter-topic'); t = await text(); has(t, ['Conditions of service (4)'], 'topic list'); await tap('Conditions of service (4)', 0, 2500); t = await text(); has(t, ['Revise this topic', 'Conditions of service (4)'], 'topic picked'); await shot('mist-topic'); await wide('mist topic');
ok(await js(`return qs().length`) === 4, 'four in the topic');
await tap('Revise this topic', 0, 2500); ok(/topic=/.test(await path_()) && /mode=mistakes/.test(await path_()), 'revise topic', await path_());
await go('/mistakes', 5000); await tap('All papers', 0, 1200); await shot('filter-paper'); t = await text(); console.log('PAPERS', t.slice(-700)); has(t, ['IIT Tirupati: Deputy Registrar 2024 (1)'], 'paper list'); await tap('IIT Tirupati: Deputy Registrar 2024 (1)', 0, 2500); has(await text(), ['Revise now'], 'paper picked'); ok(await js(`return qs().length`) === 1, 'one in the paper');
await go('/mistakes?tab=saved', 6000); has(await text(), ['Revise 5 now'], 'saved from Me');

// ---- new student ----
await as('new'); await size(390, 1500); await go('/', 7000); await shot('new-home'); t = await text(); has(t, ['Your tests, scores and mistakes will show here.', 'Open My study', '0 of 20'], 'new home'); not(t, ['day streak', 'Change', 'undefined', 'NaN'], 'new home');
await size(390, 1800); await go('/study', 6000); await sleep(1200); await shot('new-study'); t = await text(); console.log('NEW', t); has(t, ['Take your first test', 'Starts your streak', 'Set your exam and daily target', 'No mistakes yet.', 'No mistakes to revise yet.', 'Answer a few more questions first.', 'Take a practice test first.', 'Save questions to revise them here.', 'Nothing to show yet.', 'No finished tests yet.'], 'new study'); not(t, ['Last', 'One weak topic', 'See all', 'Take a full paper', 'undefined', 'NaN', 'could not'], 'new study');
await tap('Set your exam', 0, 700); has(await text(), ['Save goal'], 'goal row'); await type_('Exam you are preparing for', 'EPFO'); await sleep(200); await tap('Save goal', 0, 2000); t = await text(); has(t, ['EPFO. Change'], 'first goal'); not(t, ['Set your exam'], 'first goal');
await go('/history', 5000); has(await text(), ['No finished tests yet', 'Browse papers'], 'new tests'); await go('/mistakes', 5000); has(await text(), ['No mistakes yet', 'To revise 0'], 'new mistakes');
// ---- signed out ----
await as(null); await go('/', 6000); t = await text(); has(t, ['Log in or sign up', 'Vacancies', 'Question papers'], 'signed out'); not(t, ['Open My study'], 'signed out'); await go('/study', 4000); await shot('out-study'); has(await text(), ['Your study, in one place', 'Log in'], 'signed out study'); await go('/history', 4000); has(await text(), ['Log in to see your tests'], 'signed out tests'); await go('/mistakes', 4000); has(await text(), ['Your mistakes, kept for revision'], 'signed out mistakes');
const bad = [...new Set(errors)]; console.log('errors', bad);
console.log(`${checks} checks, ${failed} failed`);
ws.close(); chrome.kill(); process.exit(0);
