// Paints the picture behind the Mac install window. Run: npx electron launch/art/install.cjs
// Finder draws the real icons and their names on top, at the places set under "dmg" in package.json.
const { app, BrowserWindow, nativeImage } = require('electron'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../..'), url = (f, type) => `data:${type};base64,${fs.readFileSync(path.join(root, f)).toString('base64')}`;
const icon = url('build/icon.png', 'image/png');
const ghosts = [[214, 128, -9, .18], [268, 90, -5, .3], [331, 76, 0, .42], [393, 86, 7, .58]].map(([x, y, turn, o]) => `<image href="${icon}" x="-28" y="-28" width="56" height="56" opacity="${o}" transform="translate(${x} ${y}) rotate(${turn})"/>`).join('');
const html = `<body style="margin:0;background:#0a0d12"><svg width="1320" height="840" viewBox="0 0 660 420" style="display:block">
<defs><filter id="soft" x="-50%" y="-150%" width="200%" height="400%"><feGaussianBlur stdDeviation="5"/></filter><linearGradient id="wave"><stop stop-color="#8fb4ff" stop-opacity="0"/><stop offset=".45" stop-color="#8fb4ff" stop-opacity=".55"/><stop offset="1" stop-color="#e3ecff"/></linearGradient></defs>
<image href="${url('launch/shots/sea.webp', 'image/webp')}" width="660" height="450" preserveAspectRatio="xMidYMid slice"/>
<path fill="url(#wave)" d="M190 160C232 84 300 62 352 66c56 4 98 28 122 58l9-9 3 34-34-6 10-9C438 104 398 84 350 80 298 77 238 100 190 160Z"/>
${ghosts}
<g fill="#6b7683" filter="url(#soft)"><rect x="133" y="277" width="64" height="24" rx="12"/><rect x="433" y="277" width="124" height="24" rx="12"/></g>
<g text-anchor="middle" font-family="-apple-system,system-ui" fill="#edf1f6"><text x="330" y="352" font-size="19" font-weight="600" letter-spacing="-.2">Drag Hai into Applications</text><text x="330" y="378" font-size="12.500" fill="#c3ccd8">If your Mac blocks it: System Settings, Privacy &amp; Security, Open Anyway</text></g></svg>`;
app.dock?.hide(); // nothing shows on the Mac
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1320, height: 840, useContentSize: true, webPreferences: { offscreen: { deviceScaleFactor: 1 } } }), page = path.join(app.getPath('temp'), 'hai-install.html');
  fs.writeFileSync(page, `<!doctype html><meta charset="utf-8">${html}`); await win.loadFile(page); await new Promise((r) => setTimeout(r, 800));
  const big = nativeImage.createFromBuffer((await win.webContents.capturePage()).toPNG()), { width } = big.getSize(); if (width !== 1320) throw new Error(`expected 1320 wide, got ${width}`);
  fs.writeFileSync(path.join(root, 'build/background@2x.png'), big.toPNG()); fs.writeFileSync(path.join(root, 'build/background.png'), big.resize({ width: 660, height: 420, quality: 'best' }).toPNG()); app.exit();
}).catch((e) => { console.error(e); app.exit(1); });
