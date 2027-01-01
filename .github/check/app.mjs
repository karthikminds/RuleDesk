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


const shown = async (q) => { await until('See all', 12000); for (let i = 0; i < 30; i++) { if ((await js(`return document.querySelectorAll('[role=progressbar]').length`)) === 0) break; await sleep(300); } return text(); };
const kinds = () => js(`const R={}; for(const e of document.querySelectorAll('[role=button]')){ if(!vis(e)) continue; const m=/^(Questions|Question papers|Vacancies|Tests and chapters|Written questions) ([\\d,]+)$/.exec(e.innerText.trim()); if(m) R[m[1]]=Number(m[2].replace(/,/g,'')); } return R`);
const near = (a, b) => Math.abs(a - b) <= Math.max(3, b * 0.02);
const type = async (q) => { await js(`const i=[...document.querySelectorAll('input')].filter(vis).at(-1); i.focus(); i.select&&i.select()`); await cmd('Input.insertText', { text: q }); await sleep(250); await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await sleep(900); };
const find = async (q) => { await type(q); await shown(q); await sleep(700); await shown(q); const k = await kinds(); console.log(W, 'SEARCH', q, JSON.stringify(k)); await wide('search ' + q); return k; };
const WANT = { disability: 259, NIT: 225, 'casual leave': 223, pension: 1210, GFR: 1739, 'FR 56': 111 };

await as(null); await go('/', 7000); await until('Papers by organisation', 9000); await wide('home'); await shot(`${W}-home`);
ok((await js(`return [...document.querySelectorAll('[aria-label="Search RuleDesk"]')].filter(vis).length`)) >= 2, 'home has the icon and the box');
await js(`window.scrollTo(0,0)`); const boxes = /Papers by organisation(.{0,400})/.exec(await text())?.[1]; console.log(W, 'home boxes', boxes);
await tap('Search RuleDesk', 0, 1500); ok((await js('return location.pathname')) === '/search', 'icon opens the search', await js('return location.pathname')); has(await text(), ['One search finds', 'Stenographer', 'Casual leave'], 'empty search'); await shot(`${W}-empty`);
let k = await find('disability'); ok(near(k.Questions, 259), 'disability', k); await shot(`${W}-disability`);
await tap('See all', 0, 1800); await shown(); let t = await text(); ok(/Page 1 of 1[78]/.test(t), 'pages', t.slice(-300)); await shot(`${W}-disability-all`);
await tap('Next', 0, 1800); await shown(); t = await text(); ok(/Page 2 of 1[78]/.test(t), 'page 2', t.slice(-300)); await shot(`${W}-disability-2`);
await tap('Explanation and rule position', 0, 700); await shot(`${W}-open`);
k = await find('NIT'); ok(k['Question papers'] === 91 && near(k.Questions, 225), 'NIT', k); t = await text(); ok(t.indexOf('Question papers 91 |') < t.lastIndexOf('Questions 2'), 'papers first'); not(t, ['NITTTR'], 'NIT'); await shot(`${W}-NIT`); await size(W, 2600); await sleep(900); await shot(`${W}-NIT-whole`); await size(W, 844);
await tap('Question papers', 0, 1500); await shot(`${W}-NIT-papers`);
for (const q of ['Stenographer', 'Junior Assistant', 'JTS']) { k = await find(q); ok(k['Question papers'] > 0, q, k); await shot(`${W}-${q.replace(/ /g, '-')}`); }
for (const q of ['casual leave', 'GFR', 'pension', 'FR 56']) { k = await find(q); ok(near(k.Questions, WANT[q]), q, k); }
await type('zzqqxx'); ok(await until('Nothing found'), 'nothing found'); await shot(`${W}-nothing`);
await type('stenog'); await until('begin with it'); await sleep(900); await shot(`${W}-loose`);
k = await find('IIT'); k = await find('noting'); await tap('Written questions', 0, 1800); await shown(); await shot(`${W}-written`);
k = await find('assistant'); await tap('Vacancies', 0, 1200); await shot(`${W}-vacancies`); await tap('Tests and chapters', 0, 1200).catch(() => 0); await shot(`${W}-tests`);
// from the other screens
for (const [p, w] of [['/papers', 'papers'], ['/topics', 'Topic tests'], ['/study', ''], ['/more', ''], ['/vacancies', ''], ['/daily-quiz', '']]) { await go(p, 5000); await sleep(900); await wide(p); await shot(`${W}-at${p.replace(/\//g, '-')}`); const b = await js(`return [...document.querySelectorAll('[aria-label="Search RuleDesk"]')].filter(vis).map(e=>{const b=e.getBoundingClientRect();return [Math.round(b.top),Math.round(innerWidth-b.right),b.width]})`); ok(b.length === 1 && b[0][0] < 60 && b[0][1] >= (['/vacancies', '/daily-quiz'].includes(p) ? 0 : 8) && b[0][1] <= 24, p + ' icon', b); }
await go('/topics', 5000); await until('FR 56'); await tap('FR 56', 0, 1800); ok((await js('return location.pathname')) === '/search', 'topics chip', await js('return location.href')); await shown(); await sleep(800); k = await kinds(); ok(near(k.Questions, 111), 'topics chip finds', k); await shot(`${W}-from-topics`);
await go('/', 6000); await until('Papers by organisation'); await js(`const i=[...document.querySelectorAll('input')].filter(vis)[0]; i.focus()`); await type('Junior Assistant'); await sleep(900); ok((await js('return location.pathname')) === '/search', 'home box', await js('return location.href')); await shown(); k = await kinds(); ok(k['Question papers'] > 20, 'home box finds', k);
await go('/login', 4000); ok((await js(`return [...document.querySelectorAll('[aria-label="Search RuleDesk"]')].filter(vis).length`)) === 0, 'no icon on log-in'); await shot(`${W}-login`);
await as('sample'); await go('/search?q=disability', 6000); await shown(); k = await kinds(); ok(near(k.Questions, 259), 'signed in', k); await shot(`${W}-signed-in`); await size(W, 2600); await sleep(900); await shot(`${W}-signed-in-whole`); await size(W, 844);
await go('/search?q=leave&in=tests', 6000); await sleep(1500); await shot(`${W}-tests-leave`); await tap('Topic test', 0, 2500); ok(/\/test/.test(await js('return location.pathname')), 'a test opens', await js('return location.href')); await shot(`${W}-test`);
ok(errors.new.length === 0, 'no errors', errors.new.slice(0, 5));
console.log(`${W}: ${checks} checks, ${failed} failed, finished`); ws.close(); chrome.kill(); process.exit(0);
