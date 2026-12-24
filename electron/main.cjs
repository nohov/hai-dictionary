const { app, BrowserWindow, Menu, Tray, clipboard, dialog, globalShortcut, ipcMain, nativeImage, nativeTheme, net, protocol, screen, shell } = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const mac = process.platform === 'darwin';
const DIST = path.join(__dirname, '..', 'dist');
const HAN = /[\u3400-\u9fff]/;
const DEFAULTS = { quick: mac ? 'Control+Command+P' : 'Control+Alt+P', capture: mac ? 'Control+Command+O' : 'Control+Alt+O' };
let quick, tray, pinned = false, quitting = false, capturing = false, links = [], keys = { ...DEFAULTS }, active = {}, zoom = 1;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

const prefsFile = () => path.join(app.getPath('userData'), 'shortcuts.json');
const web = () => ({ preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true });
const overlay = () => ({ color: nativeTheme.shouldUseDarkColors ? '#242424' : '#ffffff', symbolColor: nativeTheme.shouldUseDarkColors ? '#ffffff' : '#000000', height: Math.round(56 * zoom) - 1 });
const mains = () => BrowserWindow.getAllWindows().filter((w) => w !== quick);

const boundsFile = () => path.join(app.getPath('userData'), 'window.json');
/** The last window size and place, moved back on screen if a display was unplugged. A second window opens slightly lower. */
function bounds() {
  let b; try { b = JSON.parse(fs.readFileSync(boundsFile(), 'utf8')); } catch { /* first run */ }
  if (![b?.x, b?.y, b?.width, b?.height].every(Number.isFinite)) return { width: 1100, height: 720 };
  const a = screen.getDisplayMatching(b).workArea, step = mains().length * 24, width = Math.min(b.width, a.width), height = Math.min(b.height, a.height);
  return { width, height, x: Math.max(a.x, Math.min(b.x + step, a.x + a.width - width)), y: Math.max(a.y, Math.min(b.y + step, a.y + a.height - height)) };
}
/** The page is drawn at the chosen interface size, so everything outside the page has to follow it. */
function fit(win) {
  const [w, h] = win.getSize(), [minW, minH] = [Math.round(480 * zoom), Math.round(400 * zoom)];
  win.setMinimumSize(minW, minH);
  if (w < minW || h < minH) win.setSize(Math.max(w, minW), Math.max(h, minH));
  if (mac) win.setWindowButtonPosition({ x: 18, y: Math.round(28 * zoom - 7) }); else win.setTitleBarOverlay(overlay());
}
function openMain(word = '', view = '') {
  const win = new BrowserWindow({ ...bounds(), minWidth: 480, minHeight: 400, show: false, backgroundColor: nativeTheme.shouldUseDarkColors ? '#181818' : '#ffffff', titleBarStyle: mac ? 'hiddenInset' : 'hidden', trafficLightPosition: { x: 18, y: 21 }, titleBarOverlay: mac ? undefined : overlay(), webPreferences: web() });
  win.loadURL(`app://hai/index.html?${new URLSearchParams({ word, view })}`);
  win.once('ready-to-show', () => win.show());
  let timer; const keep = () => { clearTimeout(timer); timer = setTimeout(() => { if (!win.isDestroyed()) fs.writeFile(boundsFile(), JSON.stringify(win.getNormalBounds()), () => {}); }, 300); };
  win.on('resize', keep); win.on('move', keep);
  return win;
}
function focusMain(message, value) {
  const win = mains()[0];
  if (!win) return openMain(message === 'word' ? value : '', message === 'cmd' ? value : '');
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  if (message) win.webContents.send(message, value);
}
/** hai://word?w=ID opens a word, hai://save?w=ID&w=ID saves words. Any web page can try these, so the window checks every ID against the dictionary. */
function openLink(raw) {
  let url; try { url = new URL(raw); } catch { return; }
  if (url.protocol !== 'hai:' || !['word', 'save'].includes(url.hostname)) return;
  links.push({ action: url.hostname, ids: url.searchParams.getAll('w').slice(0, 500) });
  if (app.isReady()) { focusMain(); mains()[0].webContents.send('link'); }
}
const linkIn = (argv) => argv.find((a) => a.startsWith('hai://'));
app.on('open-url', (e, url) => { e.preventDefault(); openLink(url); });
function makeQuick() {
  quick = new BrowserWindow({ width: 420, height: 480, show: false, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, fullscreenable: false, ...(mac ? { type: 'panel' } : {}), webPreferences: web() });
  quick.setAlwaysOnTop(true, 'floating');
  if (mac) quick.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  quick.loadURL('app://hai/index.html?view=quick');
  quick.on('blur', () => { if (!pinned) quick.hide(); });
  quick.on('close', (e) => { if (!quitting) { e.preventDefault(); quick.hide(); } });
}
function showQuick(text) {
  const at = screen.getCursorScreenPoint(), area = screen.getDisplayNearestPoint(at).workArea, [w, h] = quick.getSize();
  quick.setPosition(Math.round(Math.max(area.x, Math.min(at.x + 12, area.x + area.width - w))), Math.round(Math.max(area.y, Math.min(at.y + 16, area.y + area.height - h))));
  quick.webContents.send('quick', text);
  quick.show(); quick.focus();
}
const quickFromClipboard = async () => { if (quick.isVisible() && quick.isFocused()) return quick.hide(); const t = (await clipboard.readText().catch(() => '')).slice(0, 200); showQuick(HAN.test(t) ? t.trim() : ''); };

