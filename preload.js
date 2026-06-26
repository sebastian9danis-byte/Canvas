const { contextBridge, ipcRenderer } = require('electron');

// Exposed to the renderer (index.html) as window.canvasStore.
// Its presence is how the app detects it's running inside the desktop shell
// and should persist to a real file on disk instead of browser localStorage.
contextBridge.exposeInMainWorld('canvasStore', {
  load: () => ipcRenderer.invoke('store:load'),
  save: (data) => ipcRenderer.invoke('store:save', data),
  path: () => ipcRenderer.invoke('store:path'),
  reveal: () => ipcRenderer.invoke('store:reveal'),
  backup: () => ipcRenderer.invoke('app:backup'),
  restore: () => ipcRenderer.invoke('app:restore'),
  checkUpdates: () => ipcRenderer.invoke('app:checkUpdates'),
  onUpdate: (cb) => ipcRenderer.on('upd:status', (_e, data) => cb(data)),
  version: () => ipcRenderer.invoke('app:version'),
  isDesktop: true
});

// The main process tells us to reload after a restore.
ipcRenderer.on('app:reload', () => location.reload());
