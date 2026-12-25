import { spawn } from 'node:child_process'; import fs from 'node:fs';
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--remote-debugging-port=9333', '--user-data-dir=/tmp/cdp', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let ws;
for (let i = 0; i < 40; i++) { try { ws = new WebSocket((await (await fetch('http://127.0.0.1:9333/json')).json()).find((x) => x.type === 'page').webSocketDebuggerUrl); break; } catch { await sleep(250); } }
await new Promise((r) => { ws.onopen = r; });
let id = 0; const wait = new Map(), errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d.result ?? d); wait.delete(d.id); } if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 400)); };
const cmd = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (e) => { const r = await cmd('Runtime.evaluate', { expression: `(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],scr=$('#scr');${e}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) return 'ERR ' + r.exceptionDetails.exception?.description; return r.result?.value; };
await cmd('Page.enable'); await cmd('Runtime.enable');
const size = (w, h) => cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
const page = 'file://' + process.cwd() + '/.github/check/draft.html';
const go = async (h) => { await cmd('Page.navigate', { url: 'about:blank' }); await cmd('Page.navigate', { url: page + (h ? '#' + h : '') }); await sleep(700); };
const shot = async (n) => { const r = await cmd('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`out/${n}.png`, Buffer.from(r.data, 'base64')); };
let n = 0, bad = 0; const ok = (v, name, more) => { n++; if (v !== true) { bad++; console.log('FAIL', name, JSON.stringify(more ?? v)); } };
const click = async (s, ms = 150) => { const r = await js(`const e=$(${JSON.stringify(s)}); if(!e) return 'none'; e.click(); return 1`); if (r !== 1) ok(false, 'click ' + s, r); await sleep(ms); };
const cur = () => js(`return $$('.sub [aria-current]').map(e=>e.textContent).join()`);
const fits = (name) => js(`const R=scr.getBoundingClientRect().right; return $$('#scr *').filter(e=>{const b=e.getBoundingClientRect();return b.width&&b.right>R+1}).slice(0,3).map(e=>e.className+' '+e.textContent.slice(0,40))`).then((v) => ok(v.length === 0, name + ' fits', v));
const NAMES = { dashboard: 'Dashboard', mistakes: 'Mistakes', revision: 'Revision', progress: 'Progress', tests: 'My tests' };
for (const [w, h, mode] of [[1440, 900, 'computer'], [1200, 800, 'computer'], [1024, 768, 'computer'], [390, 844, 'site'], [360, 740, 'site'], [390, 844, 'app']]) {
  const T = `${mode}-${w}`; await size(w, h); await go('one-dashboard'); await click(`[data-size=${mode}]`); if (mode === 'app') await click('[data-sec=dashboard]');
  ok(await js(`return $$('.sec').length`) === 5, T + ' five'); await fits(T);
  // whole page in one picture
  const tall = await js(`return scr.scrollHeight+60`); console.log(T, 'height', tall, 'sections', await js(`return $$('.sec').map(e=>Math.round(e.offsetHeight)).join()`));
  await size(w, tall + (w < 1100 ? 80 : 0)); await sleep(200); await shot(T); await size(w, h); await sleep(200);
  // pressing a tab: the heading is just under the tabs, and the right tab is marked
  for (const s of ['revision', 'tests', 'mistakes', 'progress', 'dashboard']) { await click(`.sub [data-sec=${s}]`, 1500); const v = await js(`const t=$('.sub').getBoundingClientRect(), e=$('.sec[data-s=${s}]').getBoundingClientRect(); return {d:Math.round(e.top-t.bottom), end:scr.scrollTop+scr.clientHeight>=scr.scrollHeight-2, y:scr.scrollTop, vis:e.top<innerHeight-150, stuck:Math.round(t.top-scr.getBoundingClientRect().top)}`);
    ok(s === 'dashboard' ? v.y === 0 : Math.abs(v.d) <= 1 || (v.end && v.vis && v.d > 0), `${T} ${s} lands`, v); ok(await cur() === NAMES[s], `${T} ${s} marked`, await cur()); if (s === 'revision') await shot(T + '-revision'); if (s === 'tests') await shot(T + '-tests'); }
  // plain scrolling marks every section in turn
  const seen = await js(`const o=[]; scr.scrollTop=0; await new Promise(r=>setTimeout(r,200)); for(let y=0;y<=scr.scrollHeight;y+=60){scr.scrollTop=y; await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); const c=$$('.sub [aria-current]').map(e=>e.textContent).join(); if(o.at(-1)!==c)o.push(c)} return o.join(' > ')`);
  ok(seen === Object.values(NAMES).join(' > '), T + ' scroll marks', seen);
  // open a mistake; the row stays put when another above closes
  await js(`scr.scrollTop=0`); await click('.sub [data-sec=mistakes]', 1500); await click('.sec [data-q]'); ok(await js(`return $$('.op .q').length`) === 1, T + ' opens'); await shot(T + '-open'); await fits(T + ' open');
  const mv = await js(`const r=$$('.sec [data-q]')[2]; const a=r.getBoundingClientRect().top; const id=r.dataset.q; r.click(); await new Promise(r=>setTimeout(r,60)); return Math.round($('.sec [data-q="'+id+'"]').getBoundingClientRect().top-a)+0`); ok(Math.abs(mv) <= 1, T + ' row stays', mv);
  await click('.sec .op [data-learn]'); ok(await js(`return $('[data-tab=w] span').textContent`) === '23', T + ' learned'); ok(await js(`return $('.sec .more').textContent.trim()`) === 'See all 23 to revise', T + ' see all'); ok(await js(`return $$('.sec [data-q]').length`) === 5, T + ' five rows');
  for (const t of ['s', 'l', 'v', 'w']) { await click(`[data-tab=${t}]`); ok(await js(`return $$('.sec [data-q]').length`) === 5, `${T} tab ${t}`, await js(`return $$('.sec [data-q]').length`)); }
  await click('.sec .more'); ok(await js(`return $$('[data-q]').length`) === 20 && await js(`return !!$('#ft')`), T + ' full mistakes'); await fits(T + ' full'); await shot(T + '-full'); ok(await js(`return scr.scrollTop`) === 0, T + ' full top');
  await click(mode === 'app' ? '.abar button' : '.sub [data-sec=mistakes]', 500); { const v = await js(`return Math.round($('.sec[data-s=mistakes]').getBoundingClientRect().top-$('.sub').getBoundingClientRect().bottom)`); ok(Math.abs(v) <= 1, T + ' back to section', v); }
  // progress
  await click('.sub [data-sec=progress]', 1500); await click('[data-ps=weak]'); ok(/^Leave rules/.test(await js(`return $('[data-tp] .ln').textContent`)), T + ' weakest first'); await click('[data-tp]'); await shot(T + '-progress'); await fits(T + ' topic'); ok(await js(`return $$('.tpo button').length`) === 3, T + ' topic buttons');
  await click('[data-pm]'); ok(await js(`return $$('[data-tp]').length`) === 12, T + ' all topics'); await click('.tpo [data-topic]', 300); ok(await js(`return $('#ft').value`) === 'Leave rules' || await js(`return $$('main').length`) === 1, T + ' topic mistakes'); console.log(T, 'topic mistakes', await js(`return $('main').textContent.slice(0,200)`));
  // my tests
  await click(mode === 'app' ? '.abar button' : '.sub [data-sec=tests]', 600); await click('.sec[data-s=tests] .more'); ok(await js(`return $$('main [data-test]').length`) === 15, T + ' tests'); await click('main [data-test]'); ok(await js(`return $$('[data-rq]').length`) === 12, T + ' answers'); await shot(T + '-answers'); await click(mode === 'app' ? '.abar button' : 'main [data-sec=tests]', 600); ok(await cur() === 'My tests', T + ' back to My tests', await cur());
  // numbers on top go to their sections
  await click('.sub [data-sec=dashboard]', 1500); await click('.nums [data-sec=progress]', 1500); ok(await cur() === 'Progress', T + ' number');
  // new user
  await click('[data-who="1"]'); ok(await js(`return $$('.sec').length`) === 5, T + ' new'); await fits(T + ' new'); await size(w, 1500); await sleep(150); await shot(T + '-new'); await size(w, h);
  ok(!/undefined|NaN/.test(await js(`return $('#f').textContent`)), T + ' text');
}
await size(390, 844); await go('one-dashboard'); await click('[data-size=app]'); await click('#tab [data-go=home]'); await size(390, 1000); await shot('app-home'); await fits('app home'); await click('.tiles [data-sec=tests]', 500); ok(await cur() === 'My tests', 'tile', await cur());
await size(1440, 900); await go('one-revision'); ok(await cur() === 'Revision', 'address', await cur()); await click('#night'); await size(1440, 2300); await sleep(200); await shot('night'); await size(1440, 900);
await go('live-dashboard'); await shot('live'); ok(await js(`return $$('.sec').length`) === 0, 'live has none'); await click('[data-ver=one]'); ok(await js(`return $$('.sec').length`) === 5, 'switch');
for (const w of [500, 768]) { await size(w, 900); await go('one-dashboard'); await fits('w' + w); await size(w, 3200); await sleep(200); await shot('w' + w); }
console.log('errors', errors); ok(errors.length === 0, 'errors'); console.log(`${n} checks, ${bad} failed`); ws.close(); chrome.kill(); process.exit(0);
