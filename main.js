const { app, BrowserWindow, Menu, Tray, shell, ipcMain, dialog, nativeImage } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');

// Keep references so they aren't garbage-collected.
let win, tray;
let settings = { closeToTray: false };
let isQuiting = false;
let manualCheck = false;   // true when the user explicitly clicked "Check for updates"

const iconPath = path.join(__dirname, 'build', 'icon.ico');
const userData = () => app.getPath('userData');
const dataFile = () => path.join(userData(), 'canvas-data.json');
const stateFile = () => path.join(userData(), 'window-state.json');
const settingsFile = () => path.join(userData(), 'settings.json');
const backupsDir = () => path.join(userData(), 'backups');

function readJSON(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; } }
function writeJSON(file, obj) { try { fs.writeFileSync(file, JSON.stringify(obj)); } catch (e) {} }

// ---- Disk storage -----------------------------------------------------------
// All boards live in one JSON file in the user-data folder (no size limit).
ipcMain.handle('store:load', async () => {
  try { return await fs.promises.readFile(dataFile(), 'utf8'); } catch (e) { return null; }
});
ipcMain.handle('store:save', async (_e, data) => {
  try {
    const tmp = dataFile() + '.tmp';                 // atomic write: temp then rename
    await fs.promises.writeFile(tmp, data, 'utf8');
    await fs.promises.rename(tmp, dataFile());
    return true;
  } catch (e) { return false; }
});
ipcMain.handle('store:path', () => dataFile());
ipcMain.handle('store:reveal', () => { shell.showItemInFolder(dataFile()); });
ipcMain.handle('app:backup', () => backupNow());
ipcMain.handle('app:restore', () => restoreNow());
ipcMain.handle('app:checkUpdates', () => checkForUpdates(true));
ipcMain.handle('app:version', () => app.getVersion());

// ---- Auto-update ------------------------------------------------------------
autoUpdater.autoDownload = true;            // download in the background once found
autoUpdater.autoInstallOnAppQuit = true;    // apply on next quit even if user picks "Later"
autoUpdater.on('checking-for-update', () => sendUpd({ state: 'checking' }));
autoUpdater.on('update-available', (i) => sendUpd({ state: 'available', version: i.version }));
autoUpdater.on('update-not-available', () => {
  sendUpd({ state: 'none' });
  if (manualCheck && win) dialog.showMessageBox(win, { type: 'info', message: "You're up to date", detail: 'Canvas ' + app.getVersion() + ' is the latest version.' });
  manualCheck = false;
});
autoUpdater.on('download-progress', (p) => sendUpd({ state: 'downloading', percent: Math.round(p.percent) }));
autoUpdater.on('update-downloaded', (i) => { sendUpd({ state: 'ready', version: i.version }); promptInstall(i.version); });
autoUpdater.on('error', (e) => {
  sendUpd({ state: 'error', msg: String(e && e.message || e) });
  if (manualCheck && win) dialog.showMessageBox(win, { type: 'warning', message: 'Update check failed', detail: String(e && e.message || e) });
  manualCheck = false;
});

function sendUpd(data) { if (win && !win.isDestroyed()) win.webContents.send('upd:status', data); }
function checkForUpdates(manual) {
  if (!app.isPackaged) {
    if (manual && win) dialog.showMessageBox(win, { type: 'info', message: 'Updates only work in the installed app', detail: 'Run the installed Canvas (not the dev build) to test updates.' });
    return;
  }
  manualCheck = !!manual;
  autoUpdater.checkForUpdates().catch((e) => {
    if (manual && win) dialog.showMessageBox(win, { type: 'warning', message: 'Update check failed', detail: String(e && e.message || e) });
    manualCheck = false;
  });
}
function promptInstall(version) {
  if (!win) return;
  dialog.showMessageBox(win, {
    type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0, cancelId: 1,
    message: 'Update ready', detail: 'Canvas ' + version + ' has been downloaded. Restart now to install it?'
  }).then(r => { if (r.response === 0) { isQuiting = true; autoUpdater.quitAndInstall(); } });
}

// ---- Timestamped auto-backups (keep last 10) --------------------------------
function rotateBackups() {
  try {
    if (!fs.existsSync(dataFile())) return;
    fs.mkdirSync(backupsDir(), { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    fs.copyFileSync(dataFile(), path.join(backupsDir(), 'canvas-' + stamp + '.json'));
    const files = fs.readdirSync(backupsDir()).filter(f => f.startsWith('canvas-')).sort();
    while (files.length > 10) fs.unlinkSync(path.join(backupsDir(), files.shift()));
  } catch (e) {}
}

async function backupNow() {
  const def = 'canvas-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Backup all boards', defaultPath: def,
    filters: [{ name: 'Canvas backup', extensions: ['json'] }]
  });
  if (canceled || !filePath) return false;
  try {
    fs.copyFileSync(dataFile(), filePath);
    dialog.showMessageBox(win, { type: 'info', message: 'Backup saved', detail: filePath });
    return true;
  } catch (e) { dialog.showErrorBox('Backup failed', String(e)); return false; }
}

