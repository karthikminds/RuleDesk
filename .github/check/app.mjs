// Opens the web build of the app in the runner's own Chrome; no packages needed.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { session } from './mock.mjs';
const W = Number(process.env.SHARD), OUT = 'out/', OLD = 'http://localhost:3201', NEW = 'http://localhost:3200'; let BASE = NEW, side = 'new';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png' };
for (const [ROOT, port] of [['/tmp/web', 3200], ['/tmp/web-live', 3201]]) http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, 'index.html'); r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(port);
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



const LOOK = `const out=[]; for(const e of document.querySelectorAll('body *')){ if(['SCRIPT','STYLE','NOSCRIPT'].includes(e.tagName)||e.closest('svg')) continue; if(!vis(e)) continue; const b=e.getBoundingClientRect(), c=getComputedStyle(e); if(b.width<2||b.height<2) continue; const own=[...e.childNodes].filter(x=>x.nodeType===3).map(x=>x.textContent.trim()).filter(Boolean).join(' '); out.push([e.tagName,Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height),own.slice(0,60),own?c.fontSize+' '+c.fontWeight+' '+c.fontFamily.slice(0,20):'',own?c.color:'']); } return out;`;
const SQUARE = `const o=new Map(); const clear=(x)=>/, 0\\)$|transparent/.test(x); for(const e of document.querySelectorAll('body *')){ if(e.closest('svg')||!vis(e)) continue; const b=e.getBoundingClientRect(); if(b.width<24||b.height<14||b.width>innerWidth-4) continue; const c=getComputedStyle(e); const all=['Top','Right','Bottom','Left'].every(s=>parseFloat(c['border'+s+'Width'])>0&&!clear(c['border'+s+'Color'])); const r=parseFloat(c.borderTopLeftRadius); if(r<11.5&&(all||(!clear(c.backgroundColor)&&r>0)||(!clear(c.backgroundColor)&&e.getAttribute('role')==='button'&&getComputedStyle(e.parentElement).overflow==='visible'))) o.set(r+'px '+Math.round(b.width)+'x'+Math.round(b.height)+' '+e.innerText.slice(0,40).replace(/\\n/g,' '),r); } return [...o.keys()];`;
const squares = new Map(); let seen = 0;
const same = (a, b, tag) => { if (!Array.isArray(a) || !Array.isArray(b)) return ok(false, `${tag} read`, [a, b]); ok(a.length === b.length && a.length > 15, `${tag} same parts`, [a.length, b.length]); const diff = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) { const x = a[i], y = b[i], f = []; for (const k of [1, 2, 3, 4]) if (Math.abs(x[k] - y[k]) > 1) f.push(['', 'x', 'y', 'w', 'h'][k] + ` ${x[k]}>${y[k]}`); for (const k of [5, 6, 7]) if (x[k] !== y[k]) f.push(`${x[k]} > ${y[k]}`); if (f.length && !f.every((z) => /^[xw] /.test(z) && Math.max(Math.abs(x[1] - y[1]), Math.abs(x[3] - y[3])) <= 6)) diff.push([y[5], ...f].join(' ')); }
  ok(diff.length === 0, `${tag} same place, size, words, letters, colours`, [diff.length, ...diff.slice(0, 6)]); };
