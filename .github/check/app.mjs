// Opens the web build of the app in the runner's own Chrome; no packages needed.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { session } from './mock.mjs';
const W = Number(process.env.SHARD), OUT = 'out/', OLD = 'http://localhost:3200', NEW = OLD; let BASE = NEW, side = 'new';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png' };
for (const [ROOT, port] of [['/tmp/web', 3200]]) http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, 'index.html'); r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(port);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chrome, ws;
for (let t = 0; t < 3 && !ws; t++) {
  chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-web-security', `--remote-debugging-port=${9333 + t}`, `--user-data-dir=/tmp/cdp${t}`, 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${9333 + t}/json`)).json(); const u = l.find((x) => x.type === 'page')?.webSocketDebuggerUrl; if (u) ws = new WebSocket(u); else await sleep(250); } catch { await sleep(250); } }
}
await new Promise((r) => { ws.onopen = r; });
let id = 0; const wait = new Map(); const errors = { old: [], new: [] };
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d.result ?? d); wait.delete(d.id); }
  if (d.method === 'Page.javascriptDialogOpening') { console.log('dialog', d.params.type); cmd('Page.handleJavaScriptDialog', { accept: true }); }
  if (d.method === 'Runtime.exceptionThrown') errors[side].push(d.params.exceptionDetails.exception?.description?.slice(0, 300) ?? d.params.exceptionDetails.text);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors[side].push(d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)); };
const cmd = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (e) => { const r = await cmd('Runtime.evaluate', { expression: `(async()=>{${e}})()`, awaitPromise: true, returnByValue: true }); return r.result?.value ?? r.exceptionDetails?.exception?.description; };
await cmd('Page.enable'); await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: W, height: 844, deviceScaleFactor: 1, mobile: true });
const size = (width, height) => cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
const go = async (p, ms = 5000) => { await cmd('Page.navigate', { url: BASE + p }); await sleep(900); let was = '', same = 0; for (let i = 0; i < ms / 300 + 10 && same < 4; i++) { await sleep(300); const now = await js("return document.querySelector('[role=progressbar]') ? Math.random()+'' : document.body.innerText+document.querySelectorAll('*').length"); same = now === was && String(now).length > 60 ? same + 1 : 0; was = now; } };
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
const T0 = Date.now(); const text = async () => (await js('return leaf()')) ?? '';
const tap = async (t, nth = 0, ms = 900) => { const b = await js(`const p=press(${JSON.stringify(t)},${nth}); await new Promise(r=>setTimeout(r,150)); return typeof p==='string'?p:press(${JSON.stringify(t)},${nth})`);
  console.log(Math.round((Date.now() - T0) / 1000) + 's tap ' + t);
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
  for (const b of [OLD, NEW]) { BASE = b; await go('/', 1500); await js('localStorage.clear()'); } };

await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `window.__o=[];window.open=(u)=>{window.__o.push(u);return null}` });
const until = async (w, ms = 9000) => { for (let i = 0; i < ms / 300; i++) { if ((await text()).includes(w)) return true; await sleep(300); } return false; };
const top = async () => js(`document.querySelectorAll('*').forEach(e=>{if(vis(e)&&e.scrollTop>0&&['auto','scroll'].includes(getComputedStyle(e).overflowY))e.scrollTop=0})`);
const alertPress = async (i) => { await js(`const b=window.__alert?.b?.[${i}]; window.__alert=null; if(b&&b.onPress) await b.onPress(); return Boolean(b)`); await sleep(1300); };
const answer = async (letters, next) => { for (let i = 0; i < letters.length; i++) { await js(`const l=[...document.querySelectorAll('[tabindex="0"]')].filter(e=>vis(e)&&/^[ABCD]\\s*\\n/.test(e.innerText)&&!e.querySelector('[tabindex="0"]'));const e=l['ABCD'.indexOf('${letters[i]}')];e&&e.click();return l.length`); await sleep(150); if (next && i < letters.length - 1) await tap('Next', 0, 150); } };
const DAY = 'Daily quiz';
// The invite row: the WhatsApp and Telegram buttons carry the words and that day's own link.
const invite = async (name, old) => { has(await text(), [`Invite others to take ${old ? 'this' : 'today’s'} quiz`, 'Share'], name); await js('window.__o=[]'); await tap('Share on WhatsApp', 0, 400); await tap('Share on Telegram', 0, 400); const o = await js('return window.__o');
  const w = new URL(o?.[0] ?? 'x:').searchParams.get('text') ?? '', tg = new URL(o?.[1] ?? 'x:').searchParams, url = `https://ruledesk.in/daily-quiz${old ? '/' + old : ''}`;
  ok(/^whatsapp:/.test(o?.[0] ?? '') && (old ? /^Take the RuleDesk Daily quiz of \d+ [A-Z][a-z]{2} \d{4}\. 30 /.test(w) : w.startsWith('Take today’s Daily quiz on RuleDesk. 30 ')) && w.endsWith(`office rules questions in 20 minutes, with the rule behind every answer: ${url}`), `${name}: WhatsApp`, o); ok(/^tg:/.test(o?.[1] ?? '') && tg.get('url') === url && tg.get('text')?.endsWith('every answer'), `${name}: Telegram`, o); if (W === 390) console.log(w); await js('window.__o=[]');
  await js('window.__alert=null'); await tap('Share on Instagram', 0, 500); };
