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

await as(null); await go('/dashboard'); ok((await js('return location.pathname')) === '/login', 'signed out goes to login', await js('return location.href'));
await as('sample');
for (const [w, h] of [[1440, 900], [1200, 900], [1024, 900], [768, 900], [390, 844], [360, 740]]) {
  await size(w, h);
  for (const [name, p] of [['dash', '/dashboard'], ['tests', '/attempts'], ['mist', '/mistakes'], ['rev', `/attempts/attempt/${T1}`], ['prog', '/revision']]) {
    await go(p); const o = await js(over); ok(o[0] <= 0 && !o[1].length, `${name} ${w} fits`, o);
    ok(await js(`const t=document.querySelector('nav[aria-label="My study"] > div'); return t.scrollWidth<=t.clientWidth`), `${name} ${w} tabs fit`);
    if ([1440, 768, 390].includes(w)) await shot(`${name}-${w}`, true);
    const hs = await js(`return [...new Set([...document.querySelectorAll('main .nl-row')].filter(x=>x.offsetParent).map(e=>e.offsetHeight))]`); console.log(name, w, 'row heights', JSON.stringify(hs));
    ok(!(await js(`return [...document.querySelectorAll('.nl-sn')].some(e=>e.scrollWidth>e.clientWidth+1)`)), `${name} ${w} short names fit`);
  }
}
for (const [w, h] of [[1440, 900], [390, 844]]) {
  await size(w, h); const wide = w > 1100;
  await go('/dashboard');
  console.log('nums', await text('.st-nums')); console.log('todo', await js(`return document.querySelector('.st-stack .card').innerText.replace(/\\s+/g,' ')`));
  ok((await count('.st-stack a[href^="/attempts/"]')) >= 6, 'recent tests');
  await click('.st-nums button'); ok((await text('.st-nums button')).includes('9'), 'best streak');
  await click('#daily button'); ok(await count('#daily .st-opt') === 4, 'daily opens');
  if (wide) { await click('#daily .st-opt', 0); await shot(`daily-${w}`); await click('#daily .btn'); await sleep(500); ok(/Right answer/.test(await text('#daily')) && /Your answer/.test(await text('#daily')), 'daily answered', await text('#daily')); await shot(`daily-done-${w}`); }
  await js(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Change').click()`); await sleep(400); ok(await js(`return document.querySelector('dialog[open]')?.innerText.includes('My goal')`), 'goal opens'); await shot(`goal-${w}`);
  await js(`const e=document.querySelector('dialog[open] input[type=number]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'${wide ? 40 : 25}'); e.dispatchEvent(new Event('input',{bubbles:true}));`); await click('dialog[open] form button[type=submit]'); await sleep(1200); ok((await text('.st-today')).includes(wide ? 'of 40' : 'of 25'), 'goal saved', await text('.st-today')); ok(!(await js(`return !!document.querySelector('dialog[open]')`)), 'goal closed');
  const before = await count('.st-x'); await click('.st-x'); await shot(`discard-${w}`); await click('dialog[open] .btn-primary'); ok(await count('.st-x') === before, 'kept'); await click('.st-x', before - 1); await click('dialog[open] .btn-ghost'); await sleep(500); ok(await count('.st-x') === before - 1, 'discarded', [before, await count('.st-x')]);
  await go('/attempts'); const at0 = await count('a[href^="/attempts/"].nl-row'); ok(at0 === 15, '15 tests', at0); await click('.st-foot button'); ok(await count('a[href^="/attempts/"].nl-row') === 18, '18 tests'); console.log('tests', await text('main'));
  await go(`/attempts/attempt/${T1}`); console.log('review', (await text('main')).slice(0, 700)); ok(await count('.st-split .nl-row') === 100, '100 questions'); ok(await count('.st-side .st-q') === (wide ? 1 : 0), 'side'); await click('.st-split .nl-row', 3); ok(await count('.st-q') === 1, 'one answer', await count('.st-q')); await shot(`rev-open-${w}`);
  const c = await js(`return [...document.querySelectorAll('nav.st-chips a')].map(a=>+a.querySelector('span').textContent)`); ok(c[0] === 100 && c[1] === 71 && c[2] === 23 && c[3] === 6, 'counts', c);
  await click('nav.st-chips a', 2); await sleep(1200); ok(await count('.st-split .nl-row') === 23 && await js(`return [...document.querySelectorAll('.nl-wh')].every(e=>e.innerText==='Wrong')`), 'wrong only', await count('.st-split .nl-row'));
  await go(`/attempts/revision/${R1}`); ok(/My mistakes/.test(await text('h1')) && await count('.st-split .nl-row') === 20, 'revision review');
  await go('/mistakes'); console.log('mist', (await text('main')).slice(0, 600)); ok(await count('.st-split .nl-row') === 20, '20 mistakes');
  await click('.st-split .nl-row', 2); await js(`[...document.querySelectorAll('.st-q button')].filter(b=>b.offsetParent).find(b=>/note/i.test(b.textContent)).click()`); await sleep(300);
  await js(`const e=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,'half a note'); e.dispatchEvent(new Event('input',{bubbles:true}));`);
  await click('.st-split .nl-row', 4); await click('.st-split .nl-row', 2); ok(await js(`return [...document.querySelectorAll('textarea')].find(x=>x.offsetParent)?.value`) === 'half a note', 'note kept while looking elsewhere'); await js(`[...document.querySelectorAll('.st-split .nl-row')][2].scrollIntoView({block:'start'}); scrollBy(0,-160)`); await sleep(200); await shot(`note-${w}`);
  await js(`[...document.querySelectorAll('.st-q button')].filter(b=>b.offsetParent).find(b=>b.textContent==='Save note').click()`); await sleep(600); ok((await js(`return [...document.querySelectorAll('.st-q')].find(x=>x.offsetParent).innerText`)).includes('half a note'), 'note saved');
  const chips = () => js(`return [...document.querySelectorAll('.st-chips a span')].map(e=>+e.textContent)`); const c0 = await chips(); await js(`[...document.querySelectorAll('.st-q button')].filter(b=>b.offsetParent).find(b=>b.textContent==='Mark as learned').click()`); await sleep(1800); const c1 = await chips(); ok(c1[0] === c0[0] - 1 && c1[2] === c0[2] + 1, 'learned moves', [c0, c1]); ok(await count('.st-split .nl-row') === 20, 'list refilled');
  await go('/mistakes?page=2'); ok(await count('.st-split .nl-row') === c1[0] - 20, 'page 2', await count('.st-split .nl-row')); await go('/mistakes?page=9'); ok(await count('.st-split .nl-row') === 20, 'page too far goes to 1');
  for (const v of ['skipped', 'learned', 'saved']) { await go(`/mistakes?view=${v}`); const k = await chips(); ok(await count('.st-split .nl-row') === k[{ skipped: 1, learned: 2, saved: 3 }[v]], v, k); if (!wide) await click('.st-split .nl-row', 0); await shot(`mist-${v}-${w}`); }
  await go('/mistakes'); await js(`const s=document.querySelector('select[name=topic]'); s.selectedIndex=1; s.dispatchEvent(new Event('change',{bubbles:true}))`); await sleep(2500); const q = await js(`return [location.search, document.querySelector('select[name=topic]').selectedOptions[0].text]`); ok(await count('.st-split .nl-row') === +/\((\d+)\)$/.exec(q[1])[1], 'topic filter', q); await shot(`mist-topic-${w}`);
  console.log('paper choices', await js(`return [...document.querySelectorAll('select[name=paper] option')].slice(0,6).map(o=>o.text)`));
}
await go('/attempts/attempt/b0000000-0000-4000-8000-000000000099'); ok(/404|not found|could/i.test(await js('return document.body.innerText')), 'unknown test');
await as('new'); for (const w of [1440, 390]) { await size(w, 900); for (const [k, p] of [['dash', '/dashboard'], ['tests', '/attempts'], ['mist', '/mistakes']]) { await go(p); await shot(`new-${k}-${w}`, true); console.log('new', k, (await text('main'))); const o = await js(over); ok(o[0] <= 0, `new ${k} ${w}`, o); } }
await go('/dashboard'); await js(`[...document.querySelectorAll('.nl-row')].find(b=>b.innerText.includes('Set your exam')).click()`); await sleep(400); ok(await js(`return !!document.querySelector('dialog[open] form')`), 'goal row'); 
await as('sample'); await size(1440, 900); await js(`localStorage.setItem('theme','dark')`); for (const [k, p] of [['dash', '/dashboard'], ['mist', '/mistakes']]) { await go(p); await shot(`dark-${k}`); }
console.log('console errors', JSON.stringify([...new Set(errors)]));
console.log(`${n} checks, ${bad} failed`);
ws.close(); chrome.kill(); process.exit(bad ? 1 : 0);
