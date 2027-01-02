const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  nativeTheme,
  net,
  protocol,
  screen,
  shell,
} = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const mac = process.platform === 'darwin';
const win = process.platform === 'win32';
const hasOcr = mac || win;
const DIST = path.join(__dirname, '..', 'dist');
const REPO = 'nohov/hai-dictionary';
const HAN = /[\u3400-\u9fff]/;
const DEFAULTS = {
  quick: mac ? 'Control+Command+P' : 'Control+Alt+P',
  capture: mac ? 'Control+Command+O' : 'Control+Alt+O',
};

let quick;
let tray;
let pinned = false;
let quitting = false;
let capturing = false;
let links = [];
let keys = { ...DEFAULTS };
let active = {};
let zoom = 1;
let syncFolder = '';
let syncWatcher = null;
let lastSyncWrite = 0;

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
if (!app.requestSingleInstanceLock()) app.quit();

const prefsFile = () => path.join(app.getPath('userData'), 'shortcuts.json');
const syncConfigFile = () => path.join(app.getPath('userData'), 'sync.json');
const boundsFile = () => path.join(app.getPath('userData'), 'window.json');
const web = () => ({
  preload: path.join(__dirname, 'preload.cjs'),
  contextIsolation: true,
  sandbox: true,
});
const overlay = () => ({
  color: nativeTheme.shouldUseDarkColors ? '#242424' : '#ffffff',
  symbolColor: nativeTheme.shouldUseDarkColors ? '#ffffff' : '#000000',
  height: Math.round(56 * zoom) - 1,
});
const mains = () => BrowserWindow.getAllWindows().filter((w) => w !== quick);

function compareVersions(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(Number);
  const pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff) return diff;
  }
  return 0;
}

/** Optional folder-backed JSON mirror so users can sync decks via iCloud Drive, Dropbox, or Syncthing. */
function loadSyncConfig() {
  try {
    const cfg = JSON.parse(fs.readFileSync(syncConfigFile(), 'utf8'));
    if (cfg?.folder && fs.existsSync(cfg.folder)) {
      syncFolder = cfg.folder;
      watchSyncFolder();
    }
  } catch {
    /* sync not enabled */
  }
}

function saveSyncConfig() {
  if (syncFolder) {
    fs.writeFileSync(syncConfigFile(), JSON.stringify({ folder: syncFolder }));
  } else {
    fs.rmSync(syncConfigFile(), { force: true });
  }
}

function readSyncData() {
  if (!syncFolder) return null;
  const target = path.join(syncFolder, 'hai-data.json');
  if (!fs.existsSync(target)) return null;
  try {
    return JSON.parse(fs.readFileSync(target, 'utf8'));
  } catch {
    return null;
  }
}

function writeSyncData(data) {
  if (!syncFolder) return false;
  const target = path.join(syncFolder, 'hai-data.json');
  const tmp = `${target}.tmp`;
  lastSyncWrite = Date.now();
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, target);
  return true;
}

function watchSyncFolder() {
  if (syncWatcher) {
    syncWatcher.close();
    syncWatcher = null;
  }
  if (!syncFolder || !fs.existsSync(syncFolder)) return;
  let debounce = 0;
  try {
    syncWatcher = fs.watch(syncFolder, (_, filename) => {
      if (filename && filename !== 'hai-data.json') return;
      if (Date.now() - lastSyncWrite < 1500) return;
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        const data = readSyncData();
        if (data) mains().forEach((w) => w.webContents.send('sync-external', data));
      }, 400);
    });
  } catch {
    /* fs.watch unsupported on some network filesystems */
  }
}

