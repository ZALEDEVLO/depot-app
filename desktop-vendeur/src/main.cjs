'use strict';
const { app, BrowserWindow, Menu, dialog, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { START_URL, LOGIN_URL, sellerNavigation, localPage, resourceAllowed } = require('./security.cjs');
const TITLE = 'NAFORE DIAMA';
const statusFile = path.join(__dirname, 'status.html');
const statusURL = pathToFileURL(statusFile).href;
const localAssets = ['status.html', 'status.css', 'status.js'].map(name => pathToFileURL(path.join(__dirname, name)).href);
let window = null;
let isolatedSession = null;
let loadTimer = null;
let currentStatus = '';
let resetting = false;

app.setName('NAFORE DIAMA');
const single = app.requestSingleInstanceLock();
if (!single) app.quit();

function stopTimer() { clearTimeout(loadTimer); loadTimer = null; }
function alive() { return window && !window.isDestroyed(); }
function showStatus(reason) {
  if (!alive() || resetting || currentStatus === reason) return;
  currentStatus = reason;
  stopTimer();
  window.webContents.stop();
  window.loadFile(statusFile, { query: { reason } }).catch(() => {
    if (alive()) dialog.showErrorBox('NAFORE DIAMA', 'Impossible de charger la page locale de diagnostic.');
  });
}
function openSeller(target = START_URL) {
  if (!alive() || resetting || !sellerNavigation(target)) return;
  currentStatus = '';
  stopTimer();
  loadTimer = setTimeout(() => showStatus('network'), 30000);
  window.loadURL(target).catch(() => showStatus('network'));
}
function guardNavigation(event, url) {
  const destination = typeof url === 'string' ? url : event.url;
  if (!sellerNavigation(destination) && !localPage(destination, statusURL)) {
    event.preventDefault();
    setImmediate(() => showStatus('blocked'));
  }
}
async function clearLocalSession() {
  if (!alive() || resetting) return;
  const answer = await dialog.showMessageBox(window, {
    type: 'question', buttons: ['Annuler', 'Effacer la session locale'],
    defaultId: 0, cancelId: 0,
    message: 'Effacer la session de ce prototype sur cet ordinateur ?',
    detail: 'Cette action ne supprime aucune donnee du depot et ne deconnecte pas les autres appareils. Pour fermer normalement la session serveur, utilisez Se deconnecter dans le compte vendeur.'
  });
  if (answer.response !== 1 || !alive()) return;
  resetting = true;
  stopTimer();
  try {
    // Unload the remote document before clearing the dedicated session.
    window.webContents.stop();
    currentStatus = 'reset';
    await window.loadFile(statusFile, { query: { reason: 'reset' } });
    await isolatedSession.clearStorageData();
    await isolatedSession.clearCache();
    resetting = false;
    openSeller(LOGIN_URL);
  } catch {
    resetting = false;
    currentStatus = '';
    showStatus('network');
  }
}
function configureSession() {
  isolatedSession = session.fromPartition('persist:nafore-diama-vendeur-prototype');
  isolatedSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  isolatedSession.setPermissionCheckHandler(() => false);
  isolatedSession.on('will-download', event => { event.preventDefault(); });
  isolatedSession.webRequest.onBeforeRequest((details, callback) => {
    const allow = resourceAllowed(details.url, details.resourceType, localAssets);
    const allowedMain = details.resourceType !== 'mainFrame' || sellerNavigation(details.url) || localPage(details.url, statusURL);
    callback({ cancel: !allow || !allowedMain });
  });
}
function createWindow() {
  currentStatus = '';
  window = new BrowserWindow({
    title: TITLE, width: 1366, height: 900, minWidth: 1024, minHeight: 700,
    icon: path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'build'), 'icon.png'),
    backgroundColor: '#f4f7f4', show: false,
    webPreferences: {
      session: isolatedSession, nodeIntegration: false, nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false, contextIsolation: true, sandbox: true,
      webSecurity: true, allowRunningInsecureContent: false, webviewTag: false,
      devTools: false, safeDialogs: true, navigateOnDragDrop: false
    }
  });
  const contents = window.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-attach-webview', event => event.preventDefault());
  contents.on('will-navigate', guardNavigation);
  contents.on('will-redirect', guardNavigation);
  contents.on('will-frame-navigate', event => {
    if (!event.isMainFrame) event.preventDefault();
  });
  contents.on('page-title-updated', event => event.preventDefault());
  contents.on('did-navigate', (_event, url, code) => {
    if (!sellerNavigation(url) && !localPage(url, statusURL)) showStatus('blocked');
    else if (sellerNavigation(url) && code >= 400) showStatus('server');
  });
  // Angular also navigates with history.pushState, without a full page load.
  contents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
    if (isMainFrame && !sellerNavigation(url) && !localPage(url, statusURL)) showStatus('blocked');
  });
  contents.on('did-fail-load', (_event, code, _description, url, isMainFrame) => {
    if (isMainFrame && code !== -3 && !localPage(url, statusURL)) showStatus('network');
  });
  contents.on('did-finish-load', () => { stopTimer(); if (alive()) window.show(); });
  contents.on('render-process-gone', () => { currentStatus = ''; showStatus('network'); });
  window.on('closed', () => { stopTimer(); window = null; });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Application', submenu: [
      { label: 'Ouvrir le tableau de bord', click: () => openSeller() },
      { label: 'Recharger', accelerator: 'CmdOrCtrl+R', click: () => {
        if (!alive()) return;
        const url = window.webContents.getURL();
        openSeller(sellerNavigation(url) ? url : START_URL);
      } },
      { label: 'Effacer la session locale…', click: () => { void clearLocalSession(); } },
      { type: 'separator' }, { role: 'quit', label: 'Quitter' }
    ] },
    { label: 'Edition', submenu: [
      { role: 'undo', label: 'Annuler' }, { role: 'redo', label: 'Retablir' },
      { type: 'separator' }, { role: 'cut', label: 'Couper' },
      { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' },
      { role: 'selectAll', label: 'Tout selectionner' }
    ] },
    { label: 'Affichage', submenu: [
      { role: 'resetZoom', label: 'Taille normale' },
      { role: 'zoomIn', label: 'Agrandir' }, { role: 'zoomOut', label: 'Reduire' }
    ] },
    { label: 'Aide', submenu: [{ label: 'A propos de NAFORE DIAMA', click: () => {
      if (alive()) void dialog.showMessageBox(window, { type: 'info', message: TITLE,
        detail: 'Version ' + app.getVersion() + ' - Version de test non signee. Connexion Internet necessaire. Les donnees sont celles du serveur.' });
    } }] }
  ]));
  window.once('ready-to-show', () => { if (alive()) window.show(); });
  openSeller();
}
if (single) {
  app.on('second-instance', () => {
    if (alive()) { if (window.isMinimized()) window.restore(); window.focus(); }
  });
  app.on('certificate-error', (event, _contents, _url, _error, _certificate, callback) => {
    event.preventDefault(); callback(false);
  });
  app.whenReady().then(() => {
    app.setAppUserModelId('com.zaledev.nafore.vendeur.prototype');
    configureSession(); createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  }).catch(() => { dialog.showErrorBox('NAFORE DIAMA', 'Echec du demarrage du prototype.'); app.quit(); });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
