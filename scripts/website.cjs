// Checks the built website in a real browser window: looks words up, draws a character, tries narrow and wide sizes.
// Run after the site is built: npx electron scripts/website.cjs [screenshot folder]
const { app, BrowserWindow } = require('electron'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../launch/site'), out = process.argv[2], TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let failed = 0, block = '';
const ok = (name, pass, more = '') => { if (!pass) failed++; console.log(pass ? 'ok   ' : 'FAIL ', name, pass ? '' : JSON.stringify(more)); };
app.dock?.hide(); // nothing shows on the Mac
app.whenReady().then(async () => {
  const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(root) || !fs.existsSync(f) || (block && f.includes(block))) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const url = `http://127.0.0.1:${server.address().port}/`, win = new BrowserWindow({ show: false, width: 1440, height: 900, useContentSize: true, webPreferences: { offscreen: true, backgroundThrottling: false } }), wc = win.webContents, js = (x) => wc.executeJavaScript(x, true);
  wc.on('console-message', (e) => { if (e.level === 'error' && !block) ok('no page errors', false, e.message); });
  const size = async (w, h) => { win.setContentSize(w, h); await wait(500); };
  const snap = async (name) => { if (!out) return; await wait(250); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, name + '.png'), (await wc.capturePage()).toPNG()); };
  const until = async (x) => { for (let i = 0; i < 60; i++) { if (await js(x)) return true; await wait(100); } return false; };
  const type = async (v) => { await js(`q.focus(); q.select()`); await wc.insertText(v); await wait(60); };
  const first = `document.querySelector('#entry .han')?.innerText`;
  await wc.loadURL(url); await wait(400); await snap('1440');
  ok('shows a word before anything loads', await js(`${first} === '海'`));
  for (const [q, want] of [['xihuan', '喜欢'], ['ocean', '海洋'], ['学习', '学习'], ['ni3hao3', '你好'], ['zaoshang hao', '早上好'], ['我喜欢海', '喜欢']]) { await type(q); ok(`${q} finds ${want}`, await until(`[...document.querySelectorAll('#hits .rh')].slice(0,4).some((x) => x.innerText === '${want}')`), await js(`entry.innerText + hits.innerText.slice(0,200)`)); }
  for (const [q, want] of [['house', '房子'], ['China', '中国'], ['shoes', '鞋'], ['song', '歌'], ['I love you', '爱']]) { await type(q); ok(`${q} finds ${want}`, await until(`[...document.querySelectorAll('#hits .rh')].slice(0,4).some((x) => x.innerText === '${want}')`)); }
  await type('song'); await until(`${first} === '送'`); await js("document.querySelector('#status button').click()"); ok('song switches to English', await until(`${first} === '歌'`)); await snap('switch');
  await type('xihuan'); await until(`${first} === '喜欢'`); await snap('search');
  await type('hai'); await until(`document.querySelectorAll('#hits>div').length > 3 && ${first} !== '喜欢'`); const before = await js(first);
  for (const t of ['keyDown', 'keyUp']) wc.sendInputEvent({ type: t, keyCode: 'Down' }); await wait(100);
  ok('down arrow moves to the next match', await js(`document.querySelector('#hits [aria-selected=true]').dataset.i === '1'`) && before !== await js(first)); ok('page did not scroll', (await js('scrollY')) === 0);
  await type('<img src=x>'); await wait(200); ok('odd text is shown as text', await js(`!entry.querySelector('img') && entry.innerText.includes('<img')`), await js('entry.innerText'));
  const ink = async () => { const b = await js(`(({x,y,width})=>({x,y,width}))(pad.getBoundingClientRect())`), k = b.width / 240, at = ([x, y]) => ({ x: Math.round(b.x + x * k), y: Math.round(b.y + y * k) });
    for (const l of [[[50, 90], [190, 90]], [[120, 40], [112, 110], [45, 200]], [[122, 95], [150, 150], [200, 200]]]) { wc.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...at(l[0]) }); for (let i = 1; i < l.length; i++) for (let j = 1; j <= 6; j++) wc.sendInputEvent({ type: 'mouseMove', modifiers: ['leftButtonDown'], ...at([0, 1].map((n) => l[i - 1][n] + (l[i][n] - l[i - 1][n]) * j / 6)) }); wc.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...at(l.at(-1)) }); await wait(120); } };
  await js('draw.click()'); await until(`document.querySelector('#status').innerText.startsWith('Draw here')`); await ink();
  { const b = await js(`(({x,y,width})=>({x,y,width}))(pad.getBoundingClientRect())`), k = b.width / 478, at = ([x, y]) => ({ x: Math.round(b.x + (x - 170) * k), y: Math.round(b.y + (y - 333) * k) }); // 好 in four joined strokes
    ok('drawing finds 大 first', await until(`cands.querySelector('button')?.dataset.c === '大'`), await js('cands.innerText')); await js('clear.click()');
    for (const l of [[[340, 462], [340, 555], [328, 602], [345, 605], [380, 630], [437, 660]], [[275, 529], [385, 529], [385, 560], [375, 630], [365, 700]], [[450, 460], [572, 460], [490, 520], [505, 570], [520, 640], [533, 690], [530, 720], [515, 728], [463, 692]], [[448, 532], [566, 532]]]) { wc.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...at(l[0]) }); for (const p of l.slice(1)) wc.sendInputEvent({ type: 'mouseMove', modifiers: ['leftButtonDown'], ...at(p) }); wc.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...at(l.at(-1)) }); await wait(120); }
    ok('joined-up 好 comes first', await until(`cands.querySelector('button')?.dataset.c === '好'`), await js('cands.innerText')); await js('clear.click()'); await ink(); }
  ok('drawing finds 大', await until(`!!cands.querySelector('[data-c="大"]')`), await js('cands.innerText')); await snap('draw');
  await js(`cands.querySelector('[data-c="大"]')?.click()`); ok('picking looks it up', await until(`${first} === '大'`)); ok('pad closes', await js('drawing.hidden'));
  for (const [os, file] of [['Mac', 'mac.dmg'], ['Windows', 'setup.exe']]) { await js(`(() => { const b = document.querySelector('#go [data-os=${os}]'); b.addEventListener('click', (e) => e.preventDefault(), { once: true }); b.click(); })()`); ok(`${os} button gives a ${file} and shows its steps`, await js(`document.querySelector('#go [data-os=${os}]').href.endsWith('${file}') && ${os === 'Mac' ? "drag.open && drag.innerText.includes('Open Anyway')" : "!drag.open && steps.innerText.includes('Run anyway')"}`)); if (os === 'Mac') { for (const w of [320, 390, 1440]) { await size(w, 700); ok(`${w} wide: the Mac steps fit`, await js(`(() => { const r = drag.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && drag.scrollWidth <= drag.clientWidth; })()`)); } await size(1440, 900); await js(`drag.querySelector('button').click()`); ok('Got it closes the Mac steps', !(await js('drag.open'))); } }
  await js(`document.querySelectorAll('img').forEach((i) => i.loading = 'eager')`); await wait(500);
  ok('every picture loads', await js(`[...document.images].every((i) => i.complete && i.naturalWidth)`));
  for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [1024, 700], [1280, 720], [1920, 1080], [2560, 1300]]) {
    await size(w, h); await js(`scrollTo(0,0)`); await type('gaoxing'); await until(`${first} === '高兴'`);
    ok(`${w} wide: nothing runs off the side`, await js(`document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('h1,h2,p,.btn,.look,.look button:not(#drawing *),picture')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; })`)); await js('q.blur(),scrollTo(0,0)'); await snap(String(w));
    await js('draw.click()'); await wait(150); ok(`${w} wide: drawing fits`, await js(`drawing.scrollHeight <= drawing.clientHeight + 1 && pad.getBoundingClientRect().width >= 200`), await js(`[drawing.scrollHeight, drawing.clientHeight, pad.getBoundingClientRect().width]`)); if (w === 390) { await js(`scrollTo(0, document.querySelector('.look').offsetTop - 20)`); await snap('390-draw'); } await js('draw.click()');
  }
  for (const [w, h] of [[1440, 900], [390, 844]]) { await size(w, h); for (const [i, s] of ['.feature', '.feature:nth-of-type(3)', '.plain'].entries()) { await js(`document.querySelector('${s}').scrollIntoView()`); await snap(`${w}-below${i}`); } }
  await size(1200, 630); const css = await wc.insertCSS('html{overflow:hidden}.look{height:430px!important}nav a,.go,.small{display:none!important}.hero{padding-top:28px!important}'); await js('scrollTo(0,0)'); await type('xihuan'); await until(`${first} === '喜欢'`); await js('q.blur()'); await snap('og'); await wc.removeInsertedCSS(css);
  await size(390, 844); wc.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Mobile'); await wc.loadURL(url); ok('phones are offered the browser version first', await js(`go.querySelector('.btn:not(.ghost)').id === 'demo' && go.querySelectorAll('.btn:not(.ghost)').length === 1`)); await snap('phone');
  block = 'words.json'; await wc.loadURL(url); await type('hai'); ok('says so when the words cannot load', await until(`/did not load/.test(document.querySelector('#status').innerText)`), await js(`document.querySelector('#status').innerText`));
  console.log(failed ? `${failed} FAILED` : 'WEBSITE PASSED'); app.exit(failed ? 1 : 0);
}).catch((e) => { console.error(e); app.exit(1); });
