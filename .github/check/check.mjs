// Drives the runner's own Chrome over its debugging port; no packages needed.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const BASE = 'http://localhost:3100', OUT = 'out/';
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--remote-debugging-port=9333', '--user-data-dir=/tmp/cdp', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 40; i++) {
  try { const t = await (await fetch('http://127.0.0.1:9333/json')).json(); ws = new WebSocket(t.find((x) => x.type === 'page').webSocketDebuggerUrl); break; } catch { await sleep(250); }
}
await new Promise((r) => { ws.onopen = r; });
let id = 0; const wait = new Map(); const errors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id) { wait.get(d.id)?.(d.result ?? d); wait.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 300) ?? d.params.exceptionDetails.text);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300));
};
const cmd = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (e) => { const r = await cmd('Runtime.evaluate', { expression: `(async()=>{${e}})()`, awaitPromise: true, returnByValue: true }); return r.result?.value ?? r.exceptionDetails?.exception?.description; };
await cmd('Page.enable'); await cmd('Runtime.enable');
const size = (w, h) => cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
const go = async (p) => { await cmd('Page.navigate', { url: BASE + p }); for (let i = 0; i < 60; i++) { await sleep(250); if (await js('return document.readyState') === 'complete') break; } await sleep(1800); };
const shot = async (name) => { const r = await cmd('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`${OUT}${name}.png`, Buffer.from(r.data, 'base64')); };
const say = (n, v) => console.log(n, JSON.stringify(v));
const wide = 'return document.documentElement.scrollWidth-document.documentElement.clientWidth';
const rows = `return [...document.querySelectorAll('.nl-row')].filter(r=>r.offsetParent).map(r=>[r.querySelector('.nl-sn').textContent, r.querySelector('.nl-ln').innerText.replace(/\\n/g,' / '), r.querySelector('.nl-wh').innerText, r.offsetHeight, r.querySelector('.nl-sn').scrollWidth>72?'TOO WIDE':''].join(' | '))`;
for (const [w, h] of [[1440, 1000], [1000, 900], [800, 900], [390, 844]]) {
  await size(w, h);
  for (const [p, n] of [['/', 'home'], ['/vacancies', 'vac'], ['/papers', 'pap']]) {
    await go(p); await shot(`${n}-${w}`);
    say(`${n} ${w} overflow`, await js(wide)); say(`${n} ${w} rows`, await js(rows));
  }
}
await size(390, 844);
await go('/'); await js(`document.querySelectorAll('.hl-tabs button')[1].click()`); await sleep(400); await shot('home-390-papers'); say('papers tab', await js(rows));
await go('/vacancies'); await js(`document.querySelectorAll('.nl-row')[2].click()`); await sleep(500); await shot('vac-390-sheet');
say('sheet open', await js(`return [document.querySelector('dialog[open]')?.innerText.slice(0,200), location.pathname]`));
await js(`document.querySelector('dialog[open] .sheet-top button').click()`); await sleep(300); say('sheet closed', await js(`return document.querySelector('dialog[open]')===null`));
await go('/papers'); await js(`[...document.querySelectorAll('button.nl-row')].find(b=>b.innerText.includes('CGL')).click()`); await sleep(500); await shot('pap-390-sheet'); say('shifts', await js(`return document.querySelectorAll('dialog[open] .shifts a').length`));
await size(1440, 1000);
await js(`document.querySelector('dialog[open]')?.close()`);
await go('/papers'); await js(`[...document.querySelectorAll('button.nl-row')].find(b=>b.innerText.includes('CGL')).click()`); await sleep(500); await shot('pap-1440-sheet');
await go('/vacancies'); await js(`document.querySelectorAll('.nl-row')[4].click()`); await sleep(400); await shot('vac-1440-pick');
say('picked', await js(`return [document.querySelector('.vb-side h2').innerText, document.querySelector('.nl-row[data-sel]').title, location.pathname]`));
const set = (name, v) => js(`const e=document.querySelector('.fl [name=${name}]'); const s=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),e.type==='checkbox'?'checked':'value').set; if(e.type==='checkbox') e.click(); else {s.call(e,${JSON.stringify(v)}); e.dispatchEvent(new Event('change',{bubbles:true}))}`);
const state = `return [location.pathname+location.search, document.querySelector('.li').innerText, [...document.querySelectorAll('.fl [name]')].map(e=>e.name+'='+(e.type==='checkbox'?e.checked:e.value)).join('&')]`;
await set('last', '7'); await sleep(1800); say('last=7', await js(state));
await set('group', 'edu'); await sleep(1800); say('+edu', await js(state));
await set('steno'); await sleep(1800); say('+steno', await js(state)); await shot('vac-1440-filter');
await js('history.back()'); await sleep(1800); say('back', await js(state));
await js(`[...document.querySelectorAll('.li a')][0].click()`); await sleep(1800); say('clear', await js(state));
await js(`document.querySelector('.pg a[rel=next]').click()`); await sleep(1800); say('next', await js(state)); await shot('vac-1440-p2');
await js(`document.querySelector('.fl [name=q]').value='junior assistant'; document.querySelector('.fl-search button').click()`); await sleep(1800); say('search', await js(state));
for (const p of ['/vacancies?show=steno', '/vacancies?show=soon', '/vacancies?q=zzzz', '/papers?q=Junior%20Assistant', '/papers?org=ssc', '/papers?series=cgl26', '/papers?year=2024&type=descriptive', '/papers?page=999', '/papers?q=zzzz']) { await go(p); say(p, await js(state)); }
await go('/papers'); await set('org', 'iit-roorkee'); await sleep(2000); say('org', await js(state)); await shot('pap-1440-org');
await js(`document.querySelector('.nl-row[href]').click()`); await sleep(3500); say('open paper', await js('return [location.pathname, document.title]'));
await js(`localStorage.setItem('theme','dark')`);
for (const [w, h] of [[1440, 1000], [390, 844]]) { await size(w, h); for (const [p, n] of [['/', 'home'], ['/vacancies', 'vac'], ['/papers', 'pap']]) { await go(p); await shot(`${n}-${w}-dark`); } }
say('console errors', [...new Set(errors)]);
ws.close(); chrome.kill(); process.exit(0);
