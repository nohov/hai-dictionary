// Drives the real app. Run: npx electron scripts/smoke.cjs <fixtures folder> <screenshot folder>
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const [fix, shots] = process.argv.slice(-2);
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'hai-smoke-'))); // never touches real cards
for (const x of ['disable-backgrounding-occluded-windows', 'disable-renderer-backgrounding'])
  app.commandLine.appendSwitch(x); // keep drawing when another window covers this one
require('../electron/main.cjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, got = '') => {
  if (!ok) bad++;
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(got));
};
app.whenReady().then(async () => {
  setTimeout(() => {
    console.log('FAIL timed out');
    app.exit(1);
  }, 55000);
  await sleep(500);
  const win = BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('quick')),
    quick = BrowserWindow.getAllWindows().find((w) => w !== win);
  for (const [n, w] of [
    ['main', win],
    ['quick', quick],
  ])
    w.webContents.on('console-message', (e) => {
      if (['warning', 'error'].includes(e.level))
        console.log(`  [${n}] ${e.message.slice(0, 260)}`);
    });
  const js = (c, w = win) => w.webContents.executeJavaScript(c, true);
  const until = async (c, w = win, ms = 5000) => {
    for (const t = Date.now(); Date.now() - t < ms; await sleep(60)) {
      const v = await js(c, w);
      if (v) return v;
    }
    return false;
  };
  const press = async (keyCode, modifiers = [], w = win) => {
    for (const type of [
      'keyDown',
      ...(keyCode.length === 1 && !modifiers.length ? ['char'] : []),
      'keyUp',
    ])
      w.webContents.sendInputEvent({ type, keyCode, modifiers });
    await sleep(70);
  };
  const cmd = async (c) => {
    win.webContents.send('cmd', c);
    await sleep(120);
  };
  const shot = async (n, w = win) => {
    await sleep(350);
    fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG());
  };
  const text = (s, w = win) =>
    js(`document.querySelector(${JSON.stringify(s)})?.innerText ?? ''`, w);
  const click = (s, label) =>
    js(
      `(()=>{const e=[...document.querySelectorAll(${JSON.stringify(s)})].find(x=>${label ? `(x.innerText.trim()||x.ariaLabel).startsWith(${JSON.stringify(label)})` : 'true'});e?.click();return !!e})()`,
    );
  const type = async (s) => {
    await cmd('search');
    await js(`document.querySelector('.q input').select()`);
    await win.webContents.insertText(s);
    await sleep(250);
  };
  const h1 = () => text('.entry h1');
  const mouse = (t, x, y) =>
    win.webContents.sendInputEvent({
      type: t,
      x: Math.round(x),
      y: Math.round(y),
      button: 'left',
      clickCount: 1,
      ...(t === 'mouseMove' ? { modifiers: ['leftButtonDown'] } : {}),
    });

  check('starts', await until(`!!document.querySelector('.hello')`, win, 15000));
  const setting = (o) =>
    js(
      `(()=>{const v={...JSON.parse(localStorage.settings||'{}'),...${JSON.stringify(o)}};localStorage.settings=JSON.stringify(v);dispatchEvent(new StorageEvent('storage',{key:'settings'}))})()`,
    );
  await setting({ theme: 'light' });
  await sleep(300);
  check(
    'light theme',
    (await js(`document.documentElement.getAttribute('theme-mode')`)) === 'light',
  );
  await shot('01-first');
  await type('xue2xi2');
  check('pinyin search', (await h1()).startsWith('学习'), await h1());
  await until(`document.querySelectorAll('.ex').length`);
  await sleep(700);
  await shot('02-entry');
  await press('Down');
  check(
    'arrow changes result',
    !(await h1()).startsWith('学习\n') &&
      (await js(`document.querySelectorAll('.row[aria-current]').length`)) === 1,
    await h1(),
  );
  await type('women');
  check('offers English', await click('.lhead .t-radio-button', 'English'));
  await sleep(200);
  check('switches to English', /[女妇]/.test(await h1()), await h1());
  await type('海');
  check('character search', (await h1()).startsWith('海'), await h1());
  await until(`document.querySelectorAll('.ex .lk').length`);
  await js(`[...document.querySelectorAll('.ex .lk')].find(x=>x.innerText!=='海').click()`);
  await sleep(150);
  const next = await h1();
  check('example word opens', next !== '海', next);
  await cmd('back');
  check('back', (await h1()).startsWith('海'), await h1());
  await js(
    `document.querySelector('[aria-label="Play stroke order for 海"]')?.closest('.t-card').scrollIntoView()`,
  );
  check('stroke order drawn', await until(`document.querySelectorAll('.grid svg path').length>5`));
  await shot('03-strokes');
  await cmd('save');
  check('save card', (await js(`JSON.parse(localStorage.cards).length`)) === 1);
  await sleep(250);
  check('undo save', await click('.t-message button', 'Undo'));
  await sleep(100);
  check('undone', (await js(`JSON.parse(localStorage.cards).length`)) === 0);
  await cmd('save');
  await type('学习');
  await cmd('save');
  await type('图书馆');
  await cmd('save');

  await cmd('find');
  check('draw opens', await until(`!!document.querySelector('.pad')`));
  const b = await js(
    `(({x,y,width,height})=>({x,y,width,height}))(document.querySelector('.pad').getBoundingClientRect())`,
  );
  for (const line of [
    [
      [50, 90],
      [190, 85],
    ],
    [
      [120, 40],
      [118, 110],
      [55, 200],
    ],
    [
      [122, 95],
      [150, 150],
      [195, 200],
    ],
  ]) {
    const s = b.height / 240;
    const ox = b.x + (b.width - b.height) / 2;
    const p = line.map(([x, y]) => [ox + x * s, b.y + y * s]);
    mouse('mouseDown', ...p[0]);
    for (let i = 1; i < p.length; i++)
      for (let k = 1; k <= 6; k++) {
        mouse(
          'mouseMove',
          p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * k) / 6,
          p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * k) / 6,
        );
        await sleep(8);
      }
    mouse('mouseUp', ...p.at(-1));
    await sleep(150);
  }
  const cands = await text('.cands');
  check('drawing 大 with the mouse', cands.startsWith('大'), cands);
  await shot('04-draw');
  await js(`document.querySelector('.q input').select()`);
  await type('');
  await js(`document.querySelector('.pad').focus()`);
  await press('1');
  await sleep(200);
  check(
    'number key picks',
    (await h1()).startsWith('大') ||
      (await js(`document.querySelector('.q input').value`)).endsWith('大'),
    await h1(),
  );
  await click('.find .t-radio-button', 'Parts');
  await sleep(150);
  await js(`document.querySelector('.find input[type=text]').focus()`);
  await win.webContents.insertText('water every');
  await sleep(300);
  check('parts find 海', (await text('.cands')).startsWith('海'), await text('.cands'));
  await shot('05-parts');
  await press('Escape');
  check('Esc closes', !(await js(`!!document.querySelector('.find')`)));

  await cmd('reader');
  await sleep(200);
  const open = async (f) => {
    await win.webContents.debugger.sendCommand('DOM.enable');
    const { root } = await win.webContents.debugger.sendCommand('DOM.getDocument');
    const { nodeId } = await win.webContents.debugger.sendCommand('DOM.querySelector', {
      nodeId: root.nodeId,
      selector: 'input[type=file]',
    });
    await win.webContents.debugger.sendCommand('DOM.setFileInputFiles', {
      nodeId,
      files: [path.join(fix, f)],
    });
  };
  win.webContents.debugger.attach();
  for (const [f, want] of [
    ['utf8.txt', '图书馆很安静'],
    ['gb.txt', '图书馆很安静'],
    ['book.epub', '我学中文'],
    ['doc.docx', '我去学校'],
    ['text.pdf', '图书馆很安静'],
  ]) {
    await open(f);
    check(
      'opens ' + f,
      await until(`document.querySelector('.text')?.textContent.includes(${JSON.stringify(want)})`),
      await text('main'),
    );
    if (f !== 'text.pdf') {
      await click('.rbar button', 'Documents');
      await sleep(200);
    }
  }
  await js(`document.querySelector('.text').focus()`);
  await press('Right');
  await press('Right');
  check(
    '→ selects next word',
    (await text('.reader aside h1')).startsWith('每天'),
    await text('.reader aside h1'),
  );
  await press('Left', ['shift']);
  check(
    '⇧← shortens',
    (await text('.reader aside h1')).startsWith('每\n') ||
      (await text('.reader aside h1')).trim() === '每',
    await text('.reader aside h1'),
  );
  const at = await js(
    `(()=>{const p=document.querySelector('.text p'),i=p.textContent.indexOf('书馆'),r=new Range();r.setStart(p.firstChild,i);r.setEnd(p.firstChild,i+1);const b=r.getBoundingClientRect();return [b.right-4,b.top+b.height/2]})()`,
  );
  mouse('mouseDown', ...at);
  mouse('mouseUp', ...at);
  await sleep(250);
  check(
    'click picks the whole word',
    (await text('.reader aside h1')).startsWith('图书馆'),
    await text('.reader aside h1'),
  );
  await shot('06-reader');
  const marks = (n) => js(`[...(CSS.highlights.get('${n}')??[])].map(r=>r.toString()).join()`);
  check(
    'unknown words marked',
    /每天/.test(await marks('new')) &&
      /中文/.test(await marks('new')) &&
      !/学习/.test(await marks('new')) &&
      /学习/.test(await marks('learning')),
    [await marks('new'), await marks('learning')],
  );
  const pct = async () => parseInt(await text('.rbar .dim'));
  const low = (await pct()) || 0; /* no number until you mark something */
  await cmd('known');
  await sleep(150);
  check('mark as known', (await pct()) > low && !/图书馆/.test(await marks('learning')), [
    low,
    await pct(),
  ]);
  await setting({ hsk: 3 });
  await sleep(200);
  check('HSK level counts as known', !/安静/.test(await marks('new')) && (await pct()) > 60, [
    await marks('new'),
    await pct(),
  ]);
  await setting({ hsk: 0 });
  await setting({ readerPinyin: 'new' });
  await sleep(300);
  check(
    'pinyin only on unknown words',
    (await js(`document.querySelectorAll('.text rt').length`)) > 5 &&
      !(await js(
        `[...document.querySelectorAll('.text ruby')].some(r=>r.textContent.startsWith('图'))`,
      )),
  );
  await setting({ readerPinyin: 'all' });
  await sleep(300);
  check(
    'pinyin on all words',
    await js(`[...document.querySelectorAll('.text ruby')].some(r=>r.textContent==='图tú')`),
  );
  const on = await js(
    `(()=>{const b=[...document.querySelectorAll('.text ruby')].filter(r=>r.textContent.startsWith('学'))[0].getBoundingClientRect();return [b.left+b.width*.7,b.bottom-8]})()`,
  );
  mouse('mouseDown', ...on);
  mouse('mouseUp', ...on);
  await sleep(250);
  check(
    'click works under pinyin',
    (await text('.reader aside h1')).startsWith('学习'),
    await text('.reader aside h1'),
  );
  await cmd('sentence');
  await sleep(150);
  const sent = await js(`JSON.parse(localStorage.cards).find(c=>c.word)`);
  check(
    'sentence card',
    sent?.s === '我每天早上都去图书馆学习中文。' && sent.p.startsWith('wo3 mei3 tian1'),
    sent,
  );
  await shot('15-pinyin');
  await click('.rbar button', 'View');
  await sleep(350);
  check('view options', await until(`!!document.querySelector('.view .legend')`));
  await shot('16-view');
  await press('Escape');
  await click('.rbar button', 'View');
  await setting({ readerPinyin: 'off' });
  await cmd('reader');
  await click('.rbar button', 'Documents');
  await sleep(200);
  check('documents listed', (await js(`document.querySelectorAll('.doc').length`)) === 5);
  for (const f of ['bad.pdf', 'x.rtf']) {
    await open(f);
    check(
      'refuses ' + f,
      await until(
        `[...document.querySelectorAll('.t-message')].some(x=>x.innerText.includes(${JSON.stringify(f)}))`,
      ),
    );
  }

  await cmd('cards');
  await sleep(250);
  await js(
    `(()=>{const c=JSON.parse(localStorage.cards);localStorage.all=JSON.stringify(c);localStorage.cards=JSON.stringify(c.filter(x=>x.word));dispatchEvent(new StorageEvent('storage',{key:'cards'}))})()`,
  );
  await sleep(200);
  await click('.page button', 'Study');
  await sleep(200);
  check('sentence card marks its word', (await text('.sent mark')) === '学习', await text('.face'));
  await press('Space');
  await shot('17-sentence');
  check('sentence answer', /to learn/.test(await text('.face')));
  await press('Escape');
  await sleep(200);
  await js(
    `localStorage.cards=JSON.stringify(JSON.parse(localStorage.all).filter(x=>!x.word));dispatchEvent(new StorageEvent('storage',{key:'cards'}))`,
  );
  await sleep(200);
  check('three cards', (await js(`document.querySelectorAll('.t-table tbody tr').length`)) === 3);
  const put = async (n, body) => {
    fs.writeFileSync(path.join(fix, n), body);
    await open(n);
  };
  await put('in.txt', '//Class, week 6\n雪\txue3\tsnow\n学校\n学习\txue2 xi2\tto study\n');
  check(
    'import text',
    await until(`JSON.parse(localStorage.cards).length===5`),
    await js('localStorage.cards'),
  );
  check('import adds category', (await text('.cats')).includes('Class, week 6'));
  const before = await js('localStorage.cards');
  await put('broken.json', '{"cards":[{');
  await sleep(300);
  check('broken backup changes nothing', (await js('localStorage.cards')) === before);
  await put(
    'all.json',
    JSON.stringify({
      cards: [
        {
          s: '血',
          t: '血',
          p: 'xue4',
          d: 'blood',
          cat: 'Class, week 6',
          due: 5,
          reps: 3,
          ivl: 9,
          ease: 2.6,
        },
      ],
    }),
  );
  check(
    'backup keeps progress',
    await until(`JSON.parse(localStorage.cards).some(c=>c.s==='血'&&c.ivl===9)`),
  );
  await shot('07-cards');
  await js(
    `localStorage.cards=JSON.stringify(JSON.parse(localStorage.cards).slice(0,3));dispatchEvent(new StorageEvent('storage',{key:'cards'}))`,
  );
  await sleep(150);
  await click('.page button', 'Study');
  await sleep(250);
  const word = await text('.face .han');
  await press('Space');
  check('Space reveals', !!(await text('.face .py')));
  await shot('08-study');
  await press('3');
  check(
    'grading moves on',
    (await text('.face .han')) !== word &&
      (await js(`JSON.parse(localStorage.cards).filter(c=>c.reps===1).length`)) === 1,
  );
  await press('z', [process.platform === 'darwin' ? 'meta' : 'control']);
  check(
    'undo grade',
    (await text('.face .han')) === word &&
      (await js(`JSON.parse(localStorage.cards).filter(c=>c.reps).length`)) === 0,
    await text('.face .han'),
  );
  for (let i = 0; i < 3; i++) {
    if (i) await press('Space');
    await press('4');
  }
  check('session ends', (await text('.face')).includes('Done for now'), await text('.face'));
  await click('.face button');
  await sleep(100);
  await cmd('dict');
  await click('.entry button', 'Practice');
  check('practice opens', await until(`document.querySelectorAll('.practice svg path').length>3`));
  await shot('14-practice');
  await press('Escape');
  await sleep(200);
  await cmd('history');
  check('history kept', (await js(`document.querySelectorAll('.page .row').length`)) >= 2);
  check(
    'a Chinese voice exists',
    await until(`speechSynthesis.getVoices().some(v=>/^zh/.test(v.lang))`),
  );
  await cmd('settings');
  await sleep(400);
  check('settings show shortcuts', await until(`document.querySelectorAll('.keys').length>=1`));
  await shot('09-settings');
  await press('Escape');

  const had = await js(`JSON.parse(localStorage.cards).length`),
    w = encodeURIComponent('研究|研究|yan2 jiu1');
  app.emit(
    'open-url',
    { preventDefault() {} },
    `hai://save?w=${w}&w=${w}&w=${encodeURIComponent('<b>x</b>|y|z')}`,
  );
  check(
    'browser link saves only real words, once',
    (await until(`JSON.parse(localStorage.cards).some(c=>c.s==='研究')`)) &&
      (await js(`JSON.parse(localStorage.cards).length`)) === had + 1,
  );
  app.emit('open-url', { preventDefault() {} }, 'hai://delete?w=1');
  app.emit('open-url', { preventDefault() {} }, 'nonsense');
  await sleep(150);
  check('other links ignored', (await js(`JSON.parse(localStorage.cards).length`)) === had + 1);
  quick.webContents.send('quick', '图书馆学习');
  quick.showInactive();
  check(
    'quick lookup',
    await until(`document.querySelector('.entry h1')?.innerText.startsWith('图书馆')`, quick),
    await text('.quick', quick),
  );
  check(
    'quick lists shorter words',
    /图书/.test(await text('.qlist', quick)) && /学习/.test(await text('.qlist', quick)),
    await text('.qlist', quick),
  );
  await shot('10-quick', quick);
  await js(`document.querySelector('.quick .q input').focus()`, quick);
  await press('Return', [], quick);
  await sleep(300);
  check('Enter opens main', (await h1()).startsWith('图书馆'), await h1());
  await setting({ theme: 'dark', script: 'trad' });
  await sleep(300);
  await type('ocean');
  await sleep(300);
  check('traditional', /洋|海/.test(await h1()));
  await type('图书馆');
  check('traditional headword', (await h1()).startsWith('圖書館'), await h1());
  await shot('11-dark');
  await setting({ script: 'simp' });
  win.setSize(700, 560);
  await shot('12-narrow');
  win.setSize(480, 640);
  await shot('13-small');
  check('no sideways overflow', await js(`document.documentElement.scrollWidth<=innerWidth`));
  console.log(`${Math.round(process.uptime())} s`);
  console.log(bad ? `${bad} FAILED` : 'ALL PASSED');
  app.exit(bad ? 1 : 0);
});
