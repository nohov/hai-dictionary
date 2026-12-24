// Tests the built extension in Chromium. Run: node scripts/extension.smoke.mjs <chromium path> <folder with a.html> <screenshot folder>
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const [bin, web, shots] = process.argv.slice(2), ext = path.resolve('release/hai-browser-extension');
const server = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(readFileSync(path.join(web, 'a.html'))); }).listen(8971);
const chrome = spawn(bin, ['--headless=new', '--remote-debugging-port=9444', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'hai-ext-'))}`, `--load-extension=${ext}`, `--disable-extensions-except=${ext}`, '--no-first-run', '--window-size=700,500', 'http://localhost:8971/'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0;
const check = (n, ok, got) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(got)); };
const targets = async () => (await fetch('http://127.0.0.1:9444/json')).json();
async function attach(t) { const w = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { w.onopen = r; }); let n = 0; const wait = new Map(); w.onmessage = (m) => { const d = JSON.parse(m.data); wait.get(d.id)?.(d); }; const send = (method, params = {}) => new Promise((r) => { wait.set(++n, r); w.send(JSON.stringify({ id: n, method, params })); }); return { send, js: async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value }; }
setTimeout(() => { console.log('FAIL timed out'); chrome.kill(); process.exit(1); }, 40000).unref();
let list; for (let i = 0; i < 40; i++) { await sleep(250); list = await targets().catch(() => []); if (list.some((t) => t.url.includes('8971')) && list.some((t) => t.type === 'service_worker')) break; }
const page = await attach(list.find((t) => t.url.includes('8971')));
let back, id; // Chromium has background scripts of its own
for (const t of list.filter((x) => x.type === 'service_worker')) { const w = await attach(t); if ((await w.js('chrome.runtime.getManifest().name'))?.startsWith('Hai')) { back = w; id = new URL(t.url).host; } }
check('extension loads', !!back, list.map((t) => t.url));
await page.send('Page.enable'); await page.send('Page.reload'); await sleep(800); // tabs opened before the extension loads do not have it
await page.send('DOM.enable');
// The panel lives in a closed shadow root, which the debugger can still read
const panel = async () => { const { result } = await page.send('DOM.getDocument', { depth: -1, pierce: true }); const texts = []; const walk = (n, inside) => { if (n.nodeName === 'STYLE') return; if (inside && n.nodeType === 3) texts.push(n.nodeValue); (n.children ?? []).forEach((c) => walk(c, inside)); (n.shadowRoots ?? []).filter((s) => s.shadowRootType === 'closed').forEach((s) => walk(s, true)); }; walk(result.root, false); return texts.join(' '); };
const over = async (sel, i) => { const p = await page.js(`(()=>{const n=document.querySelector('${sel}').firstChild,r=new Range();r.setStart(n,${i});r.setEnd(n,${i + 1});const b=r.getBoundingClientRect();return [b.left+b.width*.7,b.top+b.height/2]})()`); await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p[0], y: p[1] }); };
const key = async (k) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, text: type === 'keyDown' && k.length === 1 ? k : undefined }); await sleep(200); };
const until = async (f) => { for (let i = 0; i < 50; i++) { const v = await f(); if (v) return v; await sleep(100); } };
await over('#a', 3); await until(async () => (await panel()).includes('yán')); let t = await panel(); if (!t) console.log('  direct lookup:', await page.js('document.caretPositionFromPoint(60,60)?.offsetNode?.data'), JSON.stringify((await page.send('DOM.getDocument', { depth: 3 })).result.root).length);
check('hover splits the sentence', t.startsWith('研究 ') && t.includes('yán') && !t.startsWith('研究生'), t);
writeFileSync(path.join(shots, 'ext-page.png'), Buffer.from((await page.send('Page.captureScreenshot')).result.data, 'base64'));
await key('s'); check('S saves', (await back.js(`chrome.storage.local.get('saved').then(v=>v.saved.map(x=>x.s).join())`)) === '研究'); check('shows saved', (await panel()).includes('Saved'), await panel());
await key('Escape'); check('Esc closes', !(await panel()), await panel());
await over('#c', 1); await until(async () => (await panel()).includes('library')); check('traditional text', (await panel()).includes('library'), await panel());
await key('Escape'); await over('#b', 2); await sleep(300); check('English is ignored', !(await panel()), await panel());
await over('#a', 0); await until(panel); await page.js(`document.querySelector('#i').focus()`); await key('s'); check('typing s in a box still types', (await page.js(`document.querySelector('#i').value`)).includes('s') && (await back.js(`chrome.storage.local.get('saved').then(v=>v.saved.length)`)) === 1);
await back.js(`chrome.storage.local.set({off:true})`); await sleep(150); await over('#c', 0); await sleep(300); check('can be turned off', !(await panel()), await panel()); await back.js(`chrome.storage.local.set({off:false})`);
await fetch(`http://127.0.0.1:9444/json/new?chrome-extension://${id}/popup.html`, { method: 'PUT' }); await sleep(600);
const pop = await attach((await targets()).find((x) => x.url.endsWith('popup.html'))); check('popup lists the word', (await pop.js('document.body.innerText')).includes('研究') && (await pop.js(`document.getElementById('note').textContent`)).startsWith('1 saved word.'), await pop.js('document.body.innerText'));
const link = await pop.js(`new Promise(async r=>{chrome.tabs.create=o=>r(o.url);document.getElementById('send').click()})`); check('sends a link the app accepts', new URL(link).searchParams.getAll('w')[0] === '研究|研究|yan2 jiu1', link);
writeFileSync(path.join(shots, 'ext-popup.png'), Buffer.from((await pop.send('Page.captureScreenshot')).result.data, 'base64'));
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); chrome.kill(); server.close(); process.exit(bad ? 1 : 0);