const look = async (name) => { for (const k of await js(SQUARE) ?? []) squares.set(k, [...(squares.get(k) ?? []), name].slice(0, 2)); await wide(name); await shot(name); };
const both = async (p, name, steps, h = 2400) => { const got = []; for (const b of [OLD, NEW]) { BASE = b; side = b === OLD ? 'old' : 'new'; await size(W, h); await go(p, 6000); for (let i = 0; p.startsWith('/topics') && i < 40 && !/Start mock test/.test(await text()); i++) await sleep(300); if (steps) await steps(); await sleep(400); got.push(await js(LOOK)); } seen++; same(...got, name); await look(name); };
const get = async (q) => (await (await fetch('http://localhost:4100/rest/v1/' + q)).json());
const U = (a, k) => `${a}0000000-0000-4000-8000-${String(k).padStart(12, '0')}`;
const obj = 'rd-312-iit-tirupati-deputy-registrar-2024', desc = (await get('papers?select=slug&paper_type=eq.descriptive&limit=1'))[0]?.slug, skill = (await get('papers?select=slug&paper_type=not.in.(objective,descriptive)&limit=1'))[0]?.slug;
await as(null);
for (const [p, n] of [['/', 'home'], ['/papers', 'papers'], ['/papers?q=IIT', 'papers-iit'], ['/papers?q=zzzzq', 'papers-none'], ['/vacancies', 'vacancies'], ['/vacancy/8-nhpc-limited', 'vacancy'], ['/topics', 'topics'], ['/study', 'study-out'], ['/more', 'me-out'], ['/login', 'login'], ['/pay-calculator', 'pay'], ['/about', 'about'], ['/paper/' + obj, 'paper-out'], ['/paper/' + desc, 'paper-desc'], ['/paper/' + skill, 'paper-skill']]) await both(p, n);
await both('/', 'home-papers-tab', () => tap('Question papers', 0, 600));
await both('/papers?q=CGL', 'papers-shifts', () => tap('shifts', 0, 900), 844);
await both('/papers', 'papers-filter', () => js(`[...document.querySelectorAll('[role=button]')].filter(e=>vis(e)&&/^(Any year|All years|Year|All organisations|Any organisation)/.test(e.innerText.trim()))[0]?.click(); await new Promise(r=>setTimeout(r,900))`), 844);
await both('/topics', 'topics-chapters', () => tap('Chapters', 0, 700)); await both('/topics', 'topics-search', () => tap('FR 56', 0, 3500));
await both('/login', 'signup', () => tap('Create a free account', 0, 700));
await as('sample');
for (const [p, n] of [['/', 'in-home'], ['/study', 'in-study'], ['/mistakes', 'in-mistakes'], ['/history', 'in-history'], [`/review?kind=attempt&id=${U('b', 1)}&title=Sample&line=x`, 'in-review'], ['/more', 'in-me'], ['/delete-account', 'in-delete'], ['/paper/' + obj, 'in-paper'], ['/paper/' + desc, 'in-model'], ['/test?slug=' + obj, 'in-test-start'], ['/test?kind=topic&set=TW-01&title=Sample', 'in-topic-start'], [`/test?resume=attempt&id=${U('f', 1)}`, 'in-resume']]) await both(p, n, null, p === '/study' ? 6500 : 2400);
await both('/study', 'in-goal', () => js(`[...document.querySelectorAll('[role=button]')].filter(e=>vis(e)&&e.innerText.trim()==='Change')[0].click(); await new Promise(r=>setTimeout(r,900))`), 844);
await both('/mistakes', 'in-mistake-open', () => js(`[...document.querySelectorAll('[role=button]')].filter(e=>vis(e)&&e.innerText.length>50)[1].click(); await new Promise(r=>setTimeout(r,900))`));
await both('/paper/' + desc, 'in-model-open', () => js(`[...document.querySelectorAll('[tabindex="0"]')].filter(e=>vis(e)&&/Q1|noting and drafting/.test(e.innerText)).at(-3)?.click(); await new Promise(r=>setTimeout(r,900))`));
await as('new'); for (const [p, n] of [['/', 'new-home'], ['/study', 'new-study'], ['/mistakes', 'new-mistakes'], ['/history', 'new-history']]) await both(p, n);
// A test from start to finish on both, asking the database the same things.
await as('sample');
const calls = async () => (await (await fetch('http://localhost:4100/__calls')).json()).map(([f, b]) => f + ' ' + b.replace(/"(elapsed_seconds|seconds_left)":\d+/g, '"$1":0')); const clock = () => js(`const t=[...document.querySelectorAll('[dir=auto]')].filter(e=>vis(e)&&/^\\d{1,3}:\\d\\d$/.test(e.innerText.trim())).map(e=>e.innerText.trim())[0]; return t`); const sec = (t) => { const [m, s] = (t ?? '0:0').split(':').map(Number); return m * 60 + s; };
const yes = (t) => js(`const a=window.__alert; if(!a) return 'no question asked'; window.__alert=null; const b=a.b.find(x=>x.text===${JSON.stringify(t)}); b.onPress?.(); return a.t`);
for (const [p, name, start] of [['/test?slug=' + obj, 'exam', 'Start exam'], ['/test?kind=topic&set=TW-01&title=Sample', 'practice', 'Start practice'], ['/test?kind=revision&mode=mistakes&count=20&title=Sample', 'revexam', 'Start exam']]) {
  const looks = {}, asked = [], times = []; const exam = start === 'Start exam';
  for (const b of [OLD, NEW]) { BASE = b; side = b === OLD ? 'old' : 'new'; await size(W, 844); await calls(); const L_ = async (k) => { await sleep(350); (looks[k] ??= []).push(((await js(LOOK)) ?? []).map((r) => (/^\d{1,3}:\d\d$/.test(r[5]) ? [...r.slice(0, 5), 'clock', ...r.slice(6)] : r))); if (b === NEW) await look(`t-${name}-${k}`); };
    const pickOpt = (l) => js(`const e=[...document.querySelectorAll('[tabindex="0"]')].filter(e=>vis(e)&&e.innerText.trim().startsWith('${l}\\n'))[0]; e?.click(); return !!e`).then((v) => ok(v === true, `${name} option ${l}`));
    await go(p, 6000); await tap(start, 0, 1300); await L_('1-open'); if (exam) { const a = await clock(); await sleep(3100); times.push(sec(a) - sec(await clock())); }
    await pickOpt('B'); await sleep(700); await L_('2-picked'); await tap('Next', 0, 400); await pickOpt('A'); await sleep(700); await tap('Next', 0, 400); if (exam) await tap('Mark for review', 0, 400); await L_('3-third');
    await tap('All questions', 0, 900); await L_('4-list'); await js(`[...document.querySelectorAll('[tabindex="0"]')].filter(e=>vis(e)&&e.innerText.trim()==='8').at(-1)?.click()`); await sleep(900); await L_('5-last');
    await tap('Pause the test', 0, 900); await L_('6-paused'); if (exam) { const a = await clock(); await sleep(2100); ok(a === await clock(), `${name} clock stands still on pause`, [a, await clock()]); } await tap('Resume', 0, 700);
    await tap('Submit', 0, 500); const said = await yes('Submit'); ok(said === 'Submit the test?', `${name} asks before it submits`, said); await sleep(1800); await L_('7-result'); ok(/Your result/.test(await js('return document.body.innerText')) && /Correct/.test(await text()), `${name} reaches the result`, (await text()).slice(0, 200)); asked.push(await calls()); await js('window.onbeforeunload=null'); }
  for (const k of Object.keys(looks)) same(...looks[k], `test ${name} ${k}`);
  ok(JSON.stringify(asked[0]) === JSON.stringify(asked[1]) && asked[1].length >= 4, `${name} saves and marks the same`, asked); console.log('test', name, 'clock moved', times.join(), 'in 3.1 s; asked:', asked[1].map((x) => x.split(' ')[0]).join()); if (times.length) ok(times.every((t) => t >= 3 && t <= 4), `${name} clock`, times);
}
console.log('SQUARE'); for (const [k, v] of squares) console.log('  ', k, '|', v.join());
const nu = [...new Set(errors.new)].filter((e) => !errors.old.includes(e)); console.log('errors on the live version too', [...new Set(errors.old)].slice(0, 5)); ok(nu.length === 0, 'no new errors', nu.slice(0, 5));
console.log(`${W}: ${seen} screens, ${checks} checks, ${failed} failed`);
ws.close(); chrome.kill(); process.exit(0);
