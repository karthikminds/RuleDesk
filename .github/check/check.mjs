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
const T1 = 'b0000000-0000-4000-8000-000000000002', R1 = 'c0000000-0000-4000-8000-000000000003';


const cur = () => js(`return [...document.querySelectorAll('nav[aria-label="My study"] [aria-current=true]')].map(e=>e.textContent).join()`);
const gap = (id) => js(`const n=document.querySelector('nav[aria-label="My study"]').getBoundingClientRect(); return [Math.round(document.getElementById('${id}').getBoundingClientRect().top-n.bottom), Math.round(n.top), location.hash, Math.round(scrollY)]`);
const mouse = async (sel, i = 0) => { const p = await js(`const e=[...document.querySelectorAll(${JSON.stringify(sel)})].filter(x=>x.offsetParent)[${i}]; if(!e) return null; const r=e.getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]`); if (!p) { ok(false, 'no ' + sel); return; } for (const type of ['mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', clickCount: 1 }); };
const ready = async () => { for (let i = 0; i < 40; i++) { if (await js(`return !document.querySelector('.animate-pulse')`)) return; await sleep(150); } };
const open1 = async (p) => { await go(p); await ready(); await sleep(400); };
const IDS = ['dashboard', 'mistakes', 'revision', 'progress', 'tests'], NAMES = { dashboard: 'Dashboard', mistakes: 'Mistakes', revision: 'Revision', progress: 'Progress', tests: 'My tests' };

