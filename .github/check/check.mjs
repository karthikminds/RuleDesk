import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { session } from './mock.mjs';
const SHARD = process.env.SHARD, SIZES = { laptop: [1366, 768], narrow: [1100, 800], tablet: [820, 1100], phone: [390, 844], small: [320, 640], nightphone: [360, 740, 1] };
const [W, H, NIGHT] = SIZES[SHARD], BASE = 'http://localhost:3100', OUT = 'out/', PHONE = W < 1024;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), PORT = 9300 + 10 * Object.keys(SIZES).indexOf(SHARD);
let chrome, ws;
for (let t = 0; t < 3 && !ws; t++) { chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', `--remote-debugging-port=${PORT + t}`, `--user-data-dir=/tmp/cdp-${SHARD}-${t}`, 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT + t}/json`)).json(); const u = l.find((x) => x.type === 'page')?.webSocketDebuggerUrl; if (u) ws = new WebSocket(u); else await sleep(250); } catch { await sleep(250); } } }
await new Promise((r) => { ws.onopen = r; });
let id = 0, here = '', who = null; const wait = new Map(), errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d.result ?? d); wait.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(here + ' ' + (d.params.exceptionDetails.exception?.description?.slice(0, 300) ?? d.params.exceptionDetails.text));
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(here + ' ' + d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)); };
const cmd = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (e) => { const r = await cmd('Runtime.evaluate', { expression: `(async()=>{${e}})()`, awaitPromise: true, returnByValue: true }); return r.result?.value ?? r.exceptionDetails?.exception?.description; };
await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Network.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: NIGHT ? `localStorage.setItem('theme','dark')` : `localStorage.removeItem('theme')` });
const as = async (w) => { who = w; await cmd('Network.clearBrowserCookies'); if (w) await cmd('Network.setCookie', { name: 'sb-localhost-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(session(w))).toString('base64url'), url: BASE }); };
const settle = async () => { let was = '', same = 0; for (let i = 0; i < 120 && same < 3; i++) { await sleep(180); const now = await js(`return document.readyState+document.body.innerText.length+'/'+document.querySelectorAll('*').length+(document.querySelector('.animate-pulse')?Math.random():'')`); same = now === was ? same + 1 : 0; was = now; } };
const go = async (p) => { here = `${who ?? 'out'} ${p}`; await cmd('Page.navigate', { url: BASE + p }); await sleep(250); await settle(); };
const shot = async (n, full = true) => { const h = full ? await js('return document.documentElement.scrollHeight') : H; const r = await cmd('Page.captureScreenshot', { format: 'png', ...(full ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: Math.min(h, 2600), scale: 1 } } : {}) }); fs.writeFileSync(`${OUT}${SHARD}-${n}.png`, Buffer.from(r.data, 'base64')); };
let bad = 0, n = 0; const ok = (c, m, v) => { n++; if (!c) { bad++; console.log(SHARD, 'FAIL', m, (JSON.stringify(v ?? '') ?? '').slice(0, 900)); } };
const text = () => js('return document.body.innerText.replace(/\\s+/g," ")'), path = () => js('return location.pathname+location.search');
const press = async (t, ms = 350, at = -1) => { const r = await js(`const a=[...document.querySelectorAll('button,a,label')].filter(e=>e.getBoundingClientRect().width&&getComputedStyle(e).visibility!=='hidden'&&(e.innerText.trim()===${JSON.stringify(t)}||e.getAttribute('aria-label')===${JSON.stringify(t)}));const e=a.at(${at});if(!e)return 'no';e.click();return 'yes'`); ok(r === 'yes', `press ${t}`, r + ' at ' + here); await sleep(ms); await settle(); };
const has = async (list, name) => { const t = await text(); for (const w of list) ok(t.includes(w), `${name}: "${w}"`, t.slice(0, 1200)); return t; };
const hasnt = async (list, name) => { const t = await text(); for (const w of list) ok(!t.includes(w), `${name}: no "${w}"`, t.slice(0, 900)); };
const fits = async (name) => ok((await js('return document.documentElement.scrollWidth-innerWidth')) <= 0, `${name} fits`, await js('return document.documentElement.scrollWidth'));
const links = () => js(`return document.documentElement.innerHTML.includes('/daily-quiz')`);
const answer = async (letters) => { for (let i = 0; i < letters.length; i++) { await js(`const l=[...document.querySelectorAll('label.opt')]; l[${'ABCD'.indexOf(letters[i])}].click()`); await sleep(60); if (i < letters.length - 1) await js(`[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().width&&/^(Save & next|Next)$/.test(e.innerText.trim())).at(-1).click()`); await sleep(60); } };
const wa = () => js(`return [...document.querySelectorAll('a[href^="https://wa.me/"]')].filter(e=>e.innerText.trim()==='Share my score').map(e=>new URL(e.href).searchParams.get('text'))`);
const board = () => js(`return [...document.querySelectorAll('section[aria-labelledby=top10] ol li')].map(l=>l.innerText.replace(/\\s+/g,' '))`);


const band = () => js(`const e=document.querySelector('.dq'); if(!e) return null; const l=e.querySelector('.dq-t p').innerText; const R=(x)=>x.getBoundingClientRect(); const lists=[...document.querySelectorAll('.hl-box')].filter(x=>R(x).width); const cut=[...e.querySelectorAll('h2,p,dt,dd,.btn')].filter(x=>x.scrollWidth>x.clientWidth+1||R(x).right>R(e).right-8||R(x).left<R(e).left+8).map(x=>x.innerText);
  return {date:e.querySelector('em')?.innerText??null,line:l,facts:[...e.querySelectorAll('dl > div')].map(d=>d.querySelector('dd').innerText.replace(/\\s+/g,'')+' '+d.querySelector('dt').innerText),btns:[...e.querySelectorAll('.btn')].map(b=>b.innerText+' > '+b.getAttribute('href')),h:Math.round(R(e).height),bh:[...e.querySelectorAll('.btn')].map(b=>Math.round(R(b).height)),left:Math.round(R(e).left-R(lists[0]).left),right:Math.round(R(e).right-R(lists.at(-1)).right),gap:Math.round(R(e).top-R(lists.at(-1)).bottom),next:document.querySelector('.hl').nextElementSibling?.classList.contains('dq-w'),cut}`);
const DAY = (() => { const d = new Date(Date.now() + 5.5 * 36e5); return `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]}`; })();
const DEF = ['30 questions', '20 minutes', 'Top10 every day'], PLAIN = 'New office rules questions every day, the ones exams ask most.';
const want = async (name, w) => { const b = await band(); if (!b) { ok(false, name + ' band', b); return {}; }
  ok(b.line.replace(/\s+/g, ' ') === w.line || (w.line instanceof RegExp && w.line.test(b.line)), name + ' line', b.line); ok(b.facts.join() === (w.facts ?? DEF).join() || w.facts === null, name + ' facts', b.facts); ok(b.btns.join(' | ').match(w.btns)?.index === 0, name + ' buttons', b.btns); ok(b.date === (w.date === undefined ? DAY : w.date), name + ' date', b.date);
  ok(b.next === true && b.gap >= 10 && b.gap <= 30 && b.left === 0 && b.right === 0, name + ' place', b); ok(b.cut.length === 0, name + ' nothing cut', b.cut); ok(b.bh.every((x) => x >= (W >= 900 && W < 1280 ? 38 : 43)), name + ' buttons tall enough', b.bh); await fits(name);
  const wait = await js(`const d=document.createElement('div');d.className='dq-wait';document.querySelector('.dq-w').append(d);const h=d.offsetHeight;d.remove();return h`); ok(Math.abs(wait - b.h) <= 2 || W === 320 || ['not read', 'running', 'practice left open'].includes(name), name + ' waiting room as tall', [wait, b.h]); if (name === 'visitor') console.log(SHARD, JSON.stringify(b)); return b; };
const once = async (name, n = 1) => { const v = await js(`return [document.querySelectorAll('.dq').length,[...document.querySelectorAll('main a')].filter(a=>/daily.quiz/i.test(a.innerText+a.getAttribute('href'))&&!a.closest('.dq')).length,document.querySelectorAll('.hm-more a').length,[...document.querySelectorAll('main h2')].map(e=>e.innerText.replace(/\\s+/g,' ')).join('|')]`); ok(v[0] === n && v[1] === 0 && /More on RuleDesk$/.test(v[3]) && /Question of the day/.test(v[3]), name + ' quiz only once', v); return v; };
const mode = (v) => fetch(`http://localhost:4100/__quiz?sh=${SHARD}&v=${v}`);

await as(null); await go('/'); await want('visitor', { line: PLAIN, btns: /Log in to start > \/login\?next=%2Fdaily-quiz%2Fstart%3Fset%3D\d+ \| All quizzes > \/daily-quiz$/ }); console.log(SHARD, JSON.stringify(await once('visitor'))); await shot('visitor'); await shot('visitor-first', false);
if (!NIGHT) ok((await js(`return document.documentElement.classList.contains('dark')`)) === false, 'day mode'); else ok((await js(`return document.documentElement.classList.contains('dark')`)) === true, 'night mode');
await press('Log in to start', 700); ok(/^\/login\?next=%2Fdaily-quiz%2Fstart%3Fset%3D\d+$/.test(await path()), 'goes to login', await path()); await go('/'); await press('All quizzes', 700); ok((await path()) === '/daily-quiz', 'opens the quiz page', await path()); await has(['30 new office rules questions every day'], 'quiz page');
await as('new'); await go('/'); ok((await band()) == null, 'hidden: no band'); await once('hidden', 0); await fits('hidden'); if (SHARD === 'phone') await shot('hidden');

await as('admin'); await go('/'); await want('streak 0', { line: PLAIN, btns: /Start today's quiz > \/daily-quiz\/start\?set=1 \| All quizzes/ });
await press("Start today's quiz", 700); await press('Start practice', 700); await answer('A'); await press('Pause the test', 1500); await go('/'); await want('practice left open', { line: "You have not handed in today's quiz yet.", btns: /Carry on > \/resume\/attempt\/[\w-]+ \| All quizzes/ }); await shot('open', false); await press('Carry on', 900); ok(/^\/resume\/attempt\//.test(await path()), 'carry on practice', await path());

await as('sample'); await go('/'); await want('streak', { line: "2 days in a row. Take today's quiz to keep it going.", btns: /Start today's quiz > \/daily-quiz\/start\?set=12 \| All quizzes/ }); await once('student'); await shot('student');
for (const m of ['off', 'notready']) { await mode(m); await go('/'); ok((await band()) == null, m + ': no band'); await once(m, 0); await fits(m); }
await mode('fail'); await go('/'); { const b = await want('not read', { line: PLAIN, facts: ['30 questions', 'Top10 every day'], btns: /Open today's quiz > \/daily-quiz$/, date: null }); await shot('fail', false); } await mode('on');
await go('/'); await press("Start today's quiz", 700); ok((await path()) === '/daily-quiz/start?set=12', 'start page', await path()); await press('Start exam', 700); await answer('AB'); await sleep(3000); await go('/'); await want('running', { line: /^Your quiz is still running\. 19m \d\ds left\.$/, btns: /Carry on > \/resume\/attempt\/[\w-]+ \| All quizzes/ }); await shot('running');
await press('Carry on', 900); ok(/^\/resume\/attempt\//.test(await path()), 'carry on', await path()); await answer('CDABCD'); await press(PHONE ? 'Submit' : 'Submit test'); await press('Submit test', 900, 0); let t = await has(['Result', '3 days in a row'], 'result'); const score = /(\d+)\/30/.exec(t)?.[1];
await go('/'); await want('done', { line: "Done for today. Tomorrow's questions open at midnight.", facts: [`${score}/30 right`, '12m34s time taken', '3days in a row'], btns: /See the answers > \/attempts\/attempt\/[\w-]+ \| Today's top 10 > \/daily-quiz$/ }); await once('done'); await shot('done');
await press('See the answers', 800); await has([`${score} of 30 right`], 'answers'); await go('/'); await press("Today's top 10", 700); await has(["Today's top 10", '13 students so far', `${score} of 30 right`], 'top 10');
await go('/dashboard'); await has(["Today's Daily quiz"], 'dashboard');
// keyboard, and nothing else on Home moved a pixel sideways
await go('/'); await js(`document.querySelector('.dq h2 a').focus()`); await shot('focus', false);
const er = errors.filter((e) => !/404/.test(e)); ok(er.length === 0, 'no console errors', er.slice(0, 5));
console.log(`${SHARD}: ${n} checks, ${bad} failed, finished`); ws.close(); chrome.kill(); process.exit(0);