/** Mac only: pick an area of the screen, read the Chinese in it, open it in the quick panel. */
function capture() {
  if (!mac || capturing) return;
  capturing = true;
  const file = path.join(app.getPath('temp'), `hai-${process.pid}.png`);
  const ocr = app.isPackaged ? path.join(process.resourcesPath, 'ocr') : path.join(__dirname, 'ocr');
  const done = () => { capturing = false; fs.rm(file, { force: true }, () => {}); };
  execFile('/usr/sbin/screencapture', ['-i', '-x', file], () => {
    if (!fs.existsSync(file)) return done(); // cancelled with Esc
    execFile(ocr, [file], { timeout: 20000 }, (error, out) => {
      done();
      const text = (out || '').split('\n').filter((l) => HAN.test(l)).join('').replace(/\s/g, '');
      if (text) return showQuick(text.slice(0, 200));
      dialog.showMessageBox({ type: 'info', message: error ? 'The text could not be read' : 'No Chinese text found in that area', detail: 'If the captured area looks empty, allow Hai under System Settings > Privacy & Security > Screen Recording, then restart Hai.' });
    });
  });
}
function bindKeys() {
  globalShortcut.unregisterAll();
  const bind = (k, fn) => { try { return !!k && globalShortcut.register(k, fn); } catch { return false; } };
  active = { quick: bind(keys.quick, quickFromClipboard), capture: mac && bind(keys.capture, capture) };
  return { keys, active };
}
function menus() {
  const cmd = (label, name, accelerator) => ({ label, accelerator, click: (_, win) => (win ? win.webContents.send('cmd', name) : focusMain('cmd', name)) });
  const sep = { type: 'separator' };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu', submenu: [{ role: 'about' }, sep, cmd('Settings…', 'settings', 'Command+,'), sep, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, sep, { role: 'quit' }] }] : []),
    { label: 'File', submenu: [{ label: 'New Window', accelerator: 'Shift+CmdOrCtrl+N', click: () => openMain() }, cmd('Open Document…', 'openfile', 'CmdOrCtrl+O'), sep, ...(mac ? [] : [cmd('Settings', 'settings', 'Control+,'), sep]), { role: 'close' }, ...(mac ? [] : [{ role: 'quit' }])] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, sep, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }, sep, cmd('Search', 'search', 'CmdOrCtrl+F'), { ...cmd('Search', 'search', 'CmdOrCtrl+L'), visible: false }, cmd('Find a Character', 'find', 'Shift+CmdOrCtrl+F')] },
    { label: 'Word', submenu: [cmd('Save Card', 'save', 'CmdOrCtrl+D'), cmd('Save Sentence', 'sentence', 'Shift+CmdOrCtrl+D'), cmd('Mark as Known', 'known', 'CmdOrCtrl+K'), cmd('Listen', 'play', 'Shift+CmdOrCtrl+P'), cmd('Copy Entry', 'copy', 'Shift+CmdOrCtrl+C')] },
    { label: 'Go', submenu: [cmd('Back', 'back', mac ? 'Command+[' : 'Alt+Left'), cmd('Forward', 'forward', mac ? 'Command+]' : 'Alt+Right'), sep, cmd('Dictionary', 'dict', 'CmdOrCtrl+1'), cmd('Reader', 'reader', 'CmdOrCtrl+2'), cmd('Flashcards', 'cards', 'CmdOrCtrl+3'), cmd('History', 'history', 'CmdOrCtrl+4'), sep, { label: 'Quick Lookup', click: quickFromClipboard }, ...(mac ? [{ label: 'Read Text on Screen', click: capture }] : [])] },
    { label: 'View', submenu: [cmd('Larger', 'zoomin', 'CmdOrCtrl+Plus'), { ...cmd('Larger', 'zoomin', 'CmdOrCtrl+='), visible: false }, cmd('Smaller', 'zoomout', 'CmdOrCtrl+-'), cmd('Actual Size', 'zoomreset', 'CmdOrCtrl+0'), sep, { role: 'togglefullscreen' }, ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }])] },
    { role: 'windowMenu' },
  ]));
}