/** The last window size and place, moved back on screen if a display was unplugged. A second window opens slightly lower. */
function bounds() {
  let b;
  try {
    b = JSON.parse(fs.readFileSync(boundsFile(), 'utf8'));
  } catch {
    /* first run */
  }
  if (![b?.x, b?.y, b?.width, b?.height].every(Number.isFinite))
    return { width: 1100, height: 720 };
  const area = screen.getDisplayMatching(b).workArea;
  const step = mains().length * 24;
  const width = Math.min(b.width, area.width);
  const height = Math.min(b.height, area.height);
  return {
    width,
    height,
    x: Math.max(area.x, Math.min(b.x + step, area.x + area.width - width)),
    y: Math.max(area.y, Math.min(b.y + step, area.y + area.height - height)),
  };
}

/** The page is drawn at the chosen interface size, so everything outside the page has to follow it. */
function fit(windowRef) {
  const [w, h] = windowRef.getSize();
  const [minW, minH] = [Math.round(480 * zoom), Math.round(400 * zoom)];
  windowRef.setMinimumSize(minW, minH);
  if (w < minW || h < minH) windowRef.setSize(Math.max(w, minW), Math.max(h, minH));
  if (mac) windowRef.setWindowButtonPosition({ x: 18, y: Math.round(28 * zoom - 7) });
  else if (win) windowRef.setTitleBarOverlay(overlay());
}

function openMain(word = '', view = '') {
  const chrome = mac
    ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 21 } }
    : win
      ? { titleBarStyle: 'hidden', titleBarOverlay: overlay() }
      : {};
  const windowRef = new BrowserWindow({
    ...bounds(),
    minWidth: 480,
    minHeight: 400,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#181818' : '#ffffff',
    icon: path.join(__dirname, 'icon.png'),
    ...chrome,
    webPreferences: web(),
  });
  windowRef.loadURL(`app://hai/index.html?${new URLSearchParams({ word, view })}`);
  windowRef.once('ready-to-show', () => windowRef.show());
  let timer;
  const keep = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!windowRef.isDestroyed()) {
        fs.writeFile(boundsFile(), JSON.stringify(windowRef.getNormalBounds()), () => {});
      }
    }, 300);
  };
  windowRef.on('resize', keep);
  windowRef.on('move', keep);
  return windowRef;
}

function focusMain(message, value) {
  const windowRef = mains()[0];
  if (!windowRef) {
    return openMain(message === 'word' ? value : '', message === 'cmd' ? value : '');
  }
  if (windowRef.isMinimized()) windowRef.restore();
  windowRef.show();
  windowRef.focus();
  if (message) windowRef.webContents.send(message, value);
}

/** hai://word?w=ID opens a word, hai://save?w=ID&w=ID saves words. Any web page can try these, so the window checks every ID against the dictionary. */
function openLink(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return;
  }
  if (url.protocol !== 'hai:' || !['word', 'save'].includes(url.hostname)) return;
  links.push({ action: url.hostname, ids: url.searchParams.getAll('w').slice(0, 500) });
  if (app.isReady()) {
    focusMain();
    mains()[0].webContents.send('link');
  }
}

const linkIn = (argv) => argv.find((a) => a.startsWith('hai://'));
app.on('open-url', (e, url) => {
  e.preventDefault();
  openLink(url);
});

function makeQuick() {
  quick = new BrowserWindow({
    width: 420,
    height: 480,
    show: false,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    fullscreenable: false,
    ...(mac ? { type: 'panel' } : {}),
    webPreferences: web(),
  });
  quick.setAlwaysOnTop(true, 'floating');
  if (mac) {
    quick.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });
  }
  quick.loadURL('app://hai/index.html?view=quick');
  quick.on('blur', () => {
    if (!pinned) quick.hide();
  });
  quick.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      quick.hide();
    }
  });
}

function showQuick(text) {
  const at = screen.getCursorScreenPoint();
  const area = screen.getDisplayNearestPoint(at).workArea;
  const [w, h] = quick.getSize();
  quick.setPosition(
    Math.round(Math.max(area.x, Math.min(at.x + 12, area.x + area.width - w))),
    Math.round(Math.max(area.y, Math.min(at.y + 16, area.y + area.height - h))),
  );
  quick.webContents.send('quick', text);
  quick.show();
  quick.focus();
}

