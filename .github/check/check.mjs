// Opens every page of the live version (3101) and of this branch (3100) side by side, with a stand-in database.
import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { session } from './mock.mjs';
const SHARD = process.env.SHARD, [W, H, NIGHT] = { laptop: [1366, 768], phone: [390, 844], tablet: [820, 1100], night: [1366, 768, 1], nightphone: [360, 740, 1] }[SHARD];
const OLD = 'http://localhost:3101', NEW = 'http://localhost:3100', OUT = 'out/', MOCK = 'http://localhost:4100';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chrome, ws;
for (let t = 0; t < 3 && !ws; t++) {
  chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', `--remote-debugging-port=${9333 + t}`, `--user-data-dir=/tmp/cdp${t}`, 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${9333 + t}/json`)).json(); const u = l.find((x) => x.type === 'page')?.webSocketDebuggerUrl; if (u) ws = new WebSocket(u); else await sleep(250); } catch { await sleep(250); } }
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
const settle = async () => { let was = '', same = 0; for (let i = 0; i < 50 && same < 3; i++) { await sleep(180); const now = await js(`return document.readyState+document.body.innerText.length+'/'+document.querySelectorAll('*').length+(document.querySelector('.animate-pulse')?Math.random():'')`); same = now === was ? same + 1 : 0; was = now; } };
const go = async (p, base) => { side = base === OLD ? 'old' : 'new'; here = `${who ?? 'out'} ${p}`; await cmd('Page.navigate', { url: base + p }); await sleep(250); await settle(); };
const shot = async (n, full = true) => { const h = full ? await js('return document.documentElement.scrollHeight') : H; const r = await cmd('Page.captureScreenshot', { format: 'png', ...(full ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: Math.min(h, 3000), scale: 1 } } : {}) }); fs.writeFileSync(`${OUT}${n}.png`, Buffer.from(r.data, 'base64')); };
let bad = 0, n = 0; const ok = (c, m, v) => { n++; if (!c) { bad++; console.log('FAIL', m, (JSON.stringify(v ?? '') ?? '').slice(0, 1500)); } };
// Everything on the page: where it is, how big, its words, letter size, weight and colour.
const LOOK = `const out=[]; const cv=(c)=>c; for(const e of document.querySelectorAll('body *')){ if(['SCRIPT','STYLE','NOSCRIPT'].includes(e.tagName)||e.closest('svg')&&e.tagName!=='svg') continue; const b=e.getBoundingClientRect(); const c=getComputedStyle(e); if(!b.width||!b.height||c.visibility==='hidden') continue; const own=[...e.childNodes].filter(x=>x.nodeType===3).map(x=>x.textContent.trim()).filter(Boolean).join(' '); out.push([e.tagName+'.'+(e.getAttribute('class')||'').slice(0,60),Math.round(b.x+scrollX),Math.round(b.y+scrollY),Math.round(b.width),Math.round(b.height),own.replace(/\\d+\\/\\d+\\/\\d{4}, [\\d:]+ [ap]m/g,'time').slice(0,60),own?c.fontSize+' '+c.fontWeight+' '+c.fontFamily.slice(0,20):'',own?c.color:'',c.backgroundColor]); } return out;`;
// Boxes that still look square, and corners that stick out of a round box.
const SQUARE = `const o=new Map(); for(const e of document.querySelectorAll('body *')){ if(e.closest('svg')||e.closest('footer')) continue; const b=e.getBoundingClientRect(); if(b.width<24||b.height<14) continue; const c=getComputedStyle(e); const all=['Top','Right','Bottom','Left'].every(s=>parseFloat(c['border'+s+'Width'])>0&&!/, 0\\)|transparent/.test(c['border'+s+'Color'])); const bg=!/, 0\\)$|transparent/.test(c.backgroundColor); const r=parseFloat(c.borderTopLeftRadius); const p=e.parentElement?getComputedStyle(e.parentElement).backgroundColor:''; if(r<9.5&&(all||(bg&&r>0)||(bg&&e.matches('button,a,input,select,textarea')))) o.set(e.tagName+'.'+(e.getAttribute('class')||'').slice(0,90),r); } return [...o];`;
const POKE = `const o=[]; const clear=(x)=>/, 0\\)$|transparent/.test(x); for(const e of document.querySelectorAll('body *')){ if(e.closest('svg')) continue; const c=getComputedStyle(e); if(clear(c.backgroundColor)&&!parseFloat(c.borderTopWidth)) continue; const b=e.getBoundingClientRect(); if(!b.width||!b.height) continue; for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){ const q=getComputedStyle(p); if(q.overflow!=='visible'||q.overflowX!=='visible') break; const pr=parseFloat(q.borderTopLeftRadius); if(pr>=10&&!clear(q.backgroundColor)){ const k=p.getBoundingClientRect(); const cr=parseFloat(c.borderTopLeftRadius), br=parseFloat(c.borderBottomLeftRadius), R=Math.min(pr,k.height/2); if(Math.abs(b.left-k.left)<R*.25&&((Math.abs(b.top-k.top)<R*.25&&cr<R*.6)||(Math.abs(b.bottom-k.bottom)<R*.25&&br<R*.6))&&!clear(c.backgroundColor)) o.push((e.getAttribute('class')||e.tagName).slice(0,70)); break; } } } return [...new Set(o)];`;
// A shadow that a scrolling or clipping parent cuts off.
const CUT = `const o=[]; for(const e of document.querySelectorAll('.card,.nl-grid .nl-row,.st-nums,.hl-box')){ const b=e.getBoundingClientRect(); if(!b.width) continue; for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){ const q=getComputedStyle(p); if(q.overflowX!=='visible'){ const k=p.getBoundingClientRect(); if(b.left-k.left<4||k.right-b.right<4||k.bottom-b.bottom<4) o.push((e.className||'')+' in '+(p.className||p.tagName)); break; } } } return [...new Set(o)].slice(0,5);`;
const squares = new Map(), cutShadow = new Set(); let seen = 0;
const same = (a, b, tag) => {
  if (!Array.isArray(a) || !Array.isArray(b)) return ok(false, `${tag} read`, [a, b]);
  ok(a.length === b.length, `${tag} same parts`, [a.length, b.length]); const diff = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) { const x = a[i], y = b[i]; const f = [];
    for (const k of [1, 2, 3, 4]) if (Math.abs(x[k] - y[k]) > 1) f.push(['', 'x', 'y', 'w', 'h'][k] + ` ${x[k]}>${y[k]}`); for (const k of [5, 6, 7]) if (x[k] !== y[k]) f.push(`${x[k]} > ${y[k]}`); if (f.length && !(y[0].startsWith('svg') && f.length === 1 && /^x/.test(f[0]) && Math.abs(x[1] - y[1]) <= 2)) diff.push([y[0], y[5], ...f].join(' ')); }
  ok(diff.length === 0, `${tag} same place, size, words, letters, colours`, [diff.length, ...diff.slice(0, 6)]);
};
const look = async (name) => { for (const [k, v] of await js(SQUARE) ?? []) squares.set(k + ' ' + v, [...(squares.get(k + ' ' + v) ?? []), name].slice(0, 3)); const p = await js(POKE); ok(Array.isArray(p) && !p.length, `${name} corners inside`, p); for (const x of await js(CUT) ?? []) cutShadow.add(name + ': ' + x); };
const pair = async (p, name) => { await go(p, OLD); const a = await js(LOOK), ua = await js('return location.pathname'); await go(p, NEW); const b = await js(LOOK), ub = await js('return location.pathname'); seen++;
  ok(ua === ub, `${name} same address`, [ua, ub]); same(a, b, name); const o = await js('return document.documentElement.scrollWidth-innerWidth'); ok(o <= 0, `${name} fits`, o); await look(name); await shot(`${name}`); if (b.length < 40) console.log('SHORT PAGE', name, ub, b.length); };

