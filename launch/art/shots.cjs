// Takes the website's app pictures from the built app, light and dark, off screen. Run after vite build:
// npx electron launch/art/shots.cjs <folder>, then convert the PNGs to launch/shots/*.webp
const { app, BrowserWindow, protocol, net } = require('electron'), fs = require('fs'), os = require('os'), path = require('path'), { pathToFileURL } = require('url');
const dist = path.join(__dirname, '../../dist'), out = process.argv[2], wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.dock?.hide(); app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'hai-shots-')));
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.whenReady().then(async () => {
  protocol.handle('app', (r) => net.fetch(pathToFileURL(path.join(dist, decodeURIComponent(new URL(r.url).pathname))).toString()));
  const win = new BrowserWindow({ show: false, width: 1200, height: 760, useContentSize: true, webPreferences: { offscreen: true } }), wc = win.webContents, js = (x) => wc.executeJavaScript(x, true);
  wc.debugger.attach(); const cdp = (m, p) => wc.debugger.sendCommand(m, p);
  const click = async (s, label = '') => { if (!(await js(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(s)})].find(x=>(x.ariaLabel||x.innerText).trim().startsWith(${JSON.stringify(label)}));e?.click();return !!e})()`))) console.log('missing', s, label); await wait(350); };
  const card = (t, s, p, d, cat) => ({ id: `${t}|${s}|${p}`, s, t, p, d, cat, due: 0, added: 1 });
  for (const theme of ['light', 'dark']) {
    const snap = async (name) => { await wait(400); fs.writeFileSync(path.join(out, `${name}${theme === 'dark' ? '-dark' : ''}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
    await wc.loadURL('app://hai/index.html'); await wait(1200);
    await js(`localStorage.clear();Object.assign(localStorage,${JSON.stringify(Object.fromEntries(Object.entries({ settings: { theme, hsk: 2, readerPinyin: 'new' }, cats: ['Unfiled', 'Reading', 'HSK 3', 'Food'], lastCat: 'Reading', cards: [card('安靜', '安静', 'an1 jing4', 'quiet/peaceful/calm', 'Reading'), card('窗戶', '窗户', 'chuang1 hu5', 'window', 'Reading'), card('習慣', '习惯', 'xi2 guan4', 'habit', 'Reading'), card('蘋果', '苹果', 'ping2 guo3', 'apple', 'Food')] }).map(([k, v]) => [k, JSON.stringify(v)])))});0`);
    await wc.loadURL('app://hai/index.html'); await wait(1300); await cdp('Emulation.setDeviceMetricsOverride', { width: 1200, height: 760, deviceScaleFactor: 2, mobile: false }); await wc.insertCSS('.get{display:none!important}.nav.last{margin-top:auto!important}');
    await js(`document.querySelector('.q input').focus()`); await wc.insertText('xihuan'); await wait(900); await snap('main');
    await click('.top button', 'Find a character'); const b = await js(`(({x,y,width})=>({x,y,width}))(document.querySelector('.pad').getBoundingClientRect())`), at = ([x, y]) => ({ x: Math.round(b.x + (x - 170) * b.width / 478), y: Math.round(b.y + (y - 333) * b.width / 478) });
    for (const l of [[[340, 462], [340, 555], [328, 602], [345, 605], [380, 630], [437, 660]], [[275, 529], [385, 529], [385, 560], [375, 630], [365, 700]], [[450, 460], [572, 460], [490, 520], [505, 570], [520, 640], [533, 690], [530, 720], [515, 728], [463, 692]], [[448, 532], [566, 532]]]) { wc.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...at(l[0]) }); for (const p of l.slice(1)) { wc.sendInputEvent({ type: 'mouseMove', modifiers: ['leftButtonDown'], ...at(p) }); await wait(12); } wc.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...at(l.at(-1)) }); await wait(150); }
    await wait(900); await snap('draw'); await click('.find button', 'Close');
    await click('.side button', 'Reader'); if (theme === 'light') { await click('.blank button', 'Paste text'); await js(`(()=>{const e=document.querySelector('.t-dialog textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,${JSON.stringify('周末的图书馆\n我家旁边有一个小图书馆。每个周末，我都会带一本书去那里坐一个下午。\n图书馆很安静，窗户外面有几棵大树。有时候我会看见一只黑色的猫在树下睡觉。\n刚开始学习中文的时候，我一页书要看一个小时。现在我已经习惯了，遇到不认识的字也不害怕。\n老师说，读书就像走路，走得慢没关系，重要的是不要停下来。')});e.dispatchEvent(new Event('input',{bubbles:true}))})()`); await wait(150); await click('.t-dialog button', 'Read'); } else await click('.doc button');
    await wait(500); await js(`document.querySelector('.text').focus()`); for (let i = 0; i < 60 && !(await js(`document.querySelector('aside h1')?.innerText.startsWith('窗户')`)); i++) { for (const type of ['keyDown', 'keyUp']) wc.sendInputEvent({ type, keyCode: 'Right' }); await wait(60); } await snap('reader');
    await click('.side button', 'Reading'); await click('.page button', 'Study'); for (let i = 0; i < 9 && (await js(`document.querySelector('.study .han').innerText`)) !== '安静'; i++) { await click('.rbar button', 'Stop'); await click('.page button', 'Study'); } await click('.answer button', 'Show'); await snap('study'); await click('.rbar button', 'Stop');
  }
  app.exit();
}).catch((e) => { console.error(e); app.exit(1); });
