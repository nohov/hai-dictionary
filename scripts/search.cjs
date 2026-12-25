// Checks loose typing and search by meaning in the real app. Run: npx electron scripts/search.cjs <screenshot folder>
const { app, BrowserWindow } = require('electron'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), out = process.argv.at(-1);
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'hai-search-')));
require('../electron/main.cjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0;
const ok = (n, v, got = '') => { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', n, v ? '' : JSON.stringify(got).slice(0, 300)); };
app.whenReady().then(async () => {
  setTimeout(() => { console.log('FAIL timed out'); app.exit(1); }, 50000);
  await sleep(500); const win = BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('quick')), js = (c) => win.webContents.executeJavaScript(c, true); win.setSize(1360, 900);
  win.webContents.on('console-message', (e) => { if (e.level === 'error') { bad++; console.log('  error:', e.message.slice(0, 300)); } });
  const until = async (c, n = 80) => { for (let i = 0; i < n; i++) { if (await js(c).catch(() => false)) return true; await sleep(60); } return false; };
  const type = async (q) => { await js(`(()=>{const i=document.querySelector('.q input');i.focus();i.select()})()`); await win.webContents.insertText(q); await sleep(150); };
  const top = (n) => `[...document.querySelectorAll('.list .row')].slice(0,${n}).map((r)=>r.innerText).join('|')`, list = `document.querySelector('.list').innerText`;
  await until(`!!document.querySelector('.q input')`);
  for (const [q, s, note] of [['freind', '朋友', 'friend'], ['xihaun', '喜欢', 'xǐ huan'], ['sanghai', '上海', 'Shàng hǎi'], ['nh', '你好', ''], ['喜huan', '喜欢', '']]) { await type(q); ok(`${q} finds ${s}`, await until(`${top(4)}.includes('${s}')&&document.querySelector('.lhead').innerText.includes('${note}')`), await js(list)); if (q === 'freind') fs.writeFileSync(path.join(out, 'search-typo.png'), (await win.webContents.capturePage()).toPNG()); }
  for (const [q, s] of [['feeling homesick', '想家'], ['birthday caek', '生日蛋糕'], ['someone who cuts hair', '理发']]) { await type(q); const t = Date.now(); ok(`"${q}" finds ${s}`, await until(`${top(6)}.includes('${s}')`, 150), await js(list)); console.log('  after', Date.now() - t, 'ms'); await until(`!!document.querySelector('article')`); }
  await sleep(300); fs.writeFileSync(path.join(out, 'search-meaning.png'), (await win.webContents.capturePage()).toPNG());
  await type('extemporaneous'); ok('a word from the translation tables names its source', await until(`!!document.querySelector('.list .row')`));
  await type('即兴的'); ok('its link leads to the English page', await until(`[...document.querySelectorAll('article a.src')].some((a)=>/wiktionary.org.wiki.[a-z]+#English/.test(a.href))`), await js(`[...document.querySelectorAll('article a.src')].map((a)=>a.href)`));
  await type('qqvv'); await sleep(300); ok('nonsense finds nothing', !(await js(`!!document.querySelector('.list .row')`)));
  console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); app.exit(bad ? 1 : 0);
});
