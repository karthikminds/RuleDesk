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
const grid = `const c=[...document.querySelectorAll('.nl-grid > *')].filter(e=>e.offsetParent!==null); const xs={}; c.forEach(e=>{const x=Math.round(e.getBoundingClientRect().x); xs[x]=(xs[x]||0)+1}); const cut=s=>c.filter(e=>{const t=e.querySelector(s); return t&&t.scrollWidth>t.clientWidth}).map(e=>e.querySelector(s).textContent); const m=document.querySelector('.nl-more'); return {rows:c.length, columns:Object.values(xs), h:[...new Set(c.map(e=>e.offsetHeight))], width:c[0]?.offsetWidth, cutPost:cut('.nl-ln b'), cutOrg:cut('.nl-ln span').length, yearsSeen:c.filter(e=>/^\\d{4}$/.test(e.querySelector('.nl-wh').innerText)).length, more:!!m&&m.offsetParent!==null, pagerShown:!!document.querySelector('.pg')?.offsetParent, pager:document.querySelector('.pg')?.innerText.replace(/\\n/g,' '), line:document.querySelector('.li').innerText.replace(/\\n/g,' '), over:document.documentElement.scrollWidth-document.documentElement.clientWidth}`;
const more = `document.querySelector('.nl-more').click()`;
for (const [w, h] of [[1920, 1080], [1440, 1000], [1366, 900], [1280, 900], [1200, 900], [1100, 900], [900, 900], [800, 900], [390, 844]]) {
  await size(w, h); await go('/papers'); say(`papers ${w}`, await js(grid));
  await shot(`pap-${w}`);
  if (w < 1200) { await js(more); await sleep(300); say(`papers ${w} more`, await js(grid)); }
  if (w < 900) { await js(more); await sleep(300); say(`papers ${w} more 2`, await js(grid)); await js(`document.querySelector('.pg').scrollIntoView({block:'center'})`); await sleep(300); await shot(`pap-${w}-all`); }
}
await size(390, 844); await go('/papers'); await js(`document.querySelector('.nl-more').scrollIntoView({block:'center'})`); await sleep(300); await shot('pap-390-end');
await size(1440, 1000);
const all = [];
for (let p = 1; p <= 6; p++) { await go(`/papers?page=${p}`); all.push(...await js(`return [...document.querySelectorAll('.nl-grid .nl-row')].map(r=>r.title)`)); if (p === 6) { say('last page', await js(grid)); await shot('pap-1440-last'); } }
say('all pages', [all.length, new Set(all).size]);
for (const u of ['/papers?page=17', '/papers?page=999', '/papers?q=nit', '/papers?q=Junior%20Assistant', '/papers?org=uoh', '/papers?org=uoh&page=2', '/papers?org=ssc&page=5', '/papers?year=2025', '/papers?q=zzzz', '/papers?series=cgl26', '/vacancies', '/']) { await go(u); say(u, u.startsWith('/papers') ? await js(grid) : await js(wide)); }
await go('/papers'); await js(`document.querySelector('.pg a[rel=next]').click()`); await sleep(2000); say('next', await js(`return [location.search, scrollY]`)); say('p2', await js(grid));
await js(`[...document.querySelectorAll('button.nl-row')][0].click()`); await sleep(500); say('sheet', await js(`return document.querySelector('dialog[open]').innerText.slice(0,120)`));
await js(`localStorage.setItem('theme','dark')`); await go('/papers'); await shot('pap-1440-dark');
say('console errors', [...new Set(errors)]);
ws.close(); chrome.kill(); process.exit(0);
