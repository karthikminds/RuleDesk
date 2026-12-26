// Opens every page of the live version (3101) and of this branch (3100) side by side, with a stand-in database.
import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { session } from './mock.mjs';
const SHARD = process.env.SHARD, [W, H, NIGHT] = { laptop: [1366, 768], phone: [390, 844], tablet: [820, 1100], night: [1366, 768, 1], nightphone: [360, 740, 1], small: [320, 640] }[SHARD];
const OLD = 'http://localhost:3100', NEW = OLD, OUT = 'out/', MOCK = 'http://localhost:4100';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 9300 + 10 * ['laptop','phone','small','tablet','night','nightphone'].indexOf(SHARD);
let chrome, ws;
for (let t = 0; t < 3 && !ws; t++) {
  chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', `--remote-debugging-port=${PORT + t}`, `--user-data-dir=/tmp/cdp-${SHARD}-${t}`, 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT + t}/json`)).json(); const u = l.find((x) => x.type === 'page')?.webSocketDebuggerUrl; if (u) ws = new WebSocket(u); else await sleep(250); } catch { await sleep(250); } }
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
const settle = async () => { let was = '', same = 0; for (let i = 0; i < 200 && same < 3; i++) { await sleep(180); const now = await js(`return document.readyState+document.body.innerText.length+'/'+document.querySelectorAll('*').length+(document.querySelector('.animate-pulse')?Math.random():'')`); same = now === was ? same + 1 : 0; was = now; } };
const go = async (p, base) => { side = base === OLD ? 'old' : 'new'; here = `${who ?? 'out'} ${p}`; await cmd('Page.navigate', { url: base + p }); await sleep(250); await settle(); };
const shot = async (n, full = true) => { const h = full ? await js('return document.documentElement.scrollHeight') : H; const r = await cmd('Page.captureScreenshot', { format: 'png', ...(full ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: Math.min(h, 3000), scale: 1 } } : {}) }); fs.writeFileSync(`${OUT}${n}.png`, Buffer.from(r.data, 'base64')); };
let bad = 0, n = 0; const ok = (c, m, v) => { n++; if (!c) { bad++; console.log('FAIL', m, (JSON.stringify(v ?? '') ?? '').slice(0, 1200)); } };
const get = async (q) => (await (await fetch(MOCK + '/rest/v1/' + q)).json());
const one = async (q) => (await get('papers?select=slug,title&status=eq.published&limit=1&' + q))[0];
const P = {
  obj: { slug: 'rd-312-iit-tirupati-deputy-registrar-2024' },
  desc: await one('paper_type=eq.descriptive&slug=like.rd-270*'), skill: await one('paper_type=eq.skill_test'),
  chapter: await one('code=like.RD-MCQ-CH24*'), shift: await one('code=eq.RD-CGL26-S42') };
