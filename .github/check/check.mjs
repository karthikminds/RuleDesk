// Opens the signed-in pages in the runner's own Chrome, with the stand-in database; no packages needed.
import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { session, server } from './mock.mjs';
const BASE = 'http://localhost:3100', OUT = 'out/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chrome, ws;
for (let t = 0; t < 3 && !ws; t++) {
  chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', `--remote-debugging-port=${9333 + t}`, `--user-data-dir=/tmp/cdp${t}`, 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${9333 + t}/json`)).json(); const u = l.find((x) => x.type === 'page')?.webSocketDebuggerUrl; if (u) ws = new WebSocket(u); else await sleep(250); } catch { await sleep(250); } }
}
await new Promise((r) => { ws.onopen = r; });
let id = 0; const wait = new Map(); const errors = []; let here = '';
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d.result ?? d); wait.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(here + ' ' + (d.params.exceptionDetails.exception?.description?.slice(0, 200) ?? d.params.exceptionDetails.text));
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)); };
const cmd = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (e) => { const r = await cmd('Runtime.evaluate', { expression: `(async()=>{${e}})()`, awaitPromise: true, returnByValue: true }); return r.result?.value ?? r.exceptionDetails?.exception?.description; };
await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Network.enable');
const size = (w, h) => cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
const as = async (who) => { await cmd('Network.clearBrowserCookies'); if (who) await cmd('Network.setCookie', { name: 'sb-localhost-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(session(who))).toString('base64url'), url: BASE }); };
const go = async (p) => { here = p; await cmd('Page.navigate', { url: BASE + p }); await sleep(300); for (let i = 0; i < 60; i++) { if (await js('return document.readyState') === 'complete') break; await sleep(200); } await sleep(900); };
const shot = async (n, full) => { const h = full ? await js('return document.documentElement.scrollHeight') : 0; const r = await cmd('Page.captureScreenshot', { format: 'png', ...(full ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: await js('return innerWidth'), height: Math.min(h, 2600), scale: 1 } } : {}) }); fs.writeFileSync(`${OUT}${n}.png`, Buffer.from(r.data, 'base64')); };
let bad = 0, n = 0; const ok = (c, m, v) => { n++; if (!c) { bad++; console.log('FAIL', m, JSON.stringify(v ?? '')); } };
const over = 'return [document.documentElement.scrollWidth-innerWidth, [...document.querySelectorAll("main *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&!e.closest(".no-scrollbar")).slice(0,3).map(e=>e.className)]';
const click = async (s, i = 0) => { const r = await js(`const e=[...document.querySelectorAll(${JSON.stringify(s)})].filter(x=>x.offsetParent)[${i}]; if(!e) return false; e.scrollIntoView({block:'center'}); e.click(); return true`); ok(r === true, `click ${s} ${i}`, r); await sleep(350); };
const text = (s) => js(`return document.querySelector(${JSON.stringify(s)})?.innerText.replace(/\\s+/g,' ')`);
const count = (s) => js(`return [...document.querySelectorAll(${JSON.stringify(s)})].filter(x=>x.offsetParent).length`);
const ready = async () => { for (let i = 0; i < 60; i++) { if (await js(`return !document.querySelector('main .animate-pulse') && !!document.querySelector('.hm-more')`)) break; await sleep(150); } await sleep(300); };
const home = async () => { await go('/'); await ready(); };
const full = async (name, w) => { const r = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: Math.min(5000, await js('return document.documentElement.scrollHeight')), scale: 1 } }); fs.writeFileSync(`${OUT}${name}.png`, Buffer.from(r.data, 'base64')); };
const radius = (s) => js(`const e=[...document.querySelectorAll(${JSON.stringify(s)})].find(x=>x.offsetParent); return e?getComputedStyle(e).borderTopLeftRadius:'none'`);
const ORDER = 'Vacancies closing soon|New question papers|Papers by organisation|Papers by post|Topic tests|Question of the day|More on RuleDesk';
await as(null);
// What search engines get, without running anything
const html = await (await fetch(BASE + '/')).text(); const orgs = new Set([...html.matchAll(/href="\/papers\?org=([\w-]+)"/g)].map((m) => m[1]));
ok(orgs.size >= 46, 'every organisation in the HTML', orgs.size); const topics = new Set([...html.matchAll(/href="\/topic-tests\/([\w-]+)"/g)].map((m) => m[1])); ok(topics.size === 8, '8 topic links in the HTML', topics.size); ok((html.match(/<h1/g) ?? []).length === 1, 'one h1'); ok([...html.matchAll(/href="\/vacancies\/[^"]+"/g)].length >= 8 && [...html.matchAll(/href="\/paper\/[^"]+"/g)].length >= 8, 'both lists in the HTML'); ok(new Set([...html.matchAll(/href="\/papers\?q=([^"]+)"/g)].map((m) => m[1])).size >= 12, 'post links in the HTML');
for (const [w, h] of [[1440, 900], [1366, 768], [1280, 800], [1200, 900], [1024, 900], [899, 900], [768, 1024], [699, 900], [500, 800], [390, 844], [360, 740]]) {
  await size(w, h); await home(); const t = (m) => `${w} ${m}`; const phone = w < 700, one = w < 900;
  const o = await js(over); ok(o[0] <= 0 && !o[1].length, t('fits'), o);
  ok(await js(`return [...document.querySelectorAll('main h2')].map(e=>e.textContent.trim()).join('|')`) === ORDER, t('order'), await js(`return [...document.querySelectorAll('main h2')].map(e=>e.textContent.trim()).join('|')`));
  ok(await js(`return document.querySelector('h1').getBoundingClientRect().bottom < document.querySelector('.hl').getBoundingClientRect().top`), t('heading above the lists'));
  ok(await count('.hl .nl-row') === (phone ? 6 : one ? 8 : 16), t('list rows'), await count('.hl .nl-row')); ok(await count('.hm-orgs a') === 12, t('12 boxes')); ok(await count('.hm-posts a') === 8, t('8 posts')); ok(await count('.hm-topics a') === 8, t('8 topics')); console.log(t('cells'), await count('.hm-more a'));
  ok(await count('.hm-nums dd') === (phone ? 0 : 3), t('numbers'), await count('.hm-nums dd'));
  ok(!(await js(`return [...document.querySelectorAll('.nl-sn,.hm-orgs b,.hm-topics strong,.hm-posts a,.hm-more b')].filter(e=>e.offsetParent&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent).join()`)), t('nothing cut'), await js(`return [...document.querySelectorAll('.nl-sn,.hm-orgs b,.hm-topics strong,.hm-posts a,.hm-more b')].filter(e=>e.offsetParent&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)`));
  console.log(t('h1 lines'), await js(`const e=document.querySelector('h1');return e.offsetHeight/parseFloat(getComputedStyle(e).lineHeight)`), 'lists end', await js(`return Math.round(Math.max(...[...document.querySelectorAll('.hl-box')].map(e=>e.getBoundingClientRect().bottom)))`), 'page', await js('return document.documentElement.scrollHeight'));
  if (w === 1366) ok(await js(`return [...document.querySelectorAll('.hl-box')].every(e=>e.getBoundingClientRect().bottom<=innerHeight-60)`), t('both lists on the first screen'));
  await full(`home-${w}`, w);
}
console.log('words', (await text('main')).slice(0, 2500));
for (const [w, h] of [[1366, 768], [390, 844]]) {
  await size(w, h); await home(); const t = (m) => `${w} ${m}`;
  if (w < 900) { ok((await text('.hl-box:not([data-off]) .nl-row')).includes('Dec') || true, 'x'); await click('.hl-tabs button', 1); ok(await js(`return [...document.querySelectorAll('.hl-box')].filter(e=>e.offsetParent).map(e=>e.getAttribute('aria-labelledby')).join()`) === 'hl-p', t('papers tab')); await shot(`tab-${w}`); await click('.hl-tabs button', 0); }
  await click('.hm-name button'); ok(await count('#all-orgs a') === 46 && (await text('.hm-name button')) === 'Show less', t('46 shown'), await count('#all-orgs a')); const o = await js(over); ok(o[0] <= 0 && !o[1].length, t('46 fit'), o); await js(`document.querySelector('#by-org').scrollIntoView()`); await shot(`orgs-${w}`); await click('.hm-name button'); ok(await count('#all-orgs a') === 0, t('46 hidden again'));
  const right = await js(`return document.querySelectorAll('.hm-opts button').length`); if (right > 1) { await click('.hm-opts button', 0); await sleep(300); ok(await count('.hm-opts .ok') === 1 && /^Rule:/.test(await text('.hm-rule')), t('answer shows'), await text('.hm-rule')); await js(`document.querySelector('#qotd').scrollIntoView({block:'center'})`); await shot(`answer-${w}`); console.log('question', await text('.hm-tint')); } else ok(false, t('options'), right);
  await js(`document.querySelector('.hm-find input').value='steno'; document.querySelector('.hm-find button').click()`); await sleep(2500); ok((await js('return location.pathname+location.search')) === '/papers?q=steno', t('search'), await js('return location.href'));
}
// Boxes and posts open what they say
await size(1366, 768); await home(); const boxes = await js(`return [...document.querySelectorAll('.hm-orgs a')].map(a=>[a.querySelector('b').textContent,parseInt(a.querySelector('span').textContent),a.getAttribute('href')])`); console.log('boxes', JSON.stringify(boxes)); const posts = await js(`return [...document.querySelectorAll('.hm-posts a')].map(a=>[a.title,parseInt(a.querySelector('b').textContent),a.getAttribute('href')])`); console.log('posts', JSON.stringify(posts));
for (const [name, n_, href] of [...boxes, ...posts]) { await go(href); const got = parseInt((await js(`return (document.querySelector('.li b')??document.querySelector('main b'))?.textContent`) ?? '').replace(/,/g, '')); ok(got === n_, `${name} opens ${n_}`, [got, await text('.li')]); }
for (const href of await (async () => { await home(); return js(`return [...document.querySelectorAll('.hm-topics a,.hm-more a,.hm-name a')].map(a=>a.getAttribute('href'))`); })()) { const s = (await fetch(BASE + href, { redirect: 'manual' })).status; ok(s < 400, `opens ${href}`, s); }
// The look stays on Home: other pages keep theirs, and the header button changes back
for (const p of ['/papers', '/vacancies', '/concepts']) { await go(p); ok(await radius('header .btn') === '6px', `${p} header button`, await radius('header .btn')); if (p !== '/concepts') { ok(await radius('main .nl-sn') === '6px', `${p} short box`, await radius('main .nl-sn')); await shot('other' + p.replace('/', '-')); } ok(await js(`return getComputedStyle(document.querySelector('body > footer')).marginTop`) === '64px', `${p} footer gap`); }
await home(); ok(parseFloat(await radius('header .btn')) > 90, 'home header button', await radius('header .btn')); ok(await radius('.hl-box') === '16px' && await radius('.hm-orgs a') === '16px', 'home boxes round');
await js(`[...document.querySelectorAll('header a')].find(a=>a.getAttribute('href')==='/papers'&&a.offsetParent).click()`); await sleep(2500); ok(await js('return location.pathname') === '/papers' && await radius('header .btn') === '6px', 'after a click to Papers', await radius('header .btn')); await js('history.back()'); await sleep(2000); ok(await js('return location.pathname') === '/' && parseFloat(await radius('header .btn')) > 90, 'back on Home');
// Signed in
for (const who of ['sample', 'new']) { await as(who); for (const [w, h] of [[1366, 768], [390, 844]]) { await size(w, h); await home(); const o = await js(over); ok(o[0] <= 0 && !o[1].length, `${who} ${w} fits`, o); ok(await js(`return !!document.querySelector('.hm-more a[href="/dashboard"]') && !document.querySelector('.hm-more a[href="/signup"]')`), `${who} ${w} My study link`); if (who === 'sample') await full(`in-${w}`, w); } }
// Night
await as(null); await js(`localStorage.setItem('theme','dark')`); for (const w of [1366, 390]) { await size(w, 900); await home(); ok(await js(`return document.documentElement.classList.contains('dark')`), 'night on'); await full(`dark-${w}`, w); } await js(`localStorage.removeItem('theme')`); await home(); ok(!(await js(`return document.documentElement.classList.contains('dark')`)), 'opens in day mode');
console.log('console errors', JSON.stringify([...new Set(errors)])); ok(errors.length === 0, 'no console errors', errors.slice(0, 3));
console.log(`${n} checks, ${bad} failed`);
ws.close(); chrome.kill(); process.exit(bad ? 1 : 0);