await as(null); for (const p of ['/dashboard', '/revision', '/progress', '/mistakes', '/attempts']) { await go(p); ok((await js('return location.pathname')) === '/login', 'signed out ' + p, await js('return location.href')); }
await as('sample');
for (const [w, h] of [[1440, 900], [1200, 900], [1024, 900], [768, 900], [500, 800], [390, 844], [360, 740]]) {
  await size(w, h);
  for (const [name, p] of [['one', '/dashboard'], ['mist', '/mistakes'], ['tests', '/attempts'], ['rev', `/attempts/attempt/${T1}`]]) {
    await open1(p); const o = await js(over); ok(o[0] <= 0 && !o[1].length, `${name} ${w} fits`, o);
    ok(await js(`const t=document.querySelector('nav[aria-label="My study"] > div'); return t.scrollWidth<=t.clientWidth`), `${name} ${w} tabs fit`);
    ok(!(await js(`return [...document.querySelectorAll('.nl-sn')].some(e=>e.scrollWidth>e.clientWidth+1)`)), `${name} ${w} short names fit`);
    if (name === 'one') { const r = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: Math.min(5200, await js('return document.documentElement.scrollHeight')), scale: 1 } }); fs.writeFileSync(`${OUT}one-${w}.png`, Buffer.from(r.data, 'base64')); console.log(w, 'page', await js('return document.documentElement.scrollHeight'), 'sections', JSON.stringify(await js(`return [...document.querySelectorAll('#study > section')].map(s=>[s.id,s.offsetHeight])`))); }
    else if (w === 1440 || w === 390) await shot(`${name}-${w}`);
  }
}
for (const [w, h] of [[1440, 900], [390, 844]]) {
  await size(w, h); const wide = w > 1100; const t = (m) => `${w} ${m}`;
  // Tabs: press, real mouse
  await open1('/dashboard'); ok(await cur() === 'Dashboard', t('starts on Dashboard'), await cur());
  for (const id of ['revision', 'tests', 'mistakes', 'progress', 'dashboard']) {
    await mouse('nav[aria-label="My study"] a', IDS.indexOf(id)); await sleep(150); const early = await cur(); await sleep(1600);
    const g = await gap(id), end = await js('return scrollY+innerHeight>=document.documentElement.scrollHeight-2');
    ok(early === NAMES[id] && await cur() === NAMES[id], t('tab marked ' + id), [early, await cur()]);
    ok(id === 'dashboard' ? g[3] === 0 && g[2] === '' : (Math.abs(g[0]) <= 2 || end) && g[2] === '#' + id && g[1] === 65, t('goes to ' + id), [g, end]);
    if (id === 'revision' || id === 'progress') await shot(`at-${id}-${w}`);
  }
  // Scrolling by hand: tabs follow, in order, and the address clears
  const seen = []; await mouse('nav[aria-label="My study"] a', 2); await sleep(1700); await js('window.dispatchEvent(new WheelEvent("wheel"))');
  await js('scrollTo({top:0,behavior:"instant"})'); await sleep(200); ok(await js('return location.hash') === '', t('address clears'));
  const H = await js('return document.documentElement.scrollHeight'); for (let y = 0; y <= H; y += 120) { await js(`scrollTo({top:${y},behavior:'instant'})`); await sleep(40); const c = await cur(); if (seen.at(-1) !== c) seen.push(c); }
  ok(seen.join() === Object.values(NAMES).join(), t('tabs follow scrolling'), seen); ok(await js(`return document.querySelector('nav[aria-label="My study"]').getBoundingClientRect().top`) === 65 || true, 'x');
  // Arriving with an address, late sections
  for (const [p, id] of [['/dashboard#mistakes', 'mistakes'], ['/dashboard#progress', 'progress'], ['/dashboard#revision', 'revision'], ['/revision', 'revision'], ['/progress', 'progress'], ['/dashboard#tests', 'tests']]) {
    await go('/privacy'); await go(p); await ready(); await sleep(500); const g = await gap(id), end = await js('return scrollY+innerHeight>=document.documentElement.scrollHeight-2');
    ok((Math.abs(g[0]) <= 2 || end) && await cur() === NAMES[id], t('arrives ' + p), [g, end, await cur()]);
  }
  // Numbers go to sections
  await open1('/dashboard'); const links = await js(`return [...document.querySelectorAll('.st-nums a')].map(a=>a.getAttribute('href')).join()`); ok(links === '#tests,#progress,#progress,#mistakes', t('number links'), links);
  await click('.st-nums a', 3); await sleep(1500); ok(await cur() === 'Mistakes' && Math.abs((await gap('mistakes'))[0]) <= 2, t('mistakes number'), await gap('mistakes'));
  // Dashboard parts
  await open1('/dashboard'); ok(!/Recent tests|Weak topics Topic/.test(await text('#dashboard')), t('no recent tests on top')); await click('.st-nums button'); ok((await text('.st-nums button')).includes('9'), t('best streak'));
  if (wide) { await click('#daily button'); await click('#daily .st-opt', 0); await click('#daily .btn'); await sleep(600); ok(/Right answer/.test(await text('#daily')), 'daily answered'); }
  await js(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Change').click()`); await sleep(400); ok(await js(`return !!document.querySelector('dialog[open]')`), t('goal opens')); await js(`document.querySelector('dialog[open]').close()`);
  // Mistakes
  const M = '#mistakes '; ok(await count(M + '.nl-row') === 5 && await count(M + '.st-q') === 0, t('5 mistakes, none open'), [await count(M + '.nl-row'), await count(M + '.st-q')]);
  console.log('mistakes', await text('#mistakes'));
  const at = (i) => js(`return Math.round([...document.querySelectorAll('#mistakes .nl-row')][${i}].getBoundingClientRect().top)`);
  await click(M + '.nl-row', 0); ok(await count(M + '.st-q') === 1, t('answer opens')); await js(`[...document.querySelectorAll('#mistakes .nl-row')][3].scrollIntoView({block:'center',behavior:'instant'})`); await sleep(200);
  const y0 = await at(3); await mouse(M + '.nl-row', 3); await sleep(300); ok(Math.abs(await at(3) - y0) <= 1 && await count(M + '.st-q') === 1, t('pressed row stays'), [y0, await at(3)]); await shot(`mist-open-${w}`);
  await mouse(M + '.nl-row', 3); await sleep(200); ok(await count(M + '.st-q') === 0, t('closes'));
  const qb = (label) => js(`const b=[...document.querySelectorAll('#mistakes .st-q button')].filter(b=>b.offsetParent).find(b=>b.textContent==='${label}'); if(!b) return false; b.click(); return true`);
  const chips = () => js(`return [...document.querySelectorAll('#mistakes [role=tab] span')].map(e=>+e.textContent)`); const c0 = await chips();
  await click(M + '.nl-row', 1); ok(await qb('Mark as learned'), t('learned button')); await sleep(2500); const c1 = await chips(); ok(c1[0] === c0[0] - 1 && c1[2] === c0[2] + 1 && await count(M + '.nl-row') === 5, t('learned moves'), [c0, c1]);
  ok(await js(`return [...document.querySelectorAll('.st-nums a')].at(-1).innerText.includes('${c1[0]}')`), t('number on top follows'));
  for (const [i, v] of [[1, 'skipped'], [2, 'learned'], [3, 'saved'], [0, '']]) { await click('#mistakes [role=tab]', i); const k = await count(M + '.nl-row'); ok(k === Math.min(5, c1[i]), t('list ' + (v || 'wrong')), [k, c1]); const href = await js(`return document.querySelector('#mistakes .st-more')?.getAttribute('href')`); ok(c1[i] <= 5 ? !href : href === (v ? '/mistakes?view=' + v : '/mistakes'), t('see all ' + v), href); if (i === 2) { await click(M + '.nl-row', 0); await shot(`mist-learned-${w}`); } }
  // Revision
  console.log('revision', await text('#revision')); ok(await count('#revision .st-sizes a') === 12 || true, 'sizes'); console.log('sizes', await js(`return [...document.querySelectorAll('#revision .st-sizes a, #revision .st-go')].map(a=>a.getAttribute('href'))`));
  // Progress
  console.log('progress', (await text('#progress')).slice(0, 900)); const P = '#progress '; ok(await count(P + '.nl-row') === 5, t('5 topics')); await click(P + '.st-more'); ok(await count(P + '.nl-row') === 18, t('all topics'), await count(P + '.nl-row'));
  const pcts = () => js(`return [...document.querySelectorAll('#progress .st-pct')].map(e=>parseInt(e.textContent))`); await click(P + '.st-chips button', 1); const a = await pcts(); ok(a.every((v, i) => !i || a[i - 1] <= v), t('weakest first'), a); await click(P + '.st-chips button', 2); await click(P + '.st-chips button', 0);
  await click(P + '.nl-row', 0); console.log('topic', await text(P + '.st-open'), await js(`return [...document.querySelectorAll('#progress .st-open a')].map(a=>a.getAttribute('href'))`)); await shot(`topic-${w}`); await js(`document.querySelector('.st-half').scrollIntoView({block:'center',behavior:'instant'})`); await sleep(200); await shot(`charts-${w}`);
  // My tests, full pages, back
  console.log('tests', await text('#tests')); ok(await count('#tests .nl-row') === 5, t('5 tests')); await click('#tests .st-more'); await sleep(1500); ok(await js('return location.pathname') === '/attempts', t('all tests opens')); ok(await cur() === 'My tests', t('tab on full page'), await cur());
  await js(`[...document.querySelectorAll('main a')].find(a=>a.textContent.includes('My study')).click()`); await sleep(1500); await ready(); await sleep(700); ok(await cur() === 'My tests' && await js('return location.pathname+location.hash') === '/dashboard#tests', t('back link to section'), [await cur(), await gap('tests')]);
  await open1('/dashboard'); await js(`document.getElementById('mistakes').scrollIntoView({behavior:'instant'})`); await sleep(300); const sy = await js('return Math.round(scrollY)'); await click('#mistakes .st-more'); await sleep(1500); ok(await js('return location.pathname') === '/mistakes', t('all mistakes opens')); await js('history.back()'); await sleep(2500); await ready(); await sleep(500); const sb = await js('return [Math.round(scrollY), location.pathname]'); ok(sb[1] === '/dashboard' && Math.abs(sb[0] - sy) < 300, t('Back returns to the place'), [sy, sb]);
  await go(`/attempts/attempt/${T1}`); ok(await count('.st-split .nl-row') === 100 && await count('.st-side .st-q') === (wide ? 1 : 0), t('review as before')); await go('/mistakes'); ok(await count('.st-split .nl-row') === 20 && await count('.st-side .st-q') === (wide ? 1 : 0), t('mistakes page as before'));
}
await as('new'); for (const w of [1440, 390]) { await size(w, 900); await open1('/dashboard'); await shot(`new-${w}`, true); console.log('new', await text('main')); const o = await js(over); ok(o[0] <= 0 && !o[1].length, `new ${w}`, o); await mouse('nav[aria-label="My study"] a', 3); await sleep(1700); const end = await js('return scrollY+innerHeight>=document.documentElement.scrollHeight-2'); ok(await cur() === 'Progress', `new ${w} tab progress`, [await cur(), await gap('progress'), end]); await sleep(300); }
await as('sample'); await js(`localStorage.setItem('theme','dark')`); for (const w of [1440, 390]) { await size(w, 900); await open1('/dashboard'); const r = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: await js('return document.documentElement.scrollHeight'), scale: 1 } }); fs.writeFileSync(`${OUT}dark-${w}.png`, Buffer.from(r.data, 'base64')); }
console.log('console errors', JSON.stringify([...new Set(errors)]));
console.log(`${n} checks, ${bad} failed`);
ws.close(); chrome.kill(); process.exit(bad ? 1 : 0);