const get = async (q) => (await (await fetch(MOCK + '/rest/v1/' + q)).json());
const obj = (await get('papers?select=slug&paper_type=eq.objective&status=eq.published&question_count=gt.0&has_pdf=is.true&order=created_at.desc&limit=1'))[0]?.slug ?? 'rd-312-iit-tirupati-deputy-registrar-2024';
const desc = (await get('papers?select=slug&paper_type=eq.descriptive&limit=1'))[0]?.slug, skill = (await get('papers?select=slug,paper_type&paper_type=not.in.(objective,descriptive)&limit=1'))[0]?.slug, ansp = (await get('papers?select=slug&has_answer_pdf=is.true&limit=1'))[0]?.slug;
console.log('papers', obj, desc, skill, ansp); ok(desc && skill && ansp, 'one paper of each kind', [desc, skill, ansp]);
await as(null);
const U = (a, k) => `${a}0000000-0000-4000-8000-${String(k).padStart(12, '0')}`;
for (const [p, name] of [['/', 'home'], ['/papers', 'papers'], ['/papers?q=IIT', 'papers-iit'], ['/papers?q=zzzzq', 'papers-none'], ['/papers?page=8', 'papers-last'], ['/vacancies', 'vacancies'], ['/vacancies?q=zzzzq', 'vacancies-none'], ['/vacancies/8-nhpc-limited', 'vacancy'], ['/vacancies/34-balmer-lawrie-co-ltd', 'vacancy2'], ['/concepts', 'topics'], ['/concepts?q=casual%20leave', 'topics-search'], ['/custom-test', 'mock-tests'], ['/pay-calculator', 'pay'], ['/login', 'login'], ['/signup', 'signup'], ['/forgot-password', 'forgot'], ['/reset-password', 'reset'], ['/feedback', 'feedback'], ['/contribute', 'upload-out'], ['/privacy', 'privacy'], ['/terms', 'terms'], ['/delete-account', 'delete-out'], ['/paper/' + obj, 'paper-out'], ['/paper/' + desc, 'paper-desc'], ['/paper/' + skill, 'paper-skill'], ['/no-such-page', 'notfound']]) await pair(p, name);
await as('sample');
for (const [p, name] of [['/', 'in-home'], ['/dashboard', 'in-dashboard'], ['/mistakes', 'in-mistakes'], ['/attempts', 'in-tests'], [`/attempts/attempt/${U('b', 1)}`, 'in-answers'], [`/attempts/revision/${U('c', 4)}`, 'in-answers-rev'], ['/paper/' + obj, 'in-paper'], [`/paper/${obj}/practice`, 'in-test-start'], ['/topic-tests/ccs-rules', 'in-topic-start'], ['/revision/test?mode=mistakes&count=20', 'in-rev-start'], ['/custom-test/start?c=TW-01:10,TW-02:10&t=20&n=Sample', 'in-mock-start'], [`/resume/attempt/${U('f', 1)}`, 'in-resume'], [`/paper/${desc}/answers`, 'in-model-answers'], [`/paper/${obj}/view`, 'in-pdf'], [`/paper/${ansp}/answer-paper`, 'in-answer-pdf'], ['/concepts?q=casual%20leave', 'in-topics-search'], ['/discuss', 'in-discuss'], ['/discuss?s=pay', 'in-discuss-search'], [`/discuss/${U('8', 1)}`, 'in-thread'], [`/discuss/${U('8', 2)}`, 'in-thread2'], [`/discuss/new?q=${U('9', 8)}`, 'in-new-thread'], ['/contribute', 'in-upload'], ['/feedback', 'in-feedback'], ['/delete-account', 'in-delete']]) await pair(p, name);
await as('new'); for (const [p, name] of [['/dashboard', 'new-dashboard'], ['/mistakes', 'new-mistakes'], ['/attempts', 'new-tests']]) await pair(p, name);
await as('admin'); for (const [p, name] of [['/admin', 'ad-admin'], ['/plans', 'ad-plans'], ['/about', 'ad-about'], ['/contact', 'ad-contact'], ['/refunds', 'ad-refunds']]) await pair(p, name);

