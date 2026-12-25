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

for (const w of [null, 'sample', 'new']) {
  await as(w); const who_ = w ?? 'out';
  for (const W of [360, 390, 412]) { await size(W, 1700); await go('/', 7000); await sleep(600); await shot(`home-${who_}-${W}`); await wide(`home ${who_} ${W}`); ok(await js(`return [...document.querySelectorAll('div')].filter(e=>vis(e)&&/^(IIT|SSC|UoH|UPSC|NIT|ICFRE|AAI|ISRO)$/.test(e.innerText.trim())&&e.scrollWidth>e.clientWidth+1).length`) === 0, `box names fit ${who_} ${W}`); }
  const t = await text(); console.log('HOME', who_, t);
  has(t, ['Take them as timed tests', 'Vacancies', 'Question papers', 'Papers by organisation', 'See all 46', '65 papers', 'Papers by post', 'Superintendent', 'Jr. Secretariat Asst.', 'More on RuleDesk', 'Mock tests', '7 exam patterns', 'Discussion Desk', 'Pay calculator', 'Upload a paper'], who_);
  not(t, ['undefined', 'NaN', 'null', 'Open My study', 'Topic & mock tests', 'Real exam papers', 'No internet'], who_);
  if (w === 'sample') { has(t, ['Hello, Ravi', 'SSC CGL 2027, 74 days to go. Change', '12 of 20', 'day streak', '958', '62%'], who_); not(t, ['Free login'], who_); } else if (!w) has(t, ['Take tests, keep your mistakes', 'Free login', 'Log in'], who_); else not(t, ['Free login'], who_);
}
await size(390, 844);
const papersCount = () => js(`const box=[...document.querySelectorAll('input[placeholder^="Post, organisation"]')].at(-1); if(!box) return null; const e=[...document.querySelectorAll('[dir=auto]')].find(x=>(box.compareDocumentPosition(x)&4)&&/^[\\d,]+ papers?$/.test(x.innerText.trim())); return e?parseInt(e.innerText.replace(/,/g,'')):null`);
await as(null); await go('/', 6000);
// boxes: families open a search, single institutes their own list; then again another one, without a fresh start
for (const [b, k] of [['All IIT', 65], ['SSC, ', 61], ['All NIT', 21], ['University of Hyderabad, ', 60], ['All ISRO', 11], ['Superintendent, ', 34], ['Section Officer, ', 9], ['UPSC, ', 23]]) { await tap(b, 0, 1800); const c = await papersCount(); ok(/^\/papers/.test(await path_()) && c === k, `${b} opens ${k}`, [c, await path_(), (await text()).slice(0, 300)]); await js(`[...document.querySelectorAll('[role=tab],a')].filter(e=>vis(e)&&e.innerText.trim().endsWith('Home'))[0].click()`); await sleep(900); }
await tap('See all 46', 0, 700); let t = await text(); has(t, ['Show less', 'Western Coalfields Limited', 'Airports Authority of India'], 'all organisations'); ok(await js(`return [...document.querySelectorAll('[role=button]')].filter(e=>vis(e)&&/ \\d+$/.test(e.innerText)&&e.getBoundingClientRect().width>150).length`) >= 46, '46 listed'); await shot('orgs'); await wide('orgs open'); await tap('Western Coalfields', 0, 1800); ok(await papersCount() === 2, 'one from the list', await papersCount());
await go('/', 5000); await tap('Question papers', 0, 600); has(await text(), ['Deputy Registrar', 'IIT Tirupati', 'See all 328 papers'], 'papers tab'); await tap('See all 328 papers', 0, 1800); ok(await papersCount() === 328, 'all papers', await papersCount());
await go('/', 5000); await tap('See all, Papers by post', 0, 1800); ok(await papersCount() === 328, 'posts see all', await papersCount());
await go('/', 5000); await tap('Mock tests', 0, 4500); for (let i=0;i<30&&!(await js(`return [...document.querySelectorAll('div')].some(x=>vis(x)&&x.innerText.trim()==='Start mock test')`));i++) await sleep(500); await sleep(1200); ok((await path_()).startsWith('/topics'), 'mock tests opens Topics', await path_()); ok(await js(`const e=[...document.querySelectorAll('div')].filter(x=>vis(x)&&x.innerText.trim()==='Mock tests').at(-1); if(!e) return 'none'; const y=e.getBoundingClientRect().top; return y>0&&y<260`) === true, 'at the mock tests', await js(`return [...document.querySelectorAll('div')].filter(x=>vis(x)&&x.innerText.trim()==='Mock tests').map(e=>Math.round(e.getBoundingClientRect().top))`)); await shot('mock'); await js(`${sc} S.scrollTop=0`); await sleep(2500); ok(await js(`${sc} return S.scrollTop`) === 0, 'stays where you scroll'); await js(`[...document.querySelectorAll('[role=tab],a')].filter(e=>vis(e)&&e.innerText.trim().endsWith('Home'))[0].click()`); await sleep(900); await tap('Mock tests', 0, 2500); ok(await js(`${sc} return S.scrollTop>1500`) === true, 'mock tests a second time');
await go('/', 5000); await tap('Pay calculator', 0, 1500); ok((await path_()) === '/pay-calculator', 'pay calculator', await path_()); await go('/', 5000); await tap('Log in', 0, 1500); ok((await path_()) === '/login', 'log in', await path_()); await go('/', 5000); await tap('See all 153', 0, 1500); ok((await path_()) === '/vacancies', 'vacancies', await path_());
await js(`window.__x=1`); await go('/', 5000); await js(`const e=[...document.querySelectorAll('input[aria-label="Search papers"]')].filter(vis)[0]; e.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'steno'); e.dispatchEvent(new Event('input',{bubbles:true}))`); await sleep(200); for (const type of ['keyDown', 'keyUp']) await cmd('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : undefined }); await sleep(1800); ok(/q=steno/.test(await path_()), 'search', await path_());
await as('sample'); await go('/', 5000); await tap('24 mistakes', 0, 4000); ok((await path_()).startsWith('/study'), 'number opens My study', await path_()); await shot('study'); await go('/', 5000); await js(`const e=[...document.querySelectorAll('[role=button]')].filter(e=>vis(e)&&e.innerText.trim()==='Change')[0]; e.click()`); await sleep(700); has(await text(), ['My goal', 'Save goal'], 'goal');
const bad = [...new Set(errors)]; console.log('errors', bad); ok(bad.length === 0, 'no errors', bad.slice(0, 3));
console.log(`${checks} checks, ${failed} failed`);
ws.close(); chrome.kill(); process.exit(0);