// nobody but the admin sees it now
await as('new'); await go('/', 6000); not(await text(), [DAY], 'student home'); await go('/study', 6000); not(await text(), [DAY], 'student study'); await go('/daily-quiz', 5000); has(await text(), ['not open yet'], 'student');
// the admin's preview, first day
await as('admin'); await go('/', 6000); ok(await until("All quizzes"), 'admin home band'); await shot(`${W}-home`); await wide('home');
await tap("All quizzes", 0, 1500); ok(await until("Start today's quiz"), 'opens'); let t = await text(); has(t, ['Preview: only admins can see this screen. Questions are ready for today and 36 days after it.', '30 questions, 20 minutes', 'No scores yet'], 'admin'); await wide('admin'); await shot(`${W}-admin-first`);
await tap("Start today's quiz", 0, 1500); ok(await until('Start exam'), 'start card'); has(await text(), ['Daily quiz, ', 'Timed: 20 minutes.', '20 minutes can’t be paused', 'For the top 10, take Exam mode first'], 'start'); await wide('start'); await shot(`${W}-start`); await invite('start card'); await js('window.__alert=null'); await shot(`${W}-start-share`);
await tap('Start exam', 0, 1500); await shot(`${W}-exam`); ok(!(await js(`return [...document.querySelectorAll('[aria-label="Pause the test"]')].some(vis)`)), 'no Pause on the ranked try'); ok(/\| (20:00|19:5\d) \|/.test('| ' + await text() + ' |'), 'clock from 20 minutes', (await text()).slice(0, 300)); await answer('ABCDABCDABCDABCDABCDABCDABCDAB', true); await shot(`${W}-exam-last`);
await tap('Submit', 0, 700); await alertPress(1); ok(await until('in a row'), 'result shows'); await sleep(900); t = await text(); has(t, ['Share my score', "Today's top 10", '1 student so far', '(you)'], 'admin result'); await wide('result'); await shot(`${W}-result`);
await tap('Share my score on WhatsApp', 0, 400); { const o = await js('return window.__o'); const m = new URL(o?.[0] ?? 'x:').searchParams.get('text') ?? ''; ok(/^whatsapp:/.test(o?.[0] ?? '') && /^I got \d+ out of 30 in the RuleDesk Daily quiz of \d+ [A-Z][a-z]{2} \d{4}\. 30 new office rules questions every day: https:\/\/ruledesk\.in\/daily-quiz$/.test(m), 'WhatsApp words', o); if (W === 390) console.log(m); }
await tap('Done', 0, 1200); await go('/daily-quiz', 5000); ok(await until('See the answers'), 'done state'); has(await text(), ['of 30 right', 'Take it again'], 'done'); await shot(`${W}-admin-done`); await invite('after taking it'); await tap('See the answers', 0, 1500); ok(await until('Q1'), 'answers open'); await shot(`${W}-answers`);
await go('/more', 4000); ok(await until(DAY), 'on Me'); await go('/study', 6000); ok(await until("Today's Daily quiz"), 'on My study'); await shot(`${W}-study`);
// as it will be for a student once it is live
await as('sample'); await go('/daily-quiz', 6000); ok(await until('12 students so far'), 'board'); t = await text(); has(t, ['2 days in a row.', 'Old quizzes', 'Asha', 'Name hidden', 'You got 22 of 30', 'Show 4 more'], 'student'); not(t, ['Preview:', 'Harish'], 'student'); await wide('student'); await shot(`${W}-student`); await invite('student today');
await tap('My name', 0, 700); await shot(`${W}-name`); const fill = (v) => js(`const i=[...document.querySelectorAll('input')].filter(vis).at(-1);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event('input',{bubbles:true}))`);
await fill('a@b.com'); await tap('Save', 0, 700); has(await text(), ['without a link, phone number or email'], 'bad name'); await fill('Kartik'); await tap('Save', 0, 900); not(await text(), ['Name to show'], 'saved');
await tap("Start today's quiz", 0, 1500); await until('Start exam'); await tap('Start exam', 0, 1500); await answer('AB', true); await sleep(21000); await go('/daily-quiz', 5000); ok(await until('Your quiz is still running. 19m'), 'still running'); await shot(`${W}-running`); await tap('Carry on', 0, 2500); not(await text(), ['Test paused'], 'not paused'); ok(/\| 19:\d\d/.test(await text()), 'clock ran on', (await text()).slice(0, 300));
await answer('CDA', true); await shot(`${W}-resumed`);
await tap('All questions', 0, 700); await tap('Submit the test', 0, 700); await alertPress(1); ok(await until('3 days in a row'), 'student result'); await sleep(900); t = await text(); has(t, ['13 students so far', 'You |'], 'student board'); await shot(`${W}-student-result`); await wide('student result');
await go('/daily-quiz', 5000); await until('Old quizzes'); await tap('Show 4 more', 0, 500); await go('/test?kind=daily&set=9&date=2026-12-20&day=old', 4000); has(await text(), ['This is an old quiz, so it does not count'], 'old'); await wide('old start'); await invite('old start', '2026-12-20'); await shot(`${W}-old-start`); await tap('Start practice', 0, 1500); await answer('A', false); await sleep(900); has(await text(), ['Explanation'], 'practice'); await shot(`${W}-practice`);
await go('/history', 5000); ok(await until('Daily quiz, '), 'my tests'); await shot(`${W}-history`);
await fetch('http://localhost:4100/__live'); await as(null); await go('/', 6000); ok(await until("All quizzes"), 'live: visitor home'); await go('/daily-quiz', 5000); ok(await until('Log in to start'), 'live: visitor'); has(await text(), ['Log in to see the top 10'], 'live'); await shot(`${W}-visitor`); await wide('visitor'); await invite('visitor');
ok(errors.new.length === 0, 'no errors', errors.new.slice(0, 5));
console.log(`${W}: ${checks} checks, ${failed} failed, finished`); ws.close(); chrome.kill(); process.exit(0);