P.obj = await one('slug=eq.' + P.obj.slug);
// Records what each way of sharing would send, instead of opening anything.
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `window.__s=[];
Object.defineProperty(navigator,'share',{configurable:true,writable:true,value:(d)=>{window.__s.push(['share',d]);return Promise.resolve()}});
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:(t)=>{window.__s.push(['copy',t]);return Promise.resolve()}}});
window.open=(u)=>{window.__s.push(['open',u]);return null};` });
const BTN = `[...document.querySelectorAll('main button')].filter(b=>['Share','Copy link','Link copied'].includes(b.innerText.trim())&&b.getBoundingClientRect().width)`;
const test = async (p, name, path, words) => {
  await go(p, NEW);
  const b = await js(`return ${BTN}.map(b=>{const r=b.getBoundingClientRect(),c=getComputedStyle(b);return [b.innerText.trim(),Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),c.borderTopLeftRadius,c.color,c.backgroundColor]})`);
  ok(Array.isArray(b) && b.length === 2 && b.every((x) => x[1] >= 0 && x[1] + x[3] <= W && x[4] >= 30), `${name} two buttons on the screen`, b);
  ok((await js('return document.documentElement.scrollWidth-innerWidth')) <= 0, `${name} fits`);
  await shot(`${SHARD}-${name}`, false);
  await js(`${BTN}[0].click()`); await sleep(150);
  await js(`${BTN}[1].click()`); await sleep(200);
  ok((await js(`return ${BTN}[1]?.innerText.trim()`)) === 'Link copied', `${name} says copied`);
  await js(`navigator.share=undefined; ${BTN}[0].click()`); await sleep(150);
  const s = await js('return window.__s'), url = 'https://ruledesk.in' + path;
  ok(s?.[0]?.[0] === 'share' && s[0][1].url === url && (!words || s[0][1].text === words), `${name} share`, s);
  ok(s?.[1]?.[0] === 'copy' && s[1][1] === url, `${name} copy`, s?.[1]);
  ok(s?.[2]?.[0] === 'open' && s[2][1] === 'https://wa.me/?text=' + encodeURIComponent(s[0][1].text + ' ' + url), `${name} whatsapp`, s?.[2]);
  // WhatsApp, Telegram and Instagram: on papers only, beside Share, all on the screen
  const ic = await js(`return [...document.querySelectorAll('main [aria-label^="Share on "]')].map(e=>{const r=e.getBoundingClientRect();return [e.getAttribute('aria-label').slice(9),Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),e.tagName,e.href||'',e.target||'',getComputedStyle(e).backgroundColor,e.querySelector('svg path')?.getBoundingClientRect().width>8]})`);
  const first = await js(`const r=${BTN}[0].getBoundingClientRect(); return ['Share',Math.round(r.x),Math.round(r.y),Math.round(r.width)]`) ?? [];
  ok(Array.isArray(ic) && ic.map((x) => x[0]).join() === 'WhatsApp,Telegram,Instagram' && ic.every((x) => x[1] >= 0 && x[1] + x[3] <= W && x[3] === 37 && x[4] === 37 && x[9]) && ic[0][2] === first[2] && Math.abs(ic[0][1] - first[1] - first[3] - 8) <= 1, `${name} three icons beside Share`, [first, ic]);
  const text = s?.[0]?.[1]?.text ?? '';
  const wa = new URL(ic[0][6]), tg = new URL(ic[1][6]);
  ok(wa.origin + wa.pathname === 'https://wa.me/' && wa.searchParams.get('text') === `${text} ${url}` && ic[0][7] === '_blank', `${name} WhatsApp link`, ic[0]);
  ok(tg.origin + tg.pathname === 'https://t.me/share/url' && tg.searchParams.get('url') === url && tg.searchParams.get('text') + ':' === text && ic[1][7] === '_blank', `${name} Telegram link`, ic[1]);
  await js('window.__s=[]; document.querySelector(\'main [aria-label="Share on Instagram"]\').click()'); await sleep(250);
  const ig = await js(`const p=document.querySelector('main [role=status]'), a=p?.querySelector('a'), r=p?.getBoundingClientRect(); return [window.__s, p?.innerText, a?.href, a?.target, r&&r.x>=0&&r.right<=innerWidth]`);
  ok(ig?.[0]?.length === 1 && ig[0][0][0] === 'copy' && ig[0][0][1] === url && ig[1]?.startsWith('Link copied. Paste it in an Instagram chat.') && ig[2] === 'https://www.instagram.com/direct/inbox/' && ig[3] === '_blank' && ig[4], `${name} Instagram`, ig);
  ok((await js('return document.documentElement.scrollWidth-innerWidth')) <= 0, `${name} fits after Instagram`);
  if (/vac/.test(name)) await js(`document.querySelector('main [role=status]').scrollIntoView({block:'center'})`);
  await shot(`${SHARD}-${name}-ig`, false);
  if (SHARD === 'laptop') console.log(name, '|', ic[0][6], '|', ic[1][6]);
};
await as(null);
for (const [k, v] of Object.entries(P)) { ok(v, 'paper ' + k); if (v) await test('/paper/' + v.slug, 'out-' + k, '/paper/' + v.slug); }
await test('/vacancies', 'out-vacancies', '/vacancies');
for (const v of ['8-nhpc-limited', '34-balmer-lawrie-co-ltd']) await test('/vacancies/' + v, 'out-vac-' + v.split('-')[0], '/vacancies/' + v);
await test('/vacancies?q=NHPC', 'out-vac-search', '/vacancies');
await go('/paper/zz-draft', NEW); ok((await js(`return ${BTN}.length`)) === 0 && !/made-up draft/i.test(await js('return document.body.innerText')), 'draft is not found when signed out');
await as('sample');
for (const k of ['obj', 'desc']) await test('/paper/' + P[k].slug, 'in-' + k, '/paper/' + P[k].slug);
await test(`/paper/${P.obj.slug}/view`, 'in-view', '/paper/' + P.obj.slug, `${P.obj.title}, on RuleDesk:`);
await test(`/paper/${P.desc.slug}/view`, 'in-view-long', '/paper/' + P.desc.slug);
await as('admin'); await go('/paper/zz-draft', NEW); const dt = await js('return document.body.innerText');
ok(/A made-up draft paper/.test(dt) && (await js(`return ${BTN}.length+document.querySelectorAll('[aria-label^="Share on"]').length`)) === 0, 'draft opens for the admin without share buttons', dt?.slice(0, 300)); await shot(`${SHARD}-ad-draft`, false);
if (SHARD === 'laptop') for (const [k, v] of Object.entries(P)) { // what a link preview reads
  const h = await (await fetch(`${NEW}/paper/${v.slug}`, { headers: { 'user-agent': 'WhatsApp/2.23.20.0' } })).text(); const head = h.slice(0, h.indexOf('</head>'));
  const m = Object.fromEntries([...head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)"/g)].map((x) => [x[1], x[2]]));
  ok(m['og:title'] && m['og:url'] === `https://ruledesk.in/paper/${v.slug}` && m['og:image'] === 'https://ruledesk.in/icons/icon-512.png' && m['og:description'] === m.description, `preview ${k}`, m);
  console.log('preview', k, '|', m['og:title'], '|', m['og:description'], '|', /<title>([^<]*)/.exec(head)?.[1]); }
const er = [...errors.new, ...errors.old].filter((e) => !/\/view Error: HTTP 403/.test(e)); ok(er.length === 0, 'no console errors (the PDF itself has no file here)', er.slice(0, 5));
console.log(`${SHARD}: ${n} checks, ${bad} failed, finished`);
ws.close(); chrome.kill(); process.exit(0);
