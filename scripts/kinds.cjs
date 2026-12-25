// Checks the other kinds of Chinese and the source links in the real app. Run: npx electron scripts/kinds.cjs <screenshot folder>
const { app, BrowserWindow } = require('electron'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), out = process.argv.at(-1);
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'hai-kinds-')));
require('../electron/main.cjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0;
const ok = (n, v, got = '') => { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', n, v ? '' : JSON.stringify(got).slice(0, 300)); };
app.whenReady().then(async () => {
  setTimeout(() => { console.log('FAIL timed out'); app.exit(1); }, 50000);
  await sleep(500); const win = BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('quick')), js = (c) => win.webContents.executeJavaScript(c, true); win.setSize(1360, 900);
  win.webContents.on('console-message', (e) => { if (e.level === 'error') { bad++; console.log('  error:', e.message.slice(0, 300)); } });
  const until = async (c) => { for (let i = 0; i < 80; i++) { if (await js(c).catch(() => false)) return true; await sleep(60); } return false; };
  const type = async (q) => { await js(`(()=>{const i=document.querySelector('.q input');i.focus();i.select()})()`); await win.webContents.insertText(q); await sleep(250); };
  const kind = async (k) => { await js(`localStorage.setItem('settings', JSON.stringify({ ...JSON.parse(localStorage.settings ?? '{}'), kind: '${k}' })); dispatchEvent(new StorageEvent('storage', { key: 'settings' }))`); await sleep(100); };
  const shot = async (n) => { await sleep(400); fs.writeFileSync(path.join(out, `kinds-${n}.png`), (await win.webContents.capturePage()).toPNG()); };
  const first = `document.querySelector('.list .row')?.innerText`, entry = `document.querySelector('article').innerText`;
  await until(`!!document.querySelector('.q input')`); ok('start screen offers the choice', await until(`!!document.querySelector('.hello .learn')`)); await shot('start');
  await type('学习'); ok('Taiwan dictionary loads', await until(`!!document.querySelector('.moe .body')`)); ok('other kinds are listed', (await js(entry)).includes('Hokkien')); await shot('mandarin');
  const links = await js(`[...document.querySelectorAll('article a.src')].map((a) => a.href)`); ok('links to all four kinds of source', ['cc-cedict.org', 'wiktionary.org', 'dict.revised.moe.edu.tw', 'tatoeba.org'].every((h) => links.some((l) => l.includes(h))), links);
  const cards = await js(`[...document.querySelectorAll('article .defs')].every((d) => d.closest('.t-card').querySelector('a.src'))`); ok('every list of definitions has a source', cards);
  await type('囡仔'); ok('a Hokkien word with no Mandarin reading', await until(`${first}?.includes('Hokkien')`), await js(first)); await shot('hokkienword');
  await type('悶昏昏'); ok('a word defined only in Chinese', await until(`document.querySelector('.entry .moe .body')?.innerText.includes('心情沉悶')`));
  await type('sik6 faan6'); ok('Jyutping works without changing settings', await until(`${first}?.includes('食饭')`), await js(first));
  await kind('can'); await type('neihou'); ok('Cantonese search', await until(`${first}?.includes('nei5 hou2')`), await js(first)); await type('thank you'); ok('English still works', await until(`${first}?.includes('ze6')||document.querySelector('.list').innerText.includes('do1 ze6')`)); await type('食飯'); await until(`${entry}.includes('sik6')`); await shot('cantonese');
  await kind('hok'); await type('chiah-png'); ok('Hokkien search', await until(`${first}?.includes('食饭')`), await js(first)); await shot('hokkien');
  await kind('zhu'); await type('ㄒㄩㄝˊㄒㄧˊ'); ok('zhuyin search and display', await until(`${first}?.includes('ㄒㄩㄝˊ')`), await js(first)); await shot('zhuyin');
  await kind('cmn'); await js(`document.querySelector('[aria-label=Settings]').click()`); await sleep(400); await shot('settings');
  console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); app.exit(bad ? 1 : 0);
});
