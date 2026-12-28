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

const TODAY = (() => { const d = new Date(Date.now() + 5.5 * 36e5); return `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]}`; })();
const PLAIN = 'New office rules questions every day, the ones exams ask most.';
const mode = (v) => fetch(`http://localhost:4100/__quiz?sh=${W}&v=${v}`);
const see = async (name, words, no = []) => { ok(await until('Daily quiz'), name + ' shows'); await until(words[0], 4000); await sleep(500); const t = await text(); has(t, ['Daily quiz', TODAY, ...words], name); not(t, ["Today's Daily quiz", ...no], name); await wide(name);
  const o = await js(`const l=[...document.querySelectorAll('[dir]')].filter(vis); const y=(x)=>l.find(e=>e.innerText.trim().startsWith(x))?.getBoundingClientRect().top; return {all:y('See all'),quiz:y('Daily quiz'),org:y('Papers by organisation'),n:l.filter(e=>e.innerText.trim()==='Daily quiz').length,cut:l.filter(e=>e.scrollWidth>e.clientWidth+1&&!e.closest('[style*="overflow"]')&&/quiz|answers|top 10|start|Carry|taken|row$/i.test(e.innerText)).map(e=>e.innerText)}`);
  ok(o.all < o.quiz && o.quiz < o.org && o.n === 1, name + ' under the lists, once', o); ok(o.cut.length === 0, name + ' nothing cut', o.cut); await shot(`${W}-${name.replace(/ /g, '-')}`); return t; };
await as(null); await go('/', 6000); let t = await see('visitor', [PLAIN, '30', 'questions', '20', 'minutes', 'Top 10', 'every day', 'Log in to start', 'All quizzes'], ['in a row']);
await tap('Log in to start', 0, 1500); ok(/\/login/.test(await js('return location.pathname')), 'goes to login', await js('return location.pathname')); await go('/', 5000); await until('All quizzes'); await tap('All quizzes', 0, 1500); ok(/daily-quiz/.test(await js('return location.pathname')), 'opens the quiz screen');
await as('new'); await go('/', 6000); await until('Papers by organisation'); await sleep(1200); not(await text(), ['Daily quiz'], 'hidden'); await shot(`${W}-hidden`);
await as('admin'); await go('/', 6000); await see('streak 0', [PLAIN, 'Start today’s quiz']); await tap('Start today’s quiz', 0, 1500); ok(await until('Start practice'), 'start card'); await tap('Start practice', 0, 1500); await answer('A', false); await sleep(21000); await go('/', 6000); await see('practice open', ['You have not handed in today’s quiz yet.', 'Carry on']); await tap('Carry on', 0, 2500); ok(/\/test/.test(await js('return location.pathname')), 'carry on practice');
await as('sample'); await go('/', 6000); await see('streak', ['2 days in a row. Take today’s quiz to keep it going.', 'Start today’s quiz', 'Hello, Ravi']);
for (const m of ['off', 'notready']) { await mode(m); await as('sample'); await go('/', 6000); await until('Papers by organisation'); await sleep(1500); not(await text(), ['Daily quiz'], m); }
await mode('fail'); await as('sample'); await go('/', 6000); await until('Papers by organisation'); await sleep(1500); has(await text(), ['Papers by organisation'], 'not read, Home still works'); await mode('on');
await go('/', 6000); await until('Start today’s quiz'); await tap('Start today’s quiz', 0, 1500); await until('Start exam'); await tap('Start exam', 0, 1500); await answer('AB', true); await sleep(21000); await go('/', 6000); await until('still running'); t = await see('running', ['Your quiz is still running. 19m', 'Carry on']); await tap('Carry on', 0, 2500); ok(/\| 19:\d\d/.test(await text()), 'clock ran on', (await text()).slice(0, 300));
await tap('All questions', 0, 700); await tap('Submit the test', 0, 700); await alertPress(1); ok(await until('3 days in a row'), 'result'); await go('/', 6000); await until('See the answers'); t = await see('done', ['Done for today. Tomorrow’s questions open at midnight.', '/30', 'right', '12m 34s', 'time taken', '3 days', 'in a row', 'See the answers', 'Today’s top 10']);
await tap('See the answers', 0, 1500); ok(await until('Q1'), 'answers open'); await go('/', 6000); await until('Today’s top 10'); await tap('Today’s top 10', 0, 1500); ok(await until('13 students so far'), 'top 10 opens');
await go('/study', 6000); ok(await until("Today's Daily quiz"), 'My study keeps its row'); await shot(`${W}-study`);
await go('/', 6000); await until('See the answers'); await size(W, 1700); await sleep(600); await shot(`${W}-whole`); await size(W, 844);
ok(errors.new.length === 0, 'no errors', errors.new.slice(0, 5));
console.log(`${W}: ${checks} checks, ${failed} failed, finished`); ws.close(); chrome.kill(); process.exit(0);