const quickFromClipboard = async () => {
  if (quick.isVisible() && quick.isFocused()) return quick.hide();
  const text = (await clipboard.readText().catch(() => '')).slice(0, 200);
  showQuick(HAN.test(text) ? text.trim() : '');
};

/** Mac and Windows: pick an area of the screen, read the Chinese in it offline, open it in the quick panel. */
function capture() {
  if (!hasOcr || capturing) return;
  capturing = true;

  if (win) {
    const script = app.isPackaged
      ? path.join(process.resourcesPath, 'ocr-win.ps1')
      : path.join(__dirname, 'ocr-win.ps1');
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-STA', '-File', script],
      { timeout: 60000, windowsHide: true },
      (error, out, err) => {
        capturing = false;
        const text = (out || '')
          .split('\n')
          .filter((l) => HAN.test(l))
          .join('')
          .replace(/\s/g, '');
        if (text) return showQuick(text.slice(0, 200));
        if (!error && !out.trim()) return; // cancelled with Esc
        const noEngine = /NO_OCR_ENGINE/.test(err || '') || error?.code === 2;
        dialog.showMessageBox({
          type: 'info',
          message: noEngine
            ? 'Windows Chinese OCR is not installed'
            : error
              ? 'The text could not be read'
              : 'No Chinese text found in that area',
          detail: noEngine
            ? 'Add Chinese (Simplified) under Settings > Time & language > Language & region, including Optical Character Recognition.'
            : 'Drag across a clear area containing Chinese text, or press Esc to cancel.',
        });
      },
    );
    return;
  }

  const file = path.join(app.getPath('temp'), `hai-${process.pid}.png`);
  const ocr = app.isPackaged
    ? path.join(process.resourcesPath, 'ocr')
    : path.join(__dirname, 'ocr');
  const done = () => {
    capturing = false;
    fs.rm(file, { force: true }, () => {});
  };
  execFile('/usr/sbin/screencapture', ['-i', '-x', file], () => {
    if (!fs.existsSync(file)) return done(); // cancelled with Esc
    execFile(ocr, [file], { timeout: 20000 }, (error, out) => {
      done();
      const text = (out || '')
        .split('\n')
        .filter((l) => HAN.test(l))
        .join('')
        .replace(/\s/g, '');
      if (text) return showQuick(text.slice(0, 200));
      dialog.showMessageBox({
        type: 'info',
        message: error ? 'The text could not be read' : 'No Chinese text found in that area',
        detail:
          'If the captured area looks empty, allow Hai under System Settings > Privacy & Security > Screen Recording, then restart Hai.',
      });
    });
  });
}

function bindKeys() {
  globalShortcut.unregisterAll();
  const bind = (k, fn) => {
    try {
      return !!k && globalShortcut.register(k, fn);
    } catch {
      return false;
    }
  };
  active = {
    quick: bind(keys.quick, quickFromClipboard),
    capture: hasOcr && bind(keys.capture, capture),
  };
  return { keys, active };
}

async function checkForUpdates() {
  const current = app.getVersion();
  const res = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': `Hai/${current}` },
  });
  if (!res.ok) throw new Error(`GitHub returned HTTP ${res.status}`);
  const data = await res.json();
  const latest = String(data.tag_name || '').replace(/^v/, '');
  if (!latest) throw new Error('Could not read latest version.');
  return {
    upToDate: compareVersions(current, latest) >= 0,
    current,
    latest,
    url: data.html_url || `https://github.com/${REPO}/releases/latest`,
  };
}

