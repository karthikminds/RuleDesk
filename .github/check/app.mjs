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
const heights = (re) => js(`return [...document.querySelectorAll('[role=button]')].filter(e=>vis(e)&&${re}.test(e.getAttribute('aria-label')||'')).map(e=>Math.round(e.getBoundingClientRect().height))`);
let who = null, script = null;
const as = async (w) => { who = w; if (script) await cmd('Page.removeScriptToEvaluateOnNewDocument', { identifier: script });
  script = (await cmd('Page.addScriptToEvaluateOnNewDocument', { source: w ? `localStorage.setItem('sb-localhost-auth-token', ${JSON.stringify(JSON.stringify(session(w)))})` : `localStorage.removeItem('sb-localhost-auth-token')` })).identifier;
  for (const b of [OLD, NEW]) { BASE = b; await go('/', 1500); await js('localStorage.clear()'); } };

const get = async (q) => (await (await fetch('http://localhost:4100/rest/v1/' + q)).json());
const one = async (q) => (await get('papers?select=slug,title&status=eq.published&limit=1&' + q))[0];
const P = { obj: await one('slug=eq.rd-312-iit-tirupati-deputy-registrar-2024'), desc: await one('paper_type=eq.descriptive&slug=like.rd-270*'), skill: await one('paper_type=eq.skill_test'), chapter: await one('code=like.RD-MCQ-CH24*'), shift: await one('code=eq.RD-CGL26-S42') };
// The web build shares through navigator.share; the phone gets the same message through Android's own share sheet.
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `window.__s=[];window.__o=[];window.__copied=[];window.open=(u)=>{window.__o.push(u);return null};document.addEventListener('copy',()=>window.__copied.push(String(getSelection())));Object.defineProperty(navigator,'share',{configurable:true,writable:true,value:(d)=>{window.__s.push(d);return Promise.resolve()}});` });
const test = async (k, name, count) => {
  await size(W, 844); await go('/paper/' + P[k].slug, 6000); for (let i = 0; i < 20 && !/\| Share \||\| Share$/.test(await text()); i++) await sleep(300);
  const b = await tap('Share', 0, 500); ok(b && b.h >= 44 && b.x > 0 && b.w <= W, `${name} button`, b); await wide(name); await shot(`${W}-${name}`);
  const s = await js('return window.__s'), t = s?.[0]?.text ?? '', url = `https://ruledesk.in/paper/${P[k].slug}`;
  ok(s?.length === 1 && t.startsWith(P[k].title) && t.endsWith(`, on RuleDesk: ${url}`) && t.split('https://').length === 2, `${name} message`, s);
  ok(!count || count.test(t), `${name} count`, t);
  const ic = await js(`return [...document.querySelectorAll('[aria-label^="Share on "]')].filter(vis).map(e=>{const r=e.getBoundingClientRect();return [e.getAttribute('aria-label').slice(9),Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),e.innerText.length]})`);
  ok(ic?.map((x) => x[0]).join() === 'WhatsApp,Telegram,Instagram' && ic.every((x) => x[1] > 0 && x[1] + x[3] <= W && x[3] === 48 && x[4] === 48 && x[5] === 1 && x[2] === ic[0][2]), `${name} three icons in one row`, ic);
  for (const a of ['WhatsApp', 'Telegram', 'Instagram']) await tap('Share on ' + a, 0, 500);
  const [o, c, al] = await js('return [window.__o, window.__copied, window.__alert && [window.__alert.t, window.__alert.m, window.__alert.b.map(x=>x.text)]]');
  const words = t.slice(0, t.indexOf(' https://')), wa = new URL(o?.[0] ?? 'x:'), tg = new URL(o?.[1] ?? 'x:');
  ok(o?.length === 2 && o[0].startsWith('whatsapp://send?text=') && wa.searchParams.get('text') === t, `${name} WhatsApp`, o);
  ok(o?.[1]?.startsWith('tg://msg_url?url=') && tg.searchParams.get('url') === url && tg.searchParams.get('text') + ':' === words, `${name} Telegram`, o);
  ok(c?.length === 1 && c[0] === url && al?.[0] === 'Link copied' && al[2].join() === 'Close,Open Instagram', `${name} Instagram copies and says so`, [c, al]);
  await js('window.__alert.b[1].onPress()'); await sleep(200); ok((await js('return window.__o[2]')) === 'https://www.instagram.com/direct/inbox/', `${name} opens Instagram`);
  if (W === 390) console.log(name, '|', t, '|', JSON.stringify(o)); };
