const { contextBridge, ipcRenderer, webFrame } = require('electron');
const on = (channel) => (fn) => { const h = (_, v) => fn(v); ipcRenderer.on(channel, h); return () => ipcRenderer.removeListener(channel, h); };
contextBridge.exposeInMainWorld('desk', {
  platform: process.platform,
  onCmd: on('cmd'), onQuick: on('quick'), onWord: on('word'), onLink: on('link'), links: () => ipcRenderer.invoke('links'),
  hideQuick: () => ipcRenderer.send('hide-quick'), pinQuick: (v) => ipcRenderer.send('pin-quick', v),
  openMain: (w) => ipcRenderer.send('open-main', w), newWindow: (w) => ipcRenderer.send('new-window', w),
  capture: () => ipcRenderer.send('capture'), zoom: (f) => { webFrame.setZoomFactor(f); ipcRenderer.send('zoom', f); }, theme: (t) => ipcRenderer.send('theme', t),
  shortcuts: (next) => ipcRenderer.invoke('shortcuts', next),
});