function menus() {
  const cmd = (label, name, accelerator) => ({
    label,
    accelerator,
    click: (_, w) => (w ? w.webContents.send('cmd', name) : focusMain('cmd', name)),
  });
  const sep = { type: 'separator' };
  const updateItem = {
    label: 'Check for Updates…',
    click: async () => {
      try {
        const info = await checkForUpdates();
        if (info.upToDate) {
          dialog.showMessageBox({
            type: 'info',
            message: `Hai ${info.current} is up to date.`,
          });
        } else {
          const { response } = await dialog.showMessageBox({
            type: 'info',
            message: `Hai ${info.latest} is available`,
            detail: `You are running Hai ${info.current}. Download the new release from GitHub?`,
            buttons: ['Download', 'Later'],
            defaultId: 0,
          });
          if (response === 0) shell.openExternal(info.url);
        }
      } catch (err) {
        dialog.showMessageBox({
          type: 'error',
          message: 'Could not check for updates',
          detail: err.message,
        });
      }
    },
  };

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(mac
        ? [
            {
              role: 'appMenu',
              submenu: [
                { role: 'about' },
                updateItem,
                sep,
                cmd('Settings…', 'settings', 'Command+,'),
                sep,
                { role: 'hide' },
                { role: 'hideOthers' },
                { role: 'unhide' },
                sep,
                { role: 'quit' },
              ],
            },
          ]
        : []),
      {
        label: 'File',
        submenu: [
          { label: 'New Window', accelerator: 'Shift+CmdOrCtrl+N', click: () => openMain() },
          cmd('Open Document…', 'openfile', 'CmdOrCtrl+O'),
          sep,
          ...(mac ? [] : [cmd('Settings', 'settings', 'Control+,'), updateItem, sep]),
          { role: 'close' },
          ...(mac ? [] : [{ role: 'quit' }]),
        ],
      },
      {
        label: 'Edit',
        submenu: [
          { role: 'undo' },
          { role: 'redo' },
          sep,
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'selectAll' },
          sep,
          cmd('Search', 'search', 'CmdOrCtrl+F'),
          { ...cmd('Search', 'search', 'CmdOrCtrl+L'), visible: false },
          cmd('Find a Character', 'find', 'Shift+CmdOrCtrl+F'),
        ],
      },
      {
        label: 'Word',
        submenu: [
          cmd('Save Card', 'save', 'CmdOrCtrl+D'),
          cmd('Save Sentence', 'sentence', 'Shift+CmdOrCtrl+D'),
          cmd('Mark as Known', 'known', 'CmdOrCtrl+K'),
          cmd('Listen', 'play', 'Shift+CmdOrCtrl+P'),
          cmd('Copy Entry', 'copy', 'Shift+CmdOrCtrl+C'),
        ],
      },
      {
        label: 'Go',
        submenu: [
          cmd('Back', 'back', mac ? 'Command+[' : 'Alt+Left'),
          cmd('Forward', 'forward', mac ? 'Command+]' : 'Alt+Right'),
          sep,
          cmd('Dictionary', 'dict', 'CmdOrCtrl+1'),
          cmd('Reader', 'reader', 'CmdOrCtrl+2'),
          cmd('Flashcards', 'cards', 'CmdOrCtrl+3'),
          cmd('History', 'history', 'CmdOrCtrl+4'),
          sep,
          { label: 'Quick Lookup', click: quickFromClipboard },
          ...(hasOcr ? [{ label: 'Read Text on Screen', click: capture }] : []),
        ],
      },
      {
        label: 'View',
        submenu: [
          cmd('Larger', 'zoomin', 'CmdOrCtrl+Plus'),
          { ...cmd('Larger', 'zoomin', 'CmdOrCtrl+='), visible: false },
          cmd('Smaller', 'zoomout', 'CmdOrCtrl+-'),
          cmd('Actual Size', 'zoomreset', 'CmdOrCtrl+0'),
          sep,
          { role: 'togglefullscreen' },
          ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }]),
        ],
      },
      { role: 'windowMenu' },
    ]),
  );
}

app.on('web-contents-created', (_, contents) => {
  contents.on('will-navigate', (e) => e.preventDefault());
  contents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
});