// Things that open: the menu on phones, a vacancy, filters, the mock test builder, a goal, an answer
const press = async (s, txt, k = 0) => { const r = await js(`const e=[...document.querySelectorAll(${JSON.stringify(s)})].filter(x=>x.getBoundingClientRect().width&&(${JSON.stringify(txt ?? '')}===''||x.innerText.trim().startsWith(${JSON.stringify(txt ?? '')})||(x.getAttribute('aria-label')||'').startsWith(${JSON.stringify(txt ?? '')})))[${k}]; if(!e) return false; e.scrollIntoView({block:'center'}); e.click(); return true`); ok(r === true, `press ${s} ${txt ?? ''}`, r); await sleep(450); };
const both = async (p, name, steps) => { const got = []; for (const b of [OLD, NEW]) { await go(p, b); await steps(); await sleep(500); got.push(await js(LOOK)); } same(...got, name); await look(name); await shot(name, false); };
await as(null);
await both('/vacancies', 'open-vacancy', async () => press('.nl-row', undefined, 2));
if (W < 900) { await both('/', 'open-papers-tab', async () => press('.hl-tabs button', undefined, 1)); await both('/papers', 'open-more', async () => press('.nl-more')); }
if (W < 700) await both('/', 'open-menu', async () => press('nav button', 'More'));
await as('sample');
await both('/custom-test', 'open-builder', async () => press('main button.card', undefined, 1));
await both('/dashboard', 'open-goal', async () => press('main button', 'Change'));
await both('/mistakes', 'open-mistake', async () => press('.st-ques', undefined, 1));
await both('/dashboard', 'open-daily', async () => { await js(`[...document.querySelectorAll('button.nl-row')].find(e=>/Question of the day/.test(e.innerText)).click()`); await sleep(500); await press('.st-pick', undefined, 1); });

