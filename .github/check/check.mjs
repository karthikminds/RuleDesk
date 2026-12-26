// Opens every page of the live version (3101) and of this branch (3100) side by side, with a stand-in database.
import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { session } from './mock.mjs';
const SHARD = process.env.SHARD, [W, H, NIGHT] = { laptop: [1366, 768], phone: [390, 844], tablet: [820, 1100], night: [1366, 768, 1], nightphone: [360, 740, 1], small: [320, 640] }[SHARD];
const OLD = 'http://localhost:3100', NEW = OLD, OUT = 'out/', MOCK = 'http://localhost:4100';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 9300 + 10 * ['laptop','phone','small','tablet','night','nightphone'].indexOf(SHARD);
let chrome, ws;
for (let t = 0; t < 3 && !ws; t++) {
  chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', `--remote-debugging-port=${PORT + t}`, `--user-data-dir=/tmp/cdp-${SHARD}-${t}`, 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT + t}/json`)).json(); const u = l.find((x) => x.type === 'page')?.webSocketDebuggerUrl; if (u) ws = new WebSocket(u); else await sleep(250); } catch { await sleep(250); } }
}
await new Promise((r) => { ws.onopen = r; });
let id = 0; const wait = new Map(); const errors = { old: [], new: [] }; let here = '', side = 'new';
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d.result ?? d); wait.delete(d.id); }
  if (d.method === 'Page.javascriptDialogOpening') cmd('Page.handleJavaScriptDialog', { accept: true });
  if (d.method === 'Runtime.exceptionThrown') errors[side].push(here + ' ' + (d.params.exceptionDetails.exception?.description?.slice(0, 200) ?? d.params.exceptionDetails.text));
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors[side].push(here + ' ' + d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 250)); };
const cmd = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (e) => { const r = await cmd('Runtime.evaluate', { expression: `(async()=>{${e}})()`, awaitPromise: true, returnByValue: true }); return r.result?.value ?? r.exceptionDetails?.exception?.description; };
await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Network.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: NIGHT ? `localStorage.setItem('theme','dark')` : `localStorage.removeItem('theme')` });
let who = null;
const as = async (w) => { who = w; await cmd('Network.clearBrowserCookies'); if (w) for (const url of [OLD, NEW]) await cmd('Network.setCookie', { name: 'sb-localhost-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(session(w))).toString('base64url'), url }); };
const settle = async () => { let was = '', same = 0; for (let i = 0; i < 200 && same < 3; i++) { await sleep(180); const now = await js(`return document.readyState+document.body.innerText.length+'/'+document.querySelectorAll('*').length+(document.querySelector('.animate-pulse')?Math.random():'')`); same = now === was ? same + 1 : 0; was = now; } };
const go = async (p, base) => { side = base === OLD ? 'old' : 'new'; here = `${who ?? 'out'} ${p}`; await cmd('Page.navigate', { url: base + p }); await sleep(250); await settle(); };
const shot = async (n, full = true) => { const h = full ? await js('return document.documentElement.scrollHeight') : H; const r = await cmd('Page.captureScreenshot', { format: 'png', ...(full ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: Math.min(h, 3000), scale: 1 } } : {}) }); fs.writeFileSync(`${OUT}${n}.png`, Buffer.from(r.data, 'base64')); };
let bad = 0, n = 0; const ok = (c, m, v) => { n++; if (!c) { bad++; console.log('FAIL', m, (JSON.stringify(v ?? '') ?? '').slice(0, 1200)); } };
const get = async (q) => (await (await fetch(MOCK + '/rest/v1/' + q)).json());
const one = async (q) => (await get('papers?select=slug,title&status=eq.published&limit=1&' + q))[0];
const over = () => js('return [document.documentElement.scrollWidth-innerWidth, [...document.querySelectorAll("main *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,3).map(e=>e.className)]');
const page = () => js(`return { line: document.querySelector('.li span')?.innerText, heads: [...document.querySelectorAll('.nl-gh')].map(e=>e.innerText), rows: [...document.querySelectorAll('.nl-row')].map(e=>e.getAttribute('href')), next: document.querySelector('.pg a[rel=next]')?.getAttribute('href'), more: [...document.querySelectorAll('main p a')].map(a=>[a.innerText,a.getAttribute('href'),a.closest('p').innerText]).find(a=>/^Show/.test(a[0])), sel: document.querySelector('select[name=state]').value, body: document.body.innerText }`);
const keyOf = (h) => { const s = h.slice(11), m = /^(en\d+)-(\d+)-/.exec(s) ?? ['', 'en37', /^(\d+)/.exec(s)[1]]; return `${m[1]}-${m[2]}`; };
await as(null);

const X = JSON.parse(fs.readFileSync(new URL('./expect.json', import.meta.url))); const by = (k) => X.find((x) => x.k === k); let o;
if (SHARD === 'laptop') { // every advert page: right buttons on top, and no official link lost
  let next = 0; const dec = (t) => t.replace(/&amp;/g, '&').replace(/&#x27;/g, "'"); const N = (u) => u.replace(/\/$/, '');
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < X.length) { const x = X[next++]; const h = await (await fetch(NEW + x.href)).text(); const main = h.slice(h.indexOf('<main'), h.indexOf('</main>'));
    const as = [...main.matchAll(/<a ([^>]*)>(.*?)<\/a>/gs)].map((m) => [dec(/href="([^"]*)"/.exec(m[1])?.[1] ?? ''), dec(m[2].replace(/<[^>]+>/g, '')).trim()]);
    const web = as.find((a) => /^Open website/.test(a[1])), not = as.find((a) => /^Open not/.test(a[1]));
    ok((web?.[0] ?? null) === x.top.website, x.k + ' website', [web, x.top.website]);
    ok(x.top.notice ? not?.[0] === (x.top.notice.href ?? '#official-h') && not[1] === x.top.notice.label + (x.top.notice.href ? ' ↗' : ' ↓') : !not, x.k + ' notice', [not, x.top.notice]);
    const lost = x.all.filter((u) => !as.some((a) => N(a[0]) === N(u))); ok(!lost.length, x.k + ' links kept', lost);
    const tw = as.filter((a) => /^https/.test(a[0]) && /↗$/.test(a[1]) && !/^Official PDF/.test(a[1])).map((a) => N(a[0])); ok(new Set(tw).size === tw.length, x.k + ' no link twice', tw);
    ok(!web && !not ? /Official notification not found yet/.test(main) : !/Official notification not found yet/.test(main), x.k + ' line when nothing found'); } }));
}
const at = () => js(`const b=(e)=>{if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top+scrollY),Math.round(r.right),Math.round(r.bottom+scrollY)]}; const m=document.querySelector('main'),B=[...m.querySelectorAll('a,button')],f=(t)=>B.find(e=>e.innerText.trim().startsWith(t)); return {h:b(m.querySelector('h1').parentElement),web:b(f('Open website')),not:b(f('Open not')),share:b(f('Share')),copy:b(f('Copy link')||f('Link copied')),table:b(m.querySelector('table')),pad:16}`);
for (const k of ['en37-91', 'en39-78', 'en39-11', 'en39-15', 'en39-9', 'en39-8', 'en37-39', 'en37-43', 'en38-28', 'en38-60', 'en37-8', 'en39-1']) {
  const x = by(k); await go(x.href, NEW); o = await over(); ok(o[0] <= 0, k + ' fits', o); const p = await at(), left = p.h[0] + 16, right = p.h[2] - 16, wide = W >= 768; if (k === 'en37-91') console.log(JSON.stringify(p));
  const first = p.web ?? p.not; ok(p.share && p.copy && p.copy[2] <= right + 1, k + ' share row', p);
  if (first) ok(first[0] === left, k + ' buttons on the left', p);
  if (p.web && p.not && W >= 360) ok(p.web[1] === p.not[1], k + ' one line', p);
  if (wide) { ok(p.copy[2] === right, k + ' share on the right', p); if (first) ok(first[1] === p.share[1] && p.share[0] > (p.not ?? p.web)[2] + 8, k + ' same line', p); ok(p.share[1] === p.copy[1], k + ' share in one line', p); }
  else if (first) ok(p.share[1] > first[3], k + ' share under', p);
  await shot(`${SHARD}-${k}`, k !== 'en39-1');
}
await go(by('en39-78').href, NEW); await js(`[...document.querySelectorAll('main a')].find(a=>/Open notifications/.test(a.innerText)).click()`); await sleep(700); const y = await js(`return document.querySelector('#official-h').getBoundingClientRect().top`); ok(y > 60 && y < 260, 'goes down to the notices', y); await shot(`${SHARD}-down`, false);
await go(by('en37-91').href, NEW); const was = await at(); await js(`document.querySelector('[aria-label="Share on Instagram"]').click()`); await sleep(600); const now = await at(); ok(/Paste it in an Instagram chat/.test(await js('return document.body.innerText')) && was.share[0] === now.share[0], 'Instagram line keeps the row still', [was.share, now.share]); await shot(`${SHARD}-instagram`, false);
for (const u of ['/vacancies', '/']) { await go(u, NEW); o = await over(); ok(o[0] <= 0, u + ' fits', o); await shot(`${SHARD}-other${u.replace('/', '-')}`, false); }
ok(errors.new.length === 0, 'console errors', errors.new);
console.log(`${SHARD}: ${n} checks, ${bad} failed, finished`);
ws.close(); chrome.kill(); process.exit(0);
