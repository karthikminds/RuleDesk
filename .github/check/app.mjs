// Opens the web build of the app in the runner's own Chrome; no packages needed.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { session } from './mock.mjs';
const ROOT = '/tmp/web', OUT = 'out/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png' };
http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, 'index.html'); r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(3200);
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-web-security', '--remote-debugging-port=9333', '--user-data-dir=/tmp/cdp', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 40; i++) { try { const t = await (await fetch('http://127.0.0.1:9333/json')).json(); ws = new WebSocket(t.find((x) => x.type === 'page').webSocketDebuggerUrl); break; } catch { await sleep(250); } }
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

// ---- sample student ----
await as('sample');
for (const W of [360, 390]) {
  await size(W, 2100); await go('/', 7000); await shot(`home-${W}`); await wide(`home ${W}`);
}
let t = await text(); console.log('HOME', t);
has(t, ['Hello, Ravi', 'SSC CGL 2027, 74 days to go', '12 of 20', 'day streak', '18', 'tests', '958', 'answered', '62%', 'mistakes', 'What to do now', 'CGL Tier 1, Shift 4', '38 of 100, 22m left', '6 of 25, practice', 'Your 24 mistakes', 'Leave rules', 'Question of the day', 'Take a full paper', 'Recent tests', 'See all 18', 'Right to Information', '8/12', '67%', 'See my progress by topic', 'Pay calculator', 'See all'], 'home');
not(t, ['undefined', 'NaN', 'null'], 'home');
const hh = await heights('/of [0-9]+ right$/'); console.log('row heights', hh); ok(hh.length === 6 && hh.every((h) => h >= 44 && h <= 52), 'home test rows', hh);
// question of the day
await tap('Question of the day'); t = await text(); has(t, ['Check answer', 'One try.', 'Close'], 'daily'); await shot('daily-open'); await wide('daily');
const optn = await js(`return [...document.querySelectorAll('[role=radio]')].filter(vis).length`); ok(optn === 4, 'daily options', optn);
await js(`press('Check answer',0)`); await tap('Check answer', 0, 500); ok((await text()).includes('Check answer'), 'nothing sent before a pick');
await js(`const e=[...document.querySelectorAll('[role=radio]')].filter(vis)[0]; e.scrollIntoView({block:'center'}); e.click()`); await sleep(400); await shot('daily-picked');
await tap('Check answer', 0, 1800); t = await text(); console.log('DAILY', t.slice(t.indexOf('Question of the day'), t.indexOf('Take a full'))); has(t, ['Right answer', 'New question at midnight', '13', 'Explanation:', 'Rule position:'], 'daily done'); not(t, ['Check answer'], 'daily done'); await shot('daily-done');
await tap('Question of the day'); not(await text(), ['Explanation:'], 'daily closed');
// discard
await tap('Discard Pay', 0, 500); let al = await js(`return {t:__alert.t,m:__alert.m,b:__alert.b.map(x=>x.text)}`); console.log('alert', al); ok(al?.b?.length === 2 && /Pay, allowances/.test(al.m), 'asks first', al);
ok((await text()).includes('6 of 25, practice'), 'still there until yes'); await js(`await __alert.b[1].onPress()`); await sleep(700); t = await text(); not(t, ['6 of 25, practice'], 'discarded'); has(t, ['38 of 100, 22m left'], 'other paused test kept');
// links
const path_ = () => js('return location.pathname+location.search');
await tap('Resume CGL', 0, 3000); console.log('resume', await path_()); ok(/^\/test\?.*resume=attempt/.test(await path_()), 'resume opens', await path_());
await go('/', 5000); await tap('Your 24 mistakes', 0, 2500); ok(/mode=mistakes/.test(await path_()) && /count=20/.test(await path_()), 'revise opens', await path_());
await go('/', 5000); await tap('Leave rules', 0, 2500); ok(/mode=weak/.test(await path_()), 'topic opens', await path_()); await shot('weak-start');
await go('/', 5000); await tap('24 mistakes', 0, 2500); ok(await js(`return location.pathname`) === '/notebook', 'mistakes number', await path_());
await go('/', 5000); await tap('See all 18', 0, 2500); ok(await js(`return location.pathname`) === '/history', 'see all', await path_());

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
for (const W of [360, 390]) { await size(W, 1300); await go('/notebook', 6000); await shot(`mist-${W}`); await wide(`mist ${W}`); }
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
await go('/notebook', 5000); await tap('All papers', 0, 1200); await shot('filter-paper'); t = await text(); console.log('PAPERS', t.slice(-700)); has(t, ['IIT Tirupati: Deputy Registrar 2024 (1)'], 'paper list'); await tap('IIT Tirupati: Deputy Registrar 2024 (1)', 0, 2500); has(await text(), ['Revise now'], 'paper picked'); ok(await js(`return qs().length`) === 1, 'one in the paper');
await go('/notebook?tab=saved&at=1', 6000); has(await text(), ['Revise 5 now'], 'saved from Me');

// ---- new student ----
await as('new'); await size(390, 1700); await go('/', 7000); await shot('new-home'); t = await text(); console.log('NEW', t); has(t, ['Your tests, scores and mistakes will show here.', 'Take your first test', 'Starts your streak', 'Finish a test and your score shows here.', '0'], 'new home'); not(t, ['See all 0', 'day streak', 'Take a full paper', 'See my progress', 'undefined', 'NaN'], 'new home');
await go('/history', 5000); await shot('new-tests'); has(await text(), ['No finished tests yet', 'Browse papers'], 'new tests');
await go('/notebook', 5000); await shot('new-mist'); has(await text(), ['No mistakes yet', 'To revise 0'], 'new mistakes');
// ---- signed out ----
await as(null); await go('/', 6000); await shot('out-home'); t = await text(); has(t, ['Log in or sign up', 'Vacancies', 'Question papers'], 'signed out'); not(t, ['What to do now'], 'signed out');
await go('/history', 4000); has(await text(), ['Log in to see your tests'], 'signed out tests'); await go('/notebook', 4000); has(await text(), ['Your mistakes, kept for revision'], 'signed out mistakes');
const bad = [...new Set(errors)]; console.log('errors', bad);
console.log(`${checks} checks, ${failed} failed`);
ws.close(); chrome.kill(); process.exit(0);