async function restoreNow() {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Restore boards from backup', properties: ['openFile'],
    filters: [{ name: 'Canvas backup', extensions: ['json'] }]
  });
  if (canceled || !filePaths || !filePaths[0]) return false;
  let txt;
  try {
    txt = fs.readFileSync(filePaths[0], 'utf8');
    const obj = JSON.parse(txt);
    if (!obj.boards || !Array.isArray(obj.boards)) throw new Error('bad');
  } catch (e) {
    dialog.showErrorBox('Restore failed', 'That file is not a valid Canvas backup.');
    return false;
  }
  const res = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['Cancel', 'Replace all boards'], defaultId: 1, cancelId: 0,
    message: 'Restore will replace your current boards.',
    detail: 'A safety copy of your current data is kept automatically in the backups folder.'
  });
  if (res.response !== 1) return false;
  try {
    rotateBackups();                                  // snapshot current before overwriting
    fs.writeFileSync(dataFile(), txt, 'utf8');
    if (win) win.webContents.send('app:reload');
    return true;
  } catch (e) { dialog.showErrorBox('Restore failed', String(e)); return false; }
}

// ---- Window state (size & position memory) ----------------------------------
function saveBounds() {
  if (!win) return;
  try { writeJSON(stateFile(), { ...win.getBounds(), maximized: win.isMaximized() }); } catch (e) {}
}

function createWindow() {
  const saved = readJSON(stateFile(), null);
  const opts = {
    width: 1280, height: 840, minWidth: 720, minHeight: 520,
    backgroundColor: '#f5f5f7', title: 'Canvas', autoHideMenuBar: true, icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, spellcheck: false
    }
  };
  if (saved && Number.isFinite(saved.width)) {
    opts.width = saved.width; opts.height = saved.height;
    if (Number.isFinite(saved.x)) { opts.x = saved.x; opts.y = saved.y; }
  }
  win = new BrowserWindow(opts);
  if (saved && saved.maximized) win.maximize();

  win.loadFile('index.html');

  // External links (Link cards) open in the real browser, not inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) { shell.openExternal(url); return { action: 'deny' }; }
    return { action: 'allow' };
  });

  win.on('close', (e) => {
    saveBounds();
    if (settings.closeToTray && !isQuiting) { e.preventDefault(); win.hide(); }
  });
}

function showWindow() {
  if (!win || win.isDestroyed()) { createWindow(); return; }
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}

// ---- Tray + startup ---------------------------------------------------------
function buildTray() {
  try {
    let img = nativeImage.createFromPath(iconPath);
    if (img.isEmpty()) return;                        // no icon available → skip tray
    tray = new Tray(img);
    tray.setToolTip('Canvas');
    tray.on('click', showWindow);
    updateTrayMenu();
  } catch (e) {}
}
function updateTrayMenu() {
  if (!tray) return;
  const login = app.getLoginItemSettings().openAtLogin;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Canvas', click: showWindow },
    { label: 'Check for updates…', click: () => { showWindow(); checkForUpdates(true); } },
    { type: 'separator' },
    { label: 'Start with Windows', type: 'checkbox', checked: login,
      click: (mi) => { app.setLoginItemSettings({ openAtLogin: mi.checked }); } },
    { label: 'Close button keeps it running (tray)', type: 'checkbox', checked: settings.closeToTray,
      click: (mi) => { settings.closeToTray = mi.checked; writeJSON(settingsFile(), settings); } },
    { type: 'separator' },
    { label: 'Quit Canvas', click: () => { isQuiting = true; app.quit(); } }
  ]));
}

// ---- App menu (Alt reveals it) ----------------------------------------------
function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: 'File',
      submenu: [
        { label: 'Backup all boards…', click: backupNow },
        { label: 'Restore from backup…', click: restoreNow },
        { type: 'separator' },
        { label: 'Open data folder', click: () => shell.showItemInFolder(dataFile()) },
        { label: 'Check for updates…', click: () => checkForUpdates(true) },
        { role: 'reload' },
        { type: 'separator' },
        { label: 'Quit', click: () => { isQuiting = true; app.quit(); } }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen' },
        { label: 'Start with Windows', type: 'checkbox',
          checked: app.getLoginItemSettings().openAtLogin,
          click: (mi) => { app.setLoginItemSettings({ openAtLogin: mi.checked }); updateTrayMenu(); } },
        { role: 'toggleDevTools' }
      ]
    }
  ]));
}

app.whenReady().then(() => {
  settings = readJSON(settingsFile(), { closeToTray: false }) || { closeToTray: false };
  rotateBackups();                                    // snapshot last session on launch
  buildMenu();
  createWindow();
  buildTray();

  // Check for updates a few seconds after launch (only in the installed app).
  setTimeout(() => checkForUpdates(false), 4000);

  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('before-quit', () => { isQuiting = true; saveBounds(); });

app.on('window-all-closed', () => {
  // If "close to tray" is on, the window only hides — so don't quit here.
  if (process.platform !== 'darwin' && !settings.closeToTray) app.quit();
});