// A test taken from start to finish, the same way on both; what is asked of the database must be the same too.
const calls = async () => (await (await fetch(MOCK + '/__calls')).json()).map(([f, b]) => f + ' ' + b.replace(/"(elapsed_seconds|seconds_left)":\d+/g, '"$1":0')); const clock = () => js(`return document.querySelector('[role=timer]')?.innerText.trim()`); const sec = (t) => { const [m, s] = (t ?? '0:0').split(':').map(Number); return m * 60 + s; };
for (const [p, name, start] of [[`/paper/${obj}/practice`, 'exam', 'Start exam'], ['/topic-tests/ccs-rules', 'practice', 'Start practice'], ['/revision/test?mode=mistakes&count=20', 'revexam', 'Start exam'], ['/custom-test/start?c=TW-01:10&t=20&n=Sample', 'mockexam', 'Start exam']]) {
  const looks = {}, asked = [], times = [];
  for (const b of [OLD, NEW]) {
    await calls(); const L_ = async (k) => { await sleep(350); (looks[k] ??= []).push(await js(LOOK)); if (b === NEW) { await look(`t-${name}-${k}`); await shot(`t-${name}-${k}`, false); } };
    await go(p, b); await press('button', start); await sleep(900); await L_('1-open');
    if (start === 'Start exam') { const a = await clock(); await sleep(3100); times.push(sec(a) - sec(await clock())); }
    await press('label.opt', undefined, 1); await sleep(600); await L_('2-picked');
    const nxt = async () => press('button', await js(`return ['Save & next','Next','Save and next'].find(t=>[...document.querySelectorAll('button')].some(e=>e.getBoundingClientRect().width&&e.innerText.trim().startsWith(t)))`));
    await nxt(); await press('label.opt', undefined, 0); await sleep(500); await nxt(); if (start === 'Start exam') await js(`const e=[...document.querySelectorAll('button')].find(e=>e.getBoundingClientRect().width&&/^(Mark|☆|Review)/i.test(e.innerText.trim())); e?.click()`); await L_('3-third');
    if (W < 1024) { await press('button', 'All questions'); await L_('4-list'); await press('button', 'Close the question list'); }
    await press('button', 'Pause the test'); await sleep(500); await L_('5-paused'); if (start === 'Start exam') { const a = await clock(); await sleep(2100); ok((await clock()) === a, `${name} clock stands still on pause`, [a, await clock()]); }
    await press('button', 'Resume'); await press('button', start === 'Start exam' ? 'Submit' : 'Finish'); await L_('6-confirm');
    await js(`const l=[...document.querySelectorAll('main button')].filter(e=>e.getBoundingClientRect().width&&/submit|finish/i.test(e.innerText)); (l.find(e=>e.closest('.border-brand-line'))??l.at(-1))?.click()`); await sleep(1200); await settle(); await L_('7-result'); if (b === NEW) await shot(`t-${name}-result`); ok(/Answers and rule positions/.test(await js('return document.body.innerText')), `${name} reaches the result`, (await js('return document.body.innerText'))?.slice(0, 300)); asked.push(await calls());
  }
  for (const k of Object.keys(looks)) same(looks[k][0].map((r) => (/^\d\d:\d\d$/.test(r[5]) ? [...r.slice(0, 5), 'clock', ...r.slice(6)] : r)), looks[k][1].map((r) => (/^\d\d:\d\d$/.test(r[5]) ? [...r.slice(0, 5), 'clock', ...r.slice(6)] : r)), `test ${name} ${k}`);
  ok(JSON.stringify(asked[0]) === JSON.stringify(asked[1]) && asked[1].length >= 4, `${name} saves and marks the same`, asked); console.log('test', name, 'clock moved', times.join(), 'in 3.1 s; asked:', asked[1].map((x) => x.split(' ')[0]).join()); if (times.length) ok(times.every((t) => t >= 3 && t <= 4), `${name} clock`, times);
}
console.log('SQUARE'); for (const [k, v] of squares) console.log('  ', k, '|', v.join()); console.log('SHADOW CUT', [...cutShadow].join('\n   '));
const nu = [...new Set(errors.new)].map((e) => e.replace(/localhost:3100/g, 'localhost:3101')).filter((e) => !errors.old.includes(e)); console.log('errors on the live version too', [...new Set(errors.old)].length, [...new Set(errors.old)].slice(0, 5)); ok(nu.length === 0, 'no new console errors', nu.slice(0, 5));
console.log(`${SHARD}: ${seen} pages, ${n} checks, ${bad} failed`);
ws.close(); chrome.kill(); process.exit(0);
