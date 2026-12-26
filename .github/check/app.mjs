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
const LIST = JSON.parse(fs.readFileSync('mobile/assets/vacancies.json')), X = JSON.parse(fs.readFileSync('.github/check/expect.json'));
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `window.__o=[];window.open=(u)=>{window.__o.push(String(u));return {closed:false,close(){},focus(){},location:{}}}` });
await size(W, 844); const N = (u) => u.replace(/\/$/, '');
const btns = () => js(`return [...document.querySelectorAll('[role=button]')].filter(vis).map(e=>{const r=e.getBoundingClientRect();return [e.getAttribute('aria-label')||e.innerText.replace(/[\\ue000-\\uf8ff\\u{f0000}-\\u{fffff}]/gu,'').trim(),Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]})`);
const kinds = ['en37-91', 'en39-78', 'en39-11', 'en39-15', 'en39-9', 'en39-8', 'en37-39', 'en37-43', 'en38-28', 'en38-60', 'en37-8'];
const every = X.filter((x, i) => !kinds.includes(x.k) && i % 9 === ['360', '390', '412'].indexOf(String(W)));
for (const x of [...kinds.map((k) => X.find((y) => y.k === k)), ...every]) { const k = x.k, main = kinds.includes(k);
  await go(x.href.replace('/vacancies/', '/vacancy/'), main ? 6000 : 3000); const t = await text(); has(t, ['Place of posting', 'Total vacancies', 'Official notification'], k); await wide(k);
  const b = await btns(), web = b.find((e) => e[0] === 'Open website'), not = b.find((e) => /^Open not/.test(e[0])), share = b.find((e) => e[0] === 'Share'); if (k === 'en37-91') console.log(JSON.stringify(b));
  ok(!!web === !!x.top.website && (not?.[0] ?? null) === (x.top.notice?.label ?? null), k + ' buttons', [web, not, x.top]); ok(!!share && (!(web ?? not) || share[2] >= (not ?? web)[4]), k + ' share under', b); if (web && not) ok(web[2] === not[2], k + ' one line', [web, not]);
  ok(t.includes('Official notification not found yet') === (!web && !not), k + ' line when nothing found'); const place = await js(`const a=[...document.querySelectorAll('[dir]')].filter(vis);const f=(w)=>a.find(e=>e.innerText.trim()===w)?.getBoundingClientRect().top;return [f('Last date to apply'),f('Official notification')]`); ok((share?.[4] ?? 1e9) <= place[0], k + ' share above the details', [share, place]);
  if (main) await shot(`${W}-${k}`);
  if (main && web) { await tap('Open website'); const u = await js('return __o.at(-1)'); ok(N(u ?? '') === N(x.top.website), k + ' opens website', [u, x.top.website]); }
  if (main && not) { await tap(x.top.notice.label, 0, 1200); if (x.top.notice.href) { const u = await js('return __o.at(-1)'); ok(u === x.top.notice.href, k + ' opens notice', [u, x.top.notice.href]); } else { const y = await js(`return [...document.querySelectorAll('[dir]')].filter(vis).find(e=>e.innerText.trim()==='Official notification')?.getBoundingClientRect().top`); ok(y > 40 && y < 300, k + ' goes down', y); await shot(`${W}-${k}-down`); } }
}
ok(errors.new.length === 0, 'errors', errors.new.slice(0, 6));
console.log(`${W}: ${checks} checks, ${failed} failed, finished`); ws.close(); chrome.kill(); process.exit(0);