app.on('web-contents-created', (_, c) => {
  c.on('will-navigate', (e) => e.preventDefault());
  c.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
});
app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(req.url).pathname)));
    return file.startsWith(DIST + path.sep) ? net.fetch(pathToFileURL(file).toString()) : new Response('Not found', { status: 404 });
  });
  try { keys = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(prefsFile(), 'utf8')) }; } catch { /* first run */ }
  if (app.isPackaged) app.setAsDefaultProtocolClient('hai');
  if (linkIn(process.argv)) openLink(linkIn(process.argv));
  menus(); bindKeys(); makeQuick(); if (!mains().length) openMain();
  tray = new Tray(mac ? nativeImage.createEmpty() : path.join(__dirname, 'icon.png'));
  if (mac) tray.setTitle('海');
  tray.setToolTip('Hai');
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Quick Lookup', click: quickFromClipboard }, ...(mac ? [{ label: 'Read Text on Screen', click: capture }] : []), { label: 'Open Hai', click: () => focusMain() }, { type: 'separator' }, { label: 'Quit', click: () => app.quit() }]));
  nativeTheme.on('updated', () => { if (!mac) mains().forEach((w) => w.setTitleBarOverlay(overlay())); });
});
app.on('activate', () => focusMain());
app.on('second-instance', (_, argv) => { focusMain(); if (linkIn(argv)) openLink(linkIn(argv)); });
app.on('window-all-closed', () => {}); // stays available from the menu bar or notification area
app.on('before-quit', () => { quitting = true; });

ipcMain.handle('links', () => links.splice(0));
ipcMain.on('hide-quick', () => quick.hide());
ipcMain.on('pin-quick', (_, on) => { pinned = !!on; });
ipcMain.on('open-main', (_, word) => { quick.hide(); focusMain('word', String(word)); });
ipcMain.on('new-window', (_, word) => openMain(String(word)));
ipcMain.on('capture', capture);
ipcMain.on('zoom', (_, f) => { if (!(f >= 0.5 && f <= 2)) return; zoom = f; mains().forEach(fit); quick.setSize(Math.round(420 * f), Math.round(480 * f)); });
ipcMain.on('theme', (_, t) => { if (['system', 'light', 'dark'].includes(t)) nativeTheme.themeSource = t; });
ipcMain.handle('shortcuts', (_, next) => {
  if (next) { keys = { quick: String(next.quick ?? ''), capture: String(next.capture ?? '') }; fs.writeFileSync(prefsFile(), JSON.stringify(keys)); }
  return bindKeys();
});
