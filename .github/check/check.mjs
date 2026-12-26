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
const F = JSON.parse(fs.readFileSync(new URL('./states.json', import.meta.url)));
const over = () => js('return [document.documentElement.scrollWidth-innerWidth, [...document.querySelectorAll("main *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,3).map(e=>e.className)]');
const page = () => js(`return { line: document.querySelector('.li span')?.innerText, heads: [...document.querySelectorAll('.nl-gh')].map(e=>e.innerText), rows: [...document.querySelectorAll('.nl-row')].map(e=>e.getAttribute('href')), next: document.querySelector('.pg a[rel=next]')?.getAttribute('href'), more: [...document.querySelectorAll('main p a')].map(a=>[a.innerText,a.getAttribute('href'),a.closest('p').innerText]).find(a=>/^Show/.test(a[0])), sel: document.querySelector('select[name=state]').value, body: document.body.innerText }`);
const keyOf = (h) => { const s = h.slice(11), m = /^(en\d+)-(\d+)-/.exec(s) ?? ['', 'en37', /^(\d+)/.exec(s)[1]]; return `${m[1]}-${m[2]}`; };
await as(null);
await go('/vacancies', NEW); await shot(`${SHARD}-all`); let p = await page(); console.log(p.line, p.heads, p.rows.length);
const opts = await js(`return [...document.querySelectorAll('select[name=state] option')].map(o=>[o.value,o.textContent])`);
ok(opts.length === 39 && opts[0][1] === 'All states' && opts[1][0] === 'all-india' && opts[38][0] === 'not-given', 'choices', opts);
let o = await over(); ok(o[0] <= 0 && !o[1].length, 'list fits', o);
const box = await js(`return [...document.querySelectorAll('.fl > *')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width)]})`); console.log('filters', JSON.stringify(box));
if (SHARD === 'laptop') { // every choice, every page, against the state list
  const src = fs.readFileSync('src/lib/vacancyStates.ts', 'utf8'), code = Object.fromEntries([...src.matchAll(/^  ([A-Z]{2}): "(.+)",$/gm)].map((m) => [m[2].toLowerCase().replace(/ /g, '-'), m[1]])); code['all-india'] = 'IN'; code['not-given'] = '?';
  const read = async (url) => { const h = await (await fetch(NEW + url)).text(); return { rows: [...h.matchAll(/<a [^>]*class="nl-row"[^>]*>/g)].map((m) => /href="([^"]+)"/.exec(m[0])[1]), next: /<a rel="next" href="([^"]+)"|<a href="([^"]+)" rel="next"|rel="next"[^>]*href="([^"]+)"/.exec(h)?.slice(1).find(Boolean)?.replace(/&amp;/g, '&').replace(/#.*/, ''), h }; };
  for (const [v, t] of opts) { const all = []; let u = '/vacancies' + (v ? '?state=' + v : ''), k = 0; for (; u && k < 40; k++) { const r = await read(u); all.push(...r.rows); u = r.next; }
    const keys = all.map(keyOf), n = Number(/\((\d+)\)$/.exec(t)?.[1] ?? 241), c = code[v], own = v ? keys.filter((x) => F[x].includes(c)) : keys, rest = keys.filter((x) => !own.includes(x));
    ok(own.length === n && new Set(keys).size === keys.length && rest.every((x) => F[x].includes('IN')) && (['', 'all-india', 'not-given'].includes(v) ? rest.length === 0 : own.length + rest.length >= 23 && keys.slice(0, n).join() === own.join()), 'state ' + v, [n, own.length, rest.length]); }
  // what the app reads
  const d = await (await fetch(NEW + '/api/app/vacancies')).json(); ok(d.v === 1 && Object.keys(d.states).length === 36 && d.issues.flatMap((i) => i.adverts.map((a) => (F[`${i.key}-${a.n}`].filter((x) => x !== '?').join() === a.st.join()))).every(Boolean), 'app list');
  fs.writeFileSync(OUT + 'api.json', JSON.stringify(d));
}
await go('/vacancies', NEW); await js(`const s=document.querySelector('select[name=state]'); s.value='telangana'; s.dispatchEvent(new Event('change',{bubbles:true}))`); await sleep(500); await settle();
p = await page(); ok((await js('return location.search')) === '?state=telangana' && p.line === '20 open notices in Telangana, and 20 All India' && p.heads.join() === 'Posts in Telangana' && p.sel === 'telangana', 'choosing Telangana', [p.line, p.heads, await js('return location.href')]);
o = await over(); ok(o[0] <= 0 && !o[1].length, 'Telangana fits', o); await shot(`${SHARD}-telangana`);
// a row opens the vacancy's own page; every way back keeps the state and the page
const where = () => js('return location.pathname+location.search'); const click = async (sel) => { await js(`document.querySelector(${JSON.stringify(sel)}).click()`); await sleep(700); await settle(); };
const clean = async (m) => { const t = await js(`return [document.querySelectorAll('aside,.vb-side,[role=dialog][open],dialog[open]').length, /steno & clerical/i.test(document.body.innerText), document.querySelectorAll('input[type=checkbox]').length]`); ok(t.join() === '0,false,0', 'no side box, no tick: ' + m, t); };
await clean('Telangana');
for (const [m, back] of [['browser back', () => js('history.back()')], ['link below', () => js(`[...document.querySelectorAll('main a')].find(a=>/Back to the vacancies list/.test(a.innerText)).click()`)], ['link above', () => js(`document.querySelector('nav[aria-label=Breadcrumb] a:nth-of-type(2)').click()`)]]) {
  await go('/vacancies?state=telangana&page=2', NEW); const first = await js(`return document.querySelector('.nl-row').getAttribute('href')`); await click('.nl-row');
  ok((await where()) === first && /Place of posting/.test(await js('return document.body.innerText')), 'row opens its page', [await where(), first]); if (m === 'link below') { await shot(`${SHARD}-opened`); await click('nav[aria-label="Other advertisements"] a'); ok((await where()) !== first, 'next advert', await where()); }
  await back(); await sleep(900); await settle(); p = await page(); ok((await where()) === '/vacancies?state=telangana&page=2' && p.sel === 'telangana' && p.rows[0] === first && /^20 open notices in Telangana/.test(p.line), m, [await where(), p.sel, p.line]); }
await go('/', NEW); await js('sessionStorage.clear()'); await go('/vacancies/en39-2-india-post-payments-bank-ippb', NEW); await js(`[...document.querySelectorAll('main a')].find(a=>/Back to the vacancies list/.test(a.innerText)).click()`); await sleep(900); await settle(); ok((await where()) === '/vacancies', 'straight to an advert, then the list', await where());
await go('/vacancies?state=telangana&page=3', NEW); p = await page(); console.log('page 3', p.heads, p.next); ok(p.heads.length === 2 && /All India posts\s*posting can be in any state/.test(p.heads[1]) && /state=telangana/.test(p.next), 'second heading', p.heads); await shot(`${SHARD}-telangana-3`);
await go('/vacancies?state=telangana&page=5', NEW); p = await page(); ok(p.more?.[1] === '/vacancies?state=not-given#list' && /^6 more notices do not say/.test(p.more[2]), 'more line', p.more); await shot(`${SHARD}-last`);
await go('/vacancies?state=dadra-and-nagar-haveli-and-daman-and-diu', NEW); p = await page(); ok(/No open notice here now/.test(p.body) && p.rows.length === 9 && /^0 open notices/.test(p.line), 'state with none', p.line); o = await over(); ok(o[0] <= 0 && !o[1].length, 'none fits', o); await shot(`${SHARD}-none`);
await go('/vacancies?state=telangana&steno=1&q=zzzz', NEW); p = await page(); ok(/No vacancy matches this/.test(p.body), 'nothing found');
await go('/vacancies?state=telangana&last=closed', NEW); p = await page(); console.log('closed', p.line, p.heads);
await go('/vacancies?state=nowhere', NEW); p = await page(); ok(/^241 open vacancy notices/.test(p.line) && p.sel === '', 'unknown state', p.line);
for (const u of ['/vacancies?show=steno', '/vacancies?steno=1']) { await go(u, NEW); p = await page(); ok(/^241 open vacancy notices/.test(p.line), 'old link ' + u, p.line); } await go('/vacancies?state=telangana&steno=1', NEW); p = await page(); ok(p.line === '20 open notices in Telangana, and 20 All India' && !/steno/.test(p.next), 'old steno link with a state', [p.line, p.next]); await go('/vacancies?show=soon', NEW); p = await page(); console.log('soon', p.line, p.heads);
for (const [s, w] of [['en39-2', 'Andhra Pradesh, Arunachal Pradesh'], ['en39-28', 'Not given in the notice'], ['en39-4', 'All India'], ['19', 'Not given in the notice']]) { await go('/vacancies/' + s, NEW); const t = await js('return document.body.innerText'); ok(new RegExp('Place of posting\\s+' + w).test(t), 'advert ' + s, /Place of posting[\s\S]{0,80}/.exec(t)?.[0]); o = await over(); ok(o[0] <= 0, 'advert fits ' + s, o); if (s === 'en39-2') await shot(`${SHARD}-advert`, false); }
await go('/', NEW); o = await over(); ok(o[0] <= 0, 'home fits', o);
ok(errors.new.length === 0, 'console errors', errors.new);
console.log(`${SHARD}: ${n} checks, ${bad} failed, finished`);
ws.close(); chrome.kill(); process.exit(0);
