// Checks the guide pages: layout at phone and desktop width, working lookup, working links. Run: npx electron scripts/guides.cjs [screenshot folder]
const { app, BrowserWindow } = require('electron'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../launch/site'), out = process.argv[2], TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0; const ok = (n, v, got = '') => { if (!v) bad++; console.log(v ? 'ok   ' : 'FAIL ', n, v ? '' : JSON.stringify(got).slice(0, 300)); };
app.dock?.hide();
app.whenReady().then(async () => {
  const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r)); const url = `http://127.0.0.1:${server.address().port}/`;
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, useContentSize: true, webPreferences: { offscreen: true, backgroundThrottling: false } }), wc = win.webContents, js = (x) => wc.executeJavaScript(x, true);
  wc.on('console-message', (e) => { if (e.level === 'error') ok('no page errors', false, e.message); });
  const until = async (x) => { for (let i = 0; i < 100; i++) { if (await js(x).catch(() => false)) return true; await wait(100); } return false; };
  const snap = async (n) => { if (out) { await wait(200); fs.writeFileSync(path.join(out, `guide-${n}.png`), (await wc.capturePage()).toPNG()); } };
  const slugs = [...fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8').matchAll(/hai-dictionary\/([a-z-]+)\//g)].map((m) => m[1]), titles = new Set();
  for (const s of slugs) {
    await wc.loadURL(url + s + '/'); titles.add(await js('document.title'));
    for (const [w, h] of [[390, 844], [1440, 900]]) { win.setContentSize(w, h); await wait(300); ok(`${s} fits ${w}`, await js(`document.documentElement.scrollWidth <= innerWidth && document.querySelectorAll('h1').length === 1`), await js('document.documentElement.scrollWidth')); await js('scrollTo(0,0)'); await snap(`${s}-${w}`); if (w === 1440) { await js(`document.querySelector('.guide-page').scrollIntoView()`); await snap(`${s}-below`); } }
    const links = await js(`[...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => h.startsWith('${url}'))`); for (const l of new Set(links)) { const r = await fetch(l); if (!r.ok) ok(`${s} link ${l}`, false, r.status); }
  }
  ok('every page has its own title', titles.size === slugs.length);
  await wc.loadURL(url + 'draw-chinese-characters/'); ok('the pad is open', await until(`!drawing.hidden && /Draw here/.test(document.querySelector('#status').innerText)`), await js(`document.querySelector('#status').innerText`));
  await wc.loadURL(url + 'pleco-for-pc/'); await js('q.focus()'); await wc.insertText('xihaun'); ok('lookup works on a guide', await until(`document.querySelector('#entry .han')?.innerText === '喜欢'`), await js('entry.innerText'));
  await wc.loadURL(url + 'app/?kind=hok'); ok('Hokkien link opens in Hokkien', await until(`JSON.parse(localStorage.settings ?? '{}').kind === 'hok' && !!document.querySelector('.q input')`));
  await wc.loadURL(url); ok('home links to the guides', await js(`document.querySelectorAll('.guides a').length === ${slugs.length}`));
  console.log(bad ? `${bad} FAILED` : 'GUIDES PASSED'); app.exit(bad ? 1 : 0);
}).catch((e) => { console.error(e); app.exit(1); });
