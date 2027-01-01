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



const REAL = 'https://sksypwrdjlosmzwjmfwk.supabase.co', KEY = 'sb_publishable_JqWt-Cx0w9BGxTH-IhgLuw_7yOdqE6f';
const api = async (p, o = {}) => (await fetch(REAL + '/rest/v1/' + p, { ...o, headers: { apikey: KEY, 'content-type': 'application/json' } })).json();
// Own count of the papers, straight from the public list, by plain patterns.
const PAPERS = []; for (let f = 0; ; f += 1000) { const l = await api(`papers?select=code,post,title,organisations(name)&status=eq.published&code=not.like.RD-MCQ-CH*&order=code&offset=${f}&limit=1000`); PAPERS.push(...l); if (l.length < 1000) break; }
const papersWith = (re) => PAPERS.filter((p) => re.test([p.organisations?.name, p.post, p.title].join(' | '))).length;
const num = (s) => Number(String(s ?? '').replace(/\D/g, ''));
const look = () => js(`const R={}; for(const a of document.querySelectorAll('.fs-kinds a')){const b=a.querySelector('b'); if(b) R[a.innerText.replace(b.innerText,'').trim()]=Number(b.innerText.replace(/\\D/g,''));} return {kinds:R,heads:[...document.querySelectorAll('.fs-head h2')].map(e=>e.innerText.replace(/\\s+/g,' ')),hits:document.querySelectorAll('.fs-hit').length,marks:document.querySelectorAll('.fs-hit mark').length,nomark:[...document.querySelectorAll('.fs-hit')].filter(e=>!e.querySelector('mark')&&!/found in the model answer/.test(e.innerText)).map(e=>e.innerText.slice(0,300)),papers:document.querySelectorAll('.fs-part[aria-labelledby=f-papers] a[href^="/paper/"]').length,msg:[...document.querySelectorAll('main p')].map(e=>e.innerText).filter(t=>/^(No question|Nothing|Part of)/.test(t))}`);
const s = async (q, extra = '') => { const t0 = Date.now(); await go('/search?q=' + encodeURIComponent(q) + extra); const v = await look(); console.log(SHARD, 'SEARCH', q, extra, JSON.stringify(v.kinds), v.heads.join(' | '), 'marks', v.marks, v.msg.join(' '), Date.now() - t0 + 'ms'); await fits('search ' + q); ok(!v.msg.some((m) => /^Part of/.test(m)), q + ' read all', v.msg); return v; };
const till = async (re) => { for (let i = 0; i < 60 && !re.test(await path()); i++) await sleep(250); await settle(); };
const { searchList, searchText } = await import('../../src/lib/searchWords.ts');
const extra = (q, re) => searchList(PAPERS, (p) => searchText(p.organisations?.name ?? '', p.post ?? '', p.title ?? ''), q).found.filter((p) => !re.test([p.organisations?.name, p.post, p.title].join(' | '))).map((p) => p.post);
const near = (a, b) => Math.abs(a - b) <= Math.max(3, b * 0.02);

await as(null); await go('/');
ok((await js(`return document.documentElement.classList.contains('dark')`)) === Boolean(NIGHT), 'day or night');
const icon = await js(`const e=document.querySelector('.head-find');const b=e.getBoundingClientRect();const h=e.closest('header').getBoundingClientRect();return {w:b.width,h:b.height,right:b.right,wide:innerWidth,lab:e.getAttribute('aria-label'),head:h.height}`); ok(icon.w >= 34 && icon.right < W, 'icon in the top bar', icon); await fits('home'); await shot('home', false);
await press('Search RuleDesk', 800); ok((await path()) === '/search', 'icon opens the search', await path()); ok(await js(`return document.activeElement?.name==='q'||document.activeElement?.getAttribute('name')`) !== false, 'box ready to type'); await has(['Search RuleDesk', 'Stenographer', 'Casual leave'], 'empty search'); await fits('empty'); await shot('empty', false);
await js(`const i=document.querySelector('.fl-s input[name=q]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,'disability');i.dispatchEvent(new Event('input',{bubbles:true}));i.form.requestSubmit()`); await till(/^\/search\?q=disability/); ok(/^\/search\?q=disability/.test(await path()), 'typing and Enter', await path());
let v = await look(); ok(near(v.kinds.Questions, 259), 'disability 259 questions', v); ok(v.hits >= 6 && v.nomark.length === 0, 'every question marked', v.nomark); await shot('disability');
await press('See all ' + v.kinds.Questions.toLocaleString('en-IN'), 300); await till(/in=questions/); ok(/in=questions/.test(await path()), 'see all', await path()); v = await look(); ok(v.hits === 20, '20 a page', v.hits); await shot('disability-all');
{ // every page of it, no question twice, none missing, each with the word
  const n = v.kinds.Questions, ids = new Set(); let none = []; for (let p = 1; p <= Math.ceil(n / 20); p++) { if (p > 1) await go(`/search?q=disability&in=questions&page=${p}`); const l = await js(`return [...document.querySelectorAll('.fs-hit')].map(e=>[e.innerText.slice(0,160)+e.querySelector('.st-src a').getAttribute('href')+e.querySelector('.st-src a').innerText,/disabilit(y|ies)/i.test(e.textContent)])`); l.forEach(([k, w]) => { ids.add(k); if (!w) none.push(k); }); if (SHARD !== 'laptop' && p === 3) break; }
  if (SHARD === 'laptop') { ok(ids.size >= n - 3, 'all pages hold all questions', [ids.size, n]); console.log('disability: pages hold', ids.size, 'of', n); } ok(none.length === 0, 'each has the word', none.slice(0, 3)); }
