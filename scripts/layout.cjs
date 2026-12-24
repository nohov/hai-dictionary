// Opens every screen at every size, with awkward data, and reports anything cut off, covered or unreachable.
// Run both halves: PART=0 npx electron scripts/layout.cjs <screenshot folder>, then PART=1
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const shots = process.argv.at(-1);
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'hai-layout-'))); // never touches real cards
for (const x of ['disable-backgrounding-occluded-windows', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(x);
require('../electron/main.cjs');
const SIZES = [[480, 400], [480, 800], [600, 500], [700, 560], [821, 600], [1100, 720], [1440, 900], [2560, 1300]]; // 480x400 is the smallest window, at every interface size
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs in the page. */
function inspect() {
  const out = new Set(), W = innerWidth, H = innerHeight, name = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(' ').slice(0, 3).join('.')} "${(e.ariaLabel || e.innerText || '').trim().slice(0, 24).replace(/\n/g, ' ')}"`;
  if (document.documentElement.scrollWidth > W) out.add('page scrolls sideways');
  const dialog = [...document.querySelectorAll('.t-dialog,.find,.study')].filter((e) => e.checkVisibility()).at(-1);
  for (const e of document.querySelectorAll('#root *, .t-dialog *, .t-popup *')) {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const c = getComputedStyle(e), b = e.getBoundingClientRect();
    if (!b.width || !b.height) continue;
    if (e.clientWidth && e.scrollWidth > e.clientWidth + 1 && !e.closest('svg,.t-table,.t-slider,.t-radio-group') && c.overflowX !== 'visible' && c.textOverflow !== 'ellipsis' && e.tagName !== 'INPUT') out.add(`cut off or scrolls sideways by ${e.scrollWidth - e.clientWidth}: ${name(e)} because of ${name([...e.querySelectorAll('*')].filter((x) => x.getBoundingClientRect().right > b.left + e.clientWidth + 1).at(-1) ?? e)}`);
    if (!e.matches('button,input:not([type=file]):not([type=checkbox]):not([type=radio]),.pad,a,.t-switch,.t-radio-button')) continue;
    if (dialog && !dialog.contains(e)) continue;
    let scrolls = false; for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) { scrolls = true; break; }
    if (b.right > W + 1 || b.left < -1) out.add(`off the side: ${name(e)}`);
    if (!scrolls && (b.bottom > H + 1 || b.top < -1)) out.add(`off the top or bottom, no scrolling: ${name(e)}`);
    if (Math.min(b.width, b.height) < 24 && !e.matches('.lk,a,input')) out.add(`target ${Math.round(b.width)}x${Math.round(b.height)}: ${name(e)}`);
    const x = b.left + b.width / 2, y = b.top + b.height / 2, hit = document.elementFromPoint(x, y);
    if (!scrolls && hit && !e.disabled && !e.contains(hit) && !hit.closest('.t-popup') && !hit.contains(e)) out.add(`covered by ${name(hit)}: ${name(e)}`);
  }
  const main = document.querySelector('article,.text,.face,.page,.quick .scroll'), m = main?.getBoundingClientRect();
  if (m && !dialog && (m.width < 200 || m.height < 120)) out.add(`main area only ${Math.round(m.width)}x${Math.round(m.height)}`);
  return [...out];
}
app.whenReady().then(async () => {
  setTimeout(() => { console.log('FAIL timed out'); app.exit(1); }, 58000);
  await sleep(500);
  const win = BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('quick')), dbg = win.webContents.debugger;
  const js = (c) => win.webContents.executeJavaScript(c, true), cmd = async (c) => { win.webContents.send('cmd', c); await sleep(150); };
  const click = async (s, label = '') => { const ok = await js(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(s)})].find(x=>(x.ariaLabel||x.innerText).trim().startsWith(${JSON.stringify(label)}));e?.click();return !!e})()`); if (!ok) console.log('could not click', s, label); await sleep(300); };
  const type = async (s) => { await cmd('search'); await js(`document.querySelector('.q input').select()`); await win.webContents.insertText(s); await sleep(350); };
  const press = async (keyCode) => { for (const t of ['keyDown', 'keyUp']) win.webContents.sendInputEvent({ type: t, keyCode }); await sleep(250); };
  win.webContents.on('console-message', (e) => { if (e.level === 'error') console.log('  console:', e.message.slice(0, 300)); });
  while (!(await js(`!!document.querySelector('.hello')`))) await sleep(100);
  dbg.attach();
  const long = 'Business Chinese vocabulary from chapter 14';
  const word = { s: '不管三七二十一', t: '不管三七二十一', p: 'bu4 guan3 san1 qi1 er4 shi2 yi1', d: 'regardless of the consequences/recklessly relying on a hopelessly optimistic forecast' };
  const sentence = '我每天早上都去图书馆学习中文，因为那里比我家安静得多，而且我的朋友们也常常在那里看书、写作业和准备考试。';
  const cards = [...Array(60)].map((_, i) => ({ ...word, id: i ? `x${i}|x|x` : `${word.t}|${word.s}|${word.p}`, cat: i % 2 ? long : 'Unfiled', due: 0, added: 1 }));
  cards.push({ id: 's', s: sentence, t: sentence, p: 'wo3 mei3 tian1 zao3 shang5 dou1 qu4 tu2 shu1 guan3 xue2 xi2 zhong1 wen2', d: 'Every morning I go to the library to study Chinese because it is much quieter than my home.', word: '学习|学习|xue2 xi2', cat: '句子', due: 0, added: 1 });
  await js(`localStorage.cards=${JSON.stringify(JSON.stringify(cards))};localStorage.cats=${JSON.stringify(JSON.stringify(['Unfiled', long, '句子', ...[...Array(27)].map((_, i) => `Class, week ${i + 1}`)]))};localStorage.settings=${JSON.stringify(JSON.stringify({ theme: 'light', listWidth: 520 }))};for(const key of ['cards','cats','settings'])dispatchEvent(new StorageEvent('storage',{key}))`);
  let total = 0, count = 0;
  const sweep = async (state) => {
    if (process.env.PART && count++ % 2 !== +process.env.PART) return;
    const seen = new Map();
    for (const [width, height] of SIZES) {
      await dbg.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(110);
      for (const p of await js(`(${inspect})()`)) seen.set(p, [...(seen.get(p) ?? []), `${width}x${height}`]);
      fs.writeFileSync(path.join(shots, `${state}-${String(width).padStart(4, '0')}x${height}.png`), Buffer.from((await dbg.sendCommand('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    }
    await dbg.sendCommand('Emulation.clearDeviceMetricsOverride'); await sleep(80);
    total += seen.size; console.log(seen.size ? `${state}:` : `${state}: ok`); for (const [p, at] of seen) console.log(`  - ${p}  [${at.length === SIZES.length ? 'all sizes' : at.join(' ')}]`);
  };
  await sweep('hello');
  await js(`document.querySelector('.app').className='app win'`); await sweep('windows'); await js(`document.querySelector('.app').className='app mac'`);
  await type('学习'); await sleep(400); await sweep('entry');
  await type('不管三七二十一'); await sleep(300); await sweep('longword');
  await type('zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'); await sweep('nomatch');
  await cmd('find'); await sweep('draw'); await click('.find .t-radio-button', 'Parts'); await sweep('parts'); await cmd('find');
  await type('学习'); await click('.entry button', 'Practice'); await sleep(300); await sweep('practice'); await press('Escape');
  await cmd('settings'); await sweep('settings'); await press('Escape');
  await cmd('history'); await sweep('history');
  await cmd('reader'); await click('.page button', 'Paste text'); await sweep('paste');
  await js(`(()=>{const set=(e,v)=>{Object.getOwnPropertyDescriptor(e.constructor.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}))};set(document.querySelector('.t-dialog input'),'A very long document title that keeps going 很长的标题 and going');set(document.querySelector('.t-dialog textarea'),${JSON.stringify(Array(12).fill(sentence).join('\n'))})})()`); await sleep(100);
  await click('.t-dialog button', 'Read'); await sleep(300); await press('Right'); await press('Right'); await sweep('reader');
  await click('.rbar button', 'View'); await sweep('view'); await js(`(()=>{const v={...JSON.parse(localStorage.settings),readerPinyin:'all',readerSize:40};localStorage.settings=JSON.stringify(v);dispatchEvent(new StorageEvent('storage',{key:'settings'}))})()`); await click('.rbar button', 'View'); await sweep('pinyin');
  await click('.rbar button', 'Documents'); await sweep('documents');
  await cmd('cards'); await sweep('cards'); await click('.t-table tbody .t-checkbox'); await sweep('selected');
  await click('.page button', 'New category'); await sweep('newcat'); await press('Escape');
  await click('.side button', long); await click('.page button', 'Study'); await click('.answer button', 'Show answer'); await sweep('study'); await press('Escape');
  await click('.side button', '句子'); await click('.page button', 'Study'); await click('.answer button', 'Show answer'); await sweep('sentence');
  console.log(total ? `${total} problems` : 'ALL SCREENS FIT', `${Math.round(process.uptime())} s`); app.exit(total ? 1 : 0);
});