app.whenReady().then(() => {
  if (mac && !app.isPackaged) {
    const dockIcon = path.join(__dirname, '..', 'build', 'icon.png');
    if (fs.existsSync(dockIcon)) app.dock?.setIcon(dockIcon);
  }
  protocol.handle('app', (req) => {
    const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(req.url).pathname)));
    return file.startsWith(DIST + path.sep)
      ? net.fetch(pathToFileURL(file).toString())
      : new Response('Not found', { status: 404 });
  });
  try {
    keys = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(prefsFile(), 'utf8')) };
  } catch {
    /* first run */
  }
  loadSyncConfig();
  if (app.isPackaged) app.setAsDefaultProtocolClient('hai');
  if (linkIn(process.argv)) openLink(linkIn(process.argv));
  menus();
  bindKeys();
  makeQuick();
  if (!mains().length) openMain();
  tray = new Tray(mac ? nativeImage.createEmpty() : path.join(__dirname, 'icon.png'));
  if (mac) tray.setTitle('海');
  tray.setToolTip('Hai');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Quick Lookup', click: quickFromClipboard },
      ...(hasOcr ? [{ label: 'Read Text on Screen', click: capture }] : []),
      { label: 'Open Hai', click: () => focusMain() },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() },
    ]),
  );
  nativeTheme.on('updated', () => {
    if (win) mains().forEach((w) => w.setTitleBarOverlay(overlay()));
  });
});

app.on('activate', () => focusMain());
app.on('second-instance', (_, argv) => {
  focusMain();
  if (linkIn(argv)) openLink(linkIn(argv));
});
app.on('window-all-closed', () => {}); // stays available from the menu bar or notification area
app.on('before-quit', () => {
  quitting = true;
  if (syncWatcher) syncWatcher.close();
});

ipcMain.handle('version', () => app.getVersion());
ipcMain.handle('links', () => links.splice(0));
ipcMain.on('hide-quick', () => quick.hide());
ipcMain.on('pin-quick', (_, on) => {
  pinned = !!on;
});
ipcMain.on('open-main', (_, word) => {
  quick.hide();
  focusMain('word', String(word));
});
ipcMain.on('new-window', (_, word) => openMain(String(word)));
ipcMain.on('capture', capture);
ipcMain.on('zoom', (_, f) => {
  if (!(f >= 0.5 && f <= 2)) return;
  zoom = f;
  mains().forEach(fit);
  quick.setSize(Math.round(420 * f), Math.round(480 * f));
});
ipcMain.on('theme', (_, t) => {
  if (['system', 'light', 'dark'].includes(t)) nativeTheme.themeSource = t;
});
ipcMain.handle('shortcuts', (_, next) => {
  if (next) {
    keys = { quick: String(next.quick ?? ''), capture: String(next.capture ?? '') };
    fs.writeFileSync(prefsFile(), JSON.stringify(keys));
  }
  return bindKeys();
});
ipcMain.handle('check-update', checkForUpdates);
ipcMain.handle('anki', async (_, action, params = {}) => {
  let res;
  try {
    res = await net.fetch('http://127.0.0.1:8765', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: String(action), version: 6, params }),
    });
  } catch {
    throw new Error(
      'Could not reach Anki. Open Anki with the AnkiConnect add-on (code 2055492159) installed.',
    );
  }
  if (!res.ok) throw new Error(`AnkiConnect returned HTTP ${res.status}.`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
});
ipcMain.handle('sync-get', () => syncFolder);
ipcMain.handle('sync-choose', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: 'Choose sync folder for Hai',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (canceled || !filePaths[0]) return syncFolder;
  syncFolder = filePaths[0];
  saveSyncConfig();
  watchSyncFolder();
  return syncFolder;
});
ipcMain.handle('sync-clear', () => {
  syncFolder = '';
  saveSyncConfig();
  watchSyncFolder();
  return '';
});
ipcMain.handle('sync-read', () => readSyncData());
ipcMain.handle('sync-write', (_, data) => writeSyncData(data));
