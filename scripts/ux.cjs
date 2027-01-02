// Checks behavior that is easy to break without noticing: focus, place keeping, interruptions, live theme changes, interface size.
// Run: npx electron scripts/ux.cjs
const { app, BrowserWindow, Menu, clipboard } = require('electron');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hai-ux-'));
app.setPath('userData', dir); // never touches real cards
for (const x of ['disable-backgrounding-occluded-windows', 'disable-renderer-backgrounding'])
  app.commandLine.appendSwitch(x);
require('../electron/main.cjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  meta = process.platform === 'darwin' ? 'meta' : 'control';
let bad = 0;
const check = (name, ok, got = '') => {
  if (!ok) bad++;
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(got));
};
app.whenReady().then(async () => {
  process.on('unhandledRejection', (e) => check('no errors in the main process', false, e.message));
  process.on('uncaughtException', (e) => check('no errors in the main process', false, e.message));
  setTimeout(() => {
    console.log('FAIL timed out');
    app.exit(1);
  }, 55000);
  await sleep(500);
  const win = BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('quick')),
    quick = BrowserWindow.getAllWindows().find((w) => w !== win);
  win.webContents.on('console-message', (e) => {
    if (e.level === 'error') check('no console errors', false, e.message.slice(0, 200));
  });
  const js = (c, w = win) => w.webContents.executeJavaScript(c, true),
    text = (s) => js(`document.querySelector(${JSON.stringify(s)})?.innerText ?? ''`);
  const cmd = async (c) => {
    win.webContents.send('cmd', c);
    await sleep(200);
  };
  const press = async (keyCode, modifiers = []) => {
    for (const type of ['keyDown', 'keyUp'])
      win.webContents.sendInputEvent({ type, keyCode, modifiers });
    await sleep(120);
  };
  const click = async (s, label = '') => {
    const ok = await js(
      `(()=>{const e=[...document.querySelectorAll(${JSON.stringify(s)})].find(x=>(x.ariaLabel||x.innerText).trim().startsWith(${JSON.stringify(label)}));e?.focus();e?.click();return !!e})()`,
    );
    await sleep(250);
    return ok;
  };
  const type = async (s) => {
    await cmd('search');
    await js(`document.querySelector('.q input').select()`);
    await win.webContents.insertText(s);
    await sleep(300);
  };
  const put = (k, v) =>
    js(
      `localStorage[${JSON.stringify(k)}]=${JSON.stringify(JSON.stringify(v))};dispatchEvent(new StorageEvent('storage',{key:${JSON.stringify(k)}}))`,
    );
  const setting = async (o) => {
    await put('settings', { ...JSON.parse(await js(`localStorage.settings||'{}'`)), ...o });
    await sleep(300);
  };
  while (!(await js(`!!document.querySelector('.hello')`))) await sleep(100);
  await setting({ theme: 'light' });
  win.setSize(1100, 720);

  await click('.side button', 'History');
  check(
    'sidebar keeps keyboard focus after use',
    await js(`document.activeElement.ariaLabel==='History'`),
    await js('document.activeElement.tagName'),
  );
  await cmd('settings');
  await js(
    `(()=>{const r=[...document.querySelectorAll('.t-dialog .t-radio-button')].find(x=>x.innerText==='Kai');window.kai=r;r.click()})()`,
  );
  await sleep(200);
  check('settings controls are not rebuilt when used', await js('window.kai.isConnected'));
  await press('Escape');
  await sleep(300);

  await type('海');
  await sleep(2300);
  await type('学习');
  await cmd('back');
  check(
    'Back returns to the last word you read',
    (await text('.entry h1')).startsWith('海'),
    await text('.entry h1'),
  );
  await type('学习');
  await sleep(500);
  const ink = () =>
    js(
      `(()=>{const p=[...document.querySelectorAll('.grid svg path')].map(x=>getComputedStyle(x).stroke+getComputedStyle(x).fill);return p.some(x=>/255, 255, 255/.test(x))})()`,
    );
  await setting({ theme: 'dark' });
  await sleep(500);
  check('stroke diagrams follow a theme change', await ink());
  await setting({ theme: 'light' });
  await sleep(300);

  await cmd('save');
  await sleep(200);
  check(
    'a saved card can be removed from its entry',
    (await click('.entry button', 'Choose deck')) &&
      (await js(
        `[...document.querySelectorAll('.t-dropdown__item')].some(x=>x.innerText.includes('Remove'))`,
      )),
  );
  if (
    await js(
      `(()=>{const e=[...document.querySelectorAll('.t-dropdown__item')].find(x=>x.innerText.includes('Remove'));e?.click();return !!e})()`,
    )
  ) {
    await sleep(200);
    check('remove works', (await js('JSON.parse(localStorage.cards).length')) === 0);
    await click('.t-message button', 'Undo');
    check('remove can be undone', (await js('JSON.parse(localStorage.cards).length')) === 1);
  }

  const pickDeck = async (label) => {
      await js(`document.querySelector('.entry .pair button:last-child').click()`);
      await sleep(250);
      await js(
        `[...document.querySelectorAll('.t-dropdown__item')].filter(x=>x.checkVisibility()).find(x=>x.innerText.startsWith(${JSON.stringify(label)}))?.click()`,
      );
      await sleep(300);
    },
    cat = (s) => js(`JSON.parse(localStorage.cards).find(c=>c.s===${JSON.stringify(s)})?.cat`);
  const name = async (s) => {
    await js(`document.querySelector('.t-dialog input').focus()`);
    await win.webContents.insertText(s);
    await sleep(100);
    await click('.t-dialog button', 'Create');
    await sleep(400);
  };
  await type('海洋');
  await pickDeck('New deck');
  await name('Travel');
  check(
    'a new deck can be made while saving',
    (await cat('海洋')) === 'Travel',
    await js('localStorage.cards'),
  );
  await type('朋友');
  check(
    'the save button names the last deck used',
    (await text('.entry .pair')).includes('Save to Travel'),
    await text('.entry .pair'),
  );
  await cmd('save');
  check('the next word goes to the last deck used', (await cat('朋友')) === 'Travel');
  await click('.decks button', 'New deck');
  await name('Food');
  await type('苹果');
  await cmd('save');
  check(
    'a deck made in the sidebar is used next',
    (await cat('苹果')) === 'Food',
    await cat('苹果'),
  );
  await cmd('cards');
  await click('.side button', 'Food');
  await click('.page button', 'More');
  await js(
    `[...document.querySelectorAll('.t-dropdown__item')].filter(x=>x.checkVisibility()).find(x=>x.innerText==='Delete deck')?.click()`,
  );
  await sleep(300);
  check(
    'deleting a deck keeps its cards',
    (await cat('苹果')) === 'Unfiled' && !(await text('.cats')).includes('Food'),
  );
  await click('.t-message button', 'Undo');
  check(
    'and can be undone',
    (await cat('苹果')) === 'Food' && (await text('.cats')).includes('Food'),
  );

  await cmd('reader');
  await click('.blank button', 'Paste text');
  await js(
    `(()=>{const e=document.querySelector('.t-dialog textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,${JSON.stringify(Array.from({ length: 120 }, (_, i) => `第${i}段。我每天都去图书馆学习中文。`).join('\n'))});e.dispatchEvent(new Event('input',{bubbles:true}))})()`,
  );
  await sleep(100);
  await click('.t-dialog button', 'Read');
  await sleep(300);
  await js(`document.querySelector('.text').scrollTo(0,2500)`);
  await sleep(250);
  await cmd('dict');
  await cmd('reader');
  await sleep(300);
  check(
    'the reader keeps your document and place',
    (await js(`document.querySelector('.text')?.scrollTop ?? -1`)) > 1500,
    await js(`document.querySelector('.text')?.scrollTop ?? -1`),
  );
  check('new readers are asked for their level', await click('.rbar button', 'Set your level'));
  await press('Escape');

  const one = (i, cat) => ({
    id: `x${i}|x|x`,
    s: '学习',
    t: '學習',
    p: 'xue2 xi2',
    d: 'to learn',
    cat,
    due: 0,
    added: 1,
  });
  await put(
    'cards',
    Array.from({ length: 130 }, (_, i) => one(i, i < 60 ? 'A' : 'B')),
  );
  await put('cats', ['Unfiled', 'A', 'B', 'Empty']);
  await cmd('cards');
  await sleep(200);
  await click('.t-pagination__number', '3');
  await sleep(200);
  await click('.side button', 'A');
  check(
    'a category opens on its first page',
    (await js(`document.querySelectorAll('.t-table tbody tr').length`)) === 50,
    await js(`document.querySelectorAll('.t-table tbody tr').length`),
  );
  await click('.page button', 'Study');
  await js(`window.said=0;speechSynthesis.speak=()=>{said++};0`);
  await cmd('play');
  // A computer without a Chinese voice shows how to install one instead of speaking
  check(
    'Listen shortcut works while studying',
    await js(`said === 1 || /voice/i.test(document.querySelector('.t-message')?.innerText ?? '')`),
  );
  const y = () => js(`document.querySelector('.study .han')?.getBoundingClientRect().top`),
    y0 = await y();
  await press('Space');
  check('the word stays put when the answer shows', Math.abs((await y()) - y0) < 1, [
    y0,
    await y(),
  ]);
  win.webContents.send('word', '學習|学习|xue2 xi2');
  await sleep(300);
  check(
    'opening a word from the quick panel ends studying cleanly',
    !(await js(`!!document.querySelector('[inert]')`)) &&
      (await text('.entry h1')).startsWith('学习'),
    await js(`!!document.querySelector('[inert]')`),
  );

  const w0 = await js('innerWidth'),
    q0 = quick.getSize()[0];
  await setting({ zoom: 1.3 });
  await sleep(200);
  check('interface size changes', Math.abs((await js('innerWidth')) - w0 / 1.3) < 4, [
    w0,
    await js('innerWidth'),
  ]);
  check('quick panel grows with it', quick.getSize()[0] > q0 * 1.25, quick.getSize());
  win.setSize(200, 200);
  await sleep(200);
  check(
    'window cannot get too small for that size',
    (await js('innerWidth')) >= 478,
    await js('innerWidth'),
  );
  await cmd('zoomreset');
  await sleep(200);
  await cmd('settings');
  await js(`document.querySelector('.keys').focus()`);
  await press('J', ['control', 'alt']);
  await press('Escape');
  await sleep(100);
  check(
    'shortcuts are recorded by pressing them',
    /Alt\+J/.test(
      fs.existsSync(path.join(dir, 'shortcuts.json'))
        ? fs.readFileSync(path.join(dir, 'shortcuts.json'), 'utf8')
        : '',
    ),
    await js('document.activeElement.outerHTML.slice(0,200)'),
  );
  win.setBounds({ x: 120, y: 90, width: 900, height: 640 });
  await sleep(700);
  const saved = fs.existsSync(path.join(dir, 'window.json'))
    ? JSON.parse(fs.readFileSync(path.join(dir, 'window.json'), 'utf8'))
    : {};
  check('window size is remembered', saved.width === 900 && saved.height === 640, saved);
  const lookup = () => {
    Menu.getApplicationMenu()
      .items.flatMap((i) => i.submenu.items)
      .find((i) => i.label === 'Quick Lookup')
      .click();
    return sleep(400);
  }; // the same function the global shortcut calls
  await lookup();
  check('quick lookup opens with whatever is on the clipboard', quick.isVisible());
  quick.hide();
  clipboard.readText = async () => ' 图书馆 ';
  await lookup();
  check(
    'quick lookup finds copied Chinese',
    (await js(`document.querySelector('.entry h1')?.innerText ?? ''`, quick)).startsWith('图书馆'),
  );
  quick.focus();
  await sleep(200);
  if (quick.isFocused()) {
    await lookup();
    check('pressing it again closes it', !quick.isVisible());
  }
  await win.loadURL('app://hai/index.html?view=settings');
  await sleep(1800);
  check(
    'a menu command with no window open still works',
    await js(`!!document.querySelector('.t-dialog') && !!document.querySelector('.hello')`),
  );
  console.log(bad ? `${bad} FAILED` : 'ALL PASSED', `${Math.round(process.uptime())} s`);
  app.exit(bad ? 1 : 0);
});