await as(null); for (const k of Object.keys(P)) await test(k, 'out-' + k, /obj|chapter|shift/.test(k) ? /\. \d+ questions? with answers, on/ : null);
await go('/paper/' + P.obj.slug, 6000); // a phone without WhatsApp or Telegram: their page opens in the browser instead
await js("window.open=(u)=>{ if(!/^https:/.test(u)) throw new Error('no app for this'); window.__o.push(u); return null }"); await tap('Share on WhatsApp', 0, 500); await tap('Share on Telegram', 0, 500);
{ const o = await js('return window.__o'); ok(o?.length === 2 && o[0].startsWith('https://wa.me/?text=') && o[1].startsWith('https://t.me/share/url?url='), 'without the apps', o); }
await as('sample'); await test('obj', 'in-obj', /\. \d+ questions? with answers, on/); await test('desc', 'in-desc', /\. 3 questions with model answers, on/);
await as('admin'); await go('/paper/zz-draft', 6000); let d = await text(); ok(/A made-up draft paper/.test(d) && !/\| Share( \||$)/.test(d) && (await js(`return [...document.querySelectorAll('[aria-label^="Share on "]')].filter(vis).length`)) === 0, 'draft opens for the admin without a share button', d.slice(0, 400)); await shot(`${W}-ad-draft`);
await as(null); await go('/paper/zz-draft', 6000); d = await text(); ok(/Paper not found/.test(d), 'draft not found when signed out', d.slice(0, 300));
const vac = async (slug, name) => {
  await go('/vacancy/' + slug, 6000); for (let i = 0; i < 20 && !/\| Share( \||$)/.test(await text()); i++) await sleep(300);
  await tap('Share', 0, 500); await wide(name); await shot(`${W}-${name}`);
  const t = (await js('return window.__s'))?.[0]?.text ?? '', url = `https://ruledesk.in/vacancies/${slug}`;
  ok(t.endsWith(`Full details on RuleDesk: ${url}`) && /Last date: /.test(t), `${name} share`, t);
  const ic = await js(`return [...document.querySelectorAll('[aria-label^="Share on "]')].filter(vis).map(e=>{const r=e.getBoundingClientRect();return [e.getAttribute('aria-label').slice(9),Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]})`);
  ok(ic?.map((x) => x[0]).join() === 'WhatsApp,Telegram,Instagram' && ic.every((x) => x[1] > 0 && x[1] + x[3] <= W && x[3] === 48 && x[2] === ic[0][2]), `${name} icons`, ic);
  for (const a of ['WhatsApp', 'Telegram', 'Instagram']) await tap('Share on ' + a, 0, 500);
  const [o, c, al] = await js('return [window.__o, window.__copied, window.__alert?.t]'); const wa = new URL(o?.[0] ?? 'x:'), tg = new URL(o?.[1] ?? 'x:');
  ok(o?.length === 2 && wa.protocol === 'whatsapp:' && wa.searchParams.get('text') === t, `${name} WhatsApp`, o);
  ok(tg.protocol === 'tg:' && tg.searchParams.get('url') === url && `${tg.searchParams.get('text')}: ${url}` === t, `${name} Telegram`, o);
  ok(c?.length === 1 && c[0] === url && al === 'Link copied', `${name} Instagram`, [c, al]);
  if (W === 390) console.log(name, '|', t); };
await vac('8-nhpc-limited', 'vac-8'); await vac('34-balmer-lawrie-co-ltd', 'vac-34');
ok(errors.new.length + errors.old.length === 0, 'no errors', [...errors.new, ...errors.old].slice(0, 5));
console.log(`${W}: ${checks} checks, ${failed} failed, finished`); ws.close(); chrome.kill(); process.exit(0);