v = await s('NIT'); const nit = papersWith(/national institute of technology|\bNIT\b|MANIT|SVNIT/i); console.log(SHARD, 'own count NIT', nit); ok(v.kinds['Question papers'] === nit, 'NIT papers', [v.kinds, nit]); ok(near(v.kinds.Questions, 225), 'NIT questions', v.kinds); ok(/^Question papers/.test(v.heads[0]), 'papers first', v.heads); await shot('NIT');
ok(!/NITTTR|Teachers Training/.test(await text()), 'no NITTTR');
await press('See all ' + nit, 300); await till(/in=papers/); ok(/in=papers/.test(await path()), 'all NIT papers', await path()); await shot('NIT-papers'); const pg = await js(`return [...document.querySelectorAll('.pg a')].map(a=>a.innerText+' '+a.getAttribute('href')).join(' ; ')`); console.log(SHARD, 'pager', pg);
await go('/papers?q=NIT'); { const t = await text(); ok(t.includes(String(nit)), 'papers page agrees', t.slice(0, 500)); await shot('papers-NIT', false); }
const POSTS = [['Stenographer', /stenographer|\bsteno\b/i], ['Junior Assistant', /junior assistants?\b/i], ['Junior Technical Superintendent', /junior technical superintendent|\bJTS\b/i], ['IIT', /indian institute of technology|\bIIT\b/i], ['AIIMS', /all india institute of medical|\bAIIMS\b/i], ['SSC CGL', /SSC.*CGL|CGL.*SSC|combined graduate level/i], ['Section Officer', /section officer|\bA?SO\b/i], ['Deputy Registrar', /deputy registrar/i]];
for (const [q, re] of POSTS) { v = await s(q); const own = papersWith(re); console.log(SHARD, 'own count', q, own); if (SHARD === 'laptop') console.log('beside it', q, JSON.stringify(extra(q, re))); ok((v.kinds['Question papers'] ?? 0) === own, q + ' papers', [v.kinds, own]); if (['Stenographer', 'Junior Assistant'].includes(q)) await shot(q.replace(/ /g, '-')); if (SHARD === 'small' && q === 'IIT') break; }
if (['laptop', 'nightphone', 'phone'].includes(SHARD)) {
  for (const [q, n] of [['casual leave', 223], ['GFR', 1739], ['pension', 1210], ['FR 56', 111], ['government', 5708], ['Article 21A', 60]]) { v = await s(q); ok(near(v.kinds.Questions, n), q + ' questions', [v.kinds.Questions, n]); ok(v.nomark.length === 0, q + ' marked', v.nomark); }
  await shot('last');
  for (const q of ['the', 'a', 'stenog', 'jun', 'JTS', 'jts 2023', 'RD-204', 'NIT question papers', '2024', 'విద్య', 'आरक्षण', "children's education", 'c++ & "quotes" <b>', '%', '()|&!', 'x'.repeat(90)]) v = await s(q);
  v = await s('zzqqxx'); ok(v.msg.some((m) => /^Nothing found/.test(m)), 'nothing found', v); await shot('nothing', false);
  v = await s('stenog'); await shot('loose');
  v = await s('noting', '&in=written'); await shot('written'); v = await s('casual leave', '&in=tests'); await shot('tests'); v = await s('assistant', '&in=vacancies'); await shot('vacancies'); v = await s('NIT', '&in=papers&page=99'); v = await s('NIT', '&in=nonsense');
}
await go('/concepts?q=FR%2056'); ok(/^\/search\?q=FR(%20|\+)56&in=questions/.test(await path()), 'old concept search goes here', await path());
await go('/concepts'); await fits('concepts'); await shot('concepts', false); await js(`const i=document.querySelector('form[action="/search"] input[name=q]');i.value='GFR 2017';i.form.requestSubmit()`); await till(/^\/search\?.*GFR/); ok(/^\/search\?/.test(await path()) && /GFR/.test(await path()), 'concepts box', await path());
await go('/vacancies?q=NIT'); await fits('vacancies'); await shot('vacancies-page', false); await go('/papers'); await fits('papers'); await go('/no-such-page-here'); await has(['Search'], 'lost page'); await shot('lost', false);
await go('/'); await js(`const i=document.querySelector('main form[action="/search"] input[name=q]');i.value='Junior Assistant';i.form.requestSubmit()`); await till(/^\/search\?q=Junior/); ok(/^\/search\?q=Junior(\+|%20)Assistant/.test(await path()), 'home box', await path());
await go('/'); { const b = await js(`return [...document.querySelectorAll('main a[href^="/papers?q="]')].map(a=>[a.getAttribute('href'),a.innerText.replace(/\\s+/g,' ')])`); console.log(SHARD, 'home boxes', JSON.stringify(b)); await shot('home-full'); }
await as('sample'); v = await s('disability'); ok(near(v.kinds.Questions, 259) && v.hits >= 6, 'signed in', v.kinds); await shot('signed-in', false); await js(`document.querySelectorAll('.fs-why').forEach(d=>d.open=true)`); await shot('open-all'); { const h = await js(`return document.querySelector('.st-src a').getAttribute('href')`); await go(h); ok((await path()).startsWith('/paper/') && !/not found/i.test(await text()), 'question opens its paper', h); }
const er = errors.filter((e) => !/404/.test(e)); ok(er.length === 0, 'no console errors', er.slice(0, 5));
console.log(`${SHARD}: ${n} checks, ${bad} failed, finished`); ws.close(); chrome.kill(); process.exit(0);
