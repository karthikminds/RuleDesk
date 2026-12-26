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
const text = async () => (await js('return leaf()')) ?? '';
const tap = async (t, nth = 0, ms = 900) => { const b = await js(`const p=press(${JSON.stringify(t)},${nth}); await new Promise(r=>setTimeout(r,150)); return typeof p==='string'?p:press(${JSON.stringify(t)},${nth})`);
  if (typeof b !== 'object') { ok(false, `tap ${t}`, b); return null; }
  for (const type of ['mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: 'left', clickCount: 1 });
  await sleep(ms); return b; };
const has = (t, words, name) => { for (const w of words) ok(t.includes(w), `${name}: "${w}"`, t.slice(0, 1500)); };
const not = (t, words, name) => { for (const w of words) ok(!t.includes(w), `${name}: no "${w}"`, t.slice(0, 1500)); };
const wide = (name) => js(`const W=innerWidth; return [...document.querySelectorAll('*')].filter(e=>vis(e)&&e.getBoundingClientRect().right>W+1).filter(e=>{for(let x=e.parentElement;x;x=x.parentElement){if(['auto','scroll'].includes(getComputedStyle(x).overflowX)&&x.scrollWidth>x.clientWidth)return false}return true}).slice(0,3).map(e=>e.innerText.slice(0,60)+' '+Math.round(e.getBoundingClientRect().right))`).then((v) => ok(Array.isArray(v) && v.length === 0, `${name} fits`, v));
const NEW_LIST = JSON.parse(fs.readFileSync('mobile/assets/vacancies.json')), OLD_LIST = JSON.parse(fs.readFileSync('.github/check/old.json'));
// The website's list, answered here: 'old' = today's list without states, 'new' = with states, 'off' = no connection.
const answer = async (which) => { await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const f=window.__f??window.fetch;window.__f=f;window.fetch=(u,o)=>String(u?.url??u).includes('/api/app/vacancies')?(window.__asked=1,${which === 'off' ? 'Promise.reject(new Error("offline"))' : `f('http://localhost:3300/${which}.json')`}):f(u,o)})()` }); };
http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); r.end(JSON.stringify(q.url.includes('old') ? OLD_LIST : NEW_LIST)); }).listen(3300);
const pick = async (label, choice) => { await tap(label, 0, 900); const b = await js(`for(let i=0;i<40;i++){const l=[...document.querySelectorAll('[role=button]')].filter(vis).filter(e=>e.innerText.trim().startsWith(${JSON.stringify(choice)}));if(l.length){l[0].scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,200));const x=l[0].getBoundingClientRect();return {x:x.x+30,y:x.y+20,h:x.height}} const s=[...document.querySelectorAll('div')].filter(e=>vis(e)&&e.scrollHeight>e.clientHeight+50&&['auto','scroll'].includes(getComputedStyle(e).overflowY)).at(-1); if(s) s.scrollTop+=400; await new Promise(r=>setTimeout(r,120))} return 'no choice'`); if (typeof b !== 'object') { ok(false, 'pick ' + choice, b); return; } for (const type of ['mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: 'left', clickCount: 1 }); await sleep(1100); };
await size(W, 844);
for (const mode of ['old', 'new', 'off']) {
  await answer(mode); await go('/', 1500); await js('localStorage.clear()');
  if (mode === 'old') await js(`localStorage.setItem('rd-cache:vacancies:1', JSON.stringify({at:Date.now(),data:await (await __f('http://localhost:3300/old.json')).json()}))`); // what phones hold today
  await go('/vacancies', 7000); let t = await text(); has(t, ['All states', 'Any last date', 'All recruiters', '241', 'open vacancy notices', 'Closing in 7 days'], mode + ' list'); await wide(mode + ' list'); await shot(`${W}-${mode}-all`);
  await tap('All states', 0, 900); await shot(`${W}-${mode}-choices`); t = await text(); has(t, ['All India posts (23)', 'Andhra Pradesh (8)', 'Delhi (76)'], mode + ' choices'); await tap('Close', 0, 900);
  await pick('All states', 'Telangana (20)'); t = await text(); has(t, ['20 open notices in Telangana, and 20 All India', 'Posts in Telangana', 'Clear filters', 'Page 1 of 5'], mode + ' Telangana'); await wide(mode + ' Telangana'); await shot(`${W}-${mode}-telangana`);
  if (mode !== 'new') continue;
  await tap('Next', 0); await tap('Next', 0); t = await text(); has(t, ['Page 3 of 5', 'All India posts', 'posting can be in any state'], 'page 3'); await shot(`${W}-page3`);
  await tap('Next', 0); await tap('Next', 0); t = await text(); has(t, ['6 more notices do not say where the job is. Show them'], 'last page'); await shot(`${W}-last`);
  await tap('Clear filters', 0); has(await text(), ['All states', '241'], 'cleared');
  await pick('All states', 'Dadra'); t = await text(); has(t, ['0 open notices in Dadra', 'No open notice here now. All India posts are below.', 'NHPC'], 'none'); await wide('none'); await shot(`${W}-none`);
  await tap('Clear filters', 0); await pick('All states', 'All India posts'); t = await text(); has(t, ['23 open All India notices', 'Closing in 7 days'], 'All India');
  await tap('Clear filters', 0); await pick('All states', 'Telangana (20)'); await tap('Next', 0); t = await text(); not(t, ['Steno & clerical'], 'no tick'); has(t, ['Page 2 of 5'], 'page 2');
  const rowName = await js(`return [...document.querySelectorAll('[role=button]')].filter(e=>vis(e)&&/, last date /.test(e.getAttribute('aria-label')||''))[0]?.getAttribute('aria-label') ?? ''`); await tap(rowName.slice(0, 40), 0, 1500); t = await text(); has(t, ['Place of posting', 'Total vacancies'], 'a tap opens the page'); not(t, ['Page 2 of 5', 'All states'], 'full page'); ok((await js('return location.pathname')).startsWith('/vacancy/'), 'own address', await js('return location.pathname')); ok(await js("return ![...document.querySelectorAll('[role=dialog],[aria-modal=true]')].some(vis)"), 'not a sheet'); await shot(`${W}-tapped`);
  await js('history.back()'); await sleep(1200); t = await text(); has(t, ['Page 2 of 5', '20 open notices in Telangana'], 'back keeps state and page');
  for (const [s, w] of [['en39-2-india-post-payments-bank-ippb', 'Andhra Pradesh, Arunachal Pradesh'], ['en39-28-ministry-of-tribal-affairs', '']]) { const a = NEW_LIST.issues[0].adverts.find((x) => x.n === (w ? 2 : 28)); await go(a.href.replace('/vacancies/', '/vacancy/'), 6000); t = await text(); has(t, ['Place of posting', w || 'Not given in the notice'], 'advert ' + s); await wide('advert'); await shot(`${W}-advert${w ? '' : '-none'}`); }
}
ok(errors.new.length === 0, 'errors', errors.new.slice(0, 6));
console.log(`${W}: ${checks} checks, ${failed} failed, finished`); ws.close(); chrome.kill(); process.exit(0);
