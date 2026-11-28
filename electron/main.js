import * as os from 'os';
import fs from 'fs';
import { linuxSetting } from './linuxSettings.js';
import { bluetoothAction } from './bluetooth.js';
import { scanNetworks, connectWifi, disconnectWifi, getWifiStatus } from './wifi.js';
import { createLocalFileService } from './localFiles.js';
import { app, BrowserWindow, dialog, globalShortcut, ipcMain, net, session, shell, webContents } from 'electron';
import { fetchRssFeed } from './rss.js';
import { routeWindowOpens, webLink } from './linkRouting.js';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
const browserPartition = 'persist:webcontent';
const browserHosts = new WeakSet();
const browserSessions = new Map();
const browserDownloads = new WeakMap();
let nextDownload = 0;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const liveSession = process.platform === 'linux' && process.env.STIYA_LIVE_SESSION === '1';

function getEthernetStatus() {
  const interfaces = os.networkInterfaces();

  for (const [name, netInterface] of Object.entries(interfaces)) {
    if (!netInterface) continue;
    const isLoopback = netInterface.some(int => int.internal);
    if (isLoopback) continue;

    const lowerName = name.toLowerCase();
    // Catch common wired naming patterns (eth0, en0, ethernet, etc.)
    if (lowerName.includes('eth') || lowerName.includes('en') || lowerName.includes('ethernet')) {
      const hasIp = netInterface.some(int => int.address && !int.internal);
      if (hasIp) return true;
    }
  }
  return false;
}

function browserShortcut(input) {
  if (input.isComposing) return;
  const key = input.key.toLowerCase();
  if (input.control || input.meta) {
    if (input.alt) return;
    if (key === 'tab' || key === 'pageup' || key === 'pagedown') {
      return input.shift || key === 'pageup' ? 'previous' : 'next';
    }
    if (key === 't') return input.shift ? 'reopen' : 'new';
    if (input.shift && key === 'delete') return 'siteData';
    if (input.shift && key === 'o') return 'bookmarks';
    if (key === 'n') return input.shift ? 'privateWindow' : 'window';
    if (key === '+' || key === '=') return 'zoomIn';
    if (input.shift) return;
    if (key === 'j') return 'downloads';
    if (key === 'f') return 'find';
    if (key === 'p') return 'print';
    if (key === '-') return 'zoomOut';
    if (key === '0') return 'zoomReset';
    if (key === 'd') return 'bookmark';
    if (key === 'h') return 'history';
    if (key === 'w') return 'close';
    if (key === 'l') return 'address';
    if (key === 'r') return 'reload';
  }
  if (input.alt && key === 'arrowleft') return 'back';
  if (input.alt && key === 'arrowright') return 'forward';
  if (key === 'f5') return 'reload';
}

function browserPageAllowed(address) {
  if (address === 'about:blank') return true;
  try {
    const url = new URL(address);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function setupDownloads(browserSession, notifyDesktop) {
  if (browserDownloads.has(browserSession)) return;
  const downloads = [];
  browserDownloads.set(browserSession, downloads);
  browserSession.on('will-download', (_event, item, source) => {
    const download = { id: ++nextDownload, name: item.getFilename(), received: 0, total: item.getTotalBytes(), state: 'progressing' };
    downloads.unshift(download);
    if (downloads.length > 100) downloads.pop();
    const update = state => {
      download.received = item.getReceivedBytes();
      download.total = item.getTotalBytes();
      download.state = item.isPaused() && state === 'progressing' ? 'paused' : state;
    };
    const host = notifyDesktop ? source?.hostWebContents : undefined;
    item.on('updated', (_event, state) => update(state));
    item.once('done', (_event, state) => {
      update(state);
      if ((state === 'completed' || state === 'interrupted') && host && browserHosts.has(host) && !host.isDestroyed()) {
        host.send('stiya-browser:download-finished', { id: download.id, name: download.name, state });
      }
    });
  });
}

function setupBrowserGuests(contents) {
  browserHosts.add(contents);
  routeWindowOpens(contents, url => contents.send('stiya-browser:open-url', url));
  contents.on('will-navigate', (event, address) => {
    const url = webLink(typeof address === 'string' ? address : event.url);
    if (!url) return;
    const current = new URL(contents.getURL());
    if (current.protocol !== 'file:' && current.origin === new URL(url).origin) return;
    event.preventDefault();
    contents.send('stiya-browser:open-url', url);
  });
  contents.on('will-attach-webview', (event, preferences, params) => {
    if (params.partition !== browserPartition && !/^stiya-private-[a-z0-9]{10,}$/i.test(params.partition)) return;
    if (!browserPageAllowed(params.src)) {
      event.preventDefault();
      return;
    }
    const browserSession = session.fromPartition(params.partition);
    browserSessions.set(params.partition, browserSession);
    setupDownloads(browserSession, params.partition === browserPartition);
    delete preferences.preload;
    Object.assign(preferences, { sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: false, webSecurity: true });
  });

  contents.on('did-attach-webview', (_event, guest) => {
    const browserGuest = browserDownloads.has(guest.session);
    routeWindowOpens(guest, url => {
      if (browserGuest) {
        contents.send('stiya-browser:guest-action', guest.id, { url });
      } else contents.send('stiya-browser:open-url', url);
    });
    if (!browserGuest) return;

    const limitNavigation = event => {
      if (event.isMainFrame && !browserPageAllowed(event.url)) event.preventDefault();
    };
    guest.on('will-navigate', limitNavigation);
    guest.on('will-redirect', limitNavigation);

    guest.on('before-input-event', (event, input) => {
      const command = browserShortcut(input);
      if (!command) return;
      event.preventDefault();
      if (input.type === 'keyDown' && !input.isAutoRepeat) {
        contents.send('stiya-browser:guest-action', guest.id, { command });
      }
    });
  });
}

function createWindow() {

  const bundledPreload = join(__dirname, 'preload.mjs');
  const preloadPath = fs.existsSync(bundledPreload) ? bundledPreload : join(__dirname, 'preload.js');

  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      devTools: !liveSession,
      webviewTag: true,
      contextIsolation: true, // isolate preload from page
      sandbox: true,         // enable renderer sandboxing where possible
      nodeIntegration: false, // don't expose Node in renderer
      nodeIntegrationInWorker: false,
      backgroundThrottling: true,
      preload: preloadPath,
    },
  });

  setupBrowserGuests(win.webContents);
  win.maximize();

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  const load = !app.isPackaged && devServerUrl
    ? win.loadURL(devServerUrl)
    : win.loadFile(join(__dirname, '../dist/index.html'));
  load.catch((error) => console.error('Failed to load StiyaOS:', error));

  if (liveSession || !app.isPackaged) win.removeMenu();
  if (!app.isPackaged && devServerUrl) win.webContents.openDevTools({ mode: 'detach' });
}

function requireDesktopFrame(event) {
  if (!browserHosts.has(event.sender) || event.senderFrame !== event.sender.mainFrame) {
    throw new Error('This feature is only available in the Stiya desktop.');
  }
  const frameUrl = new URL(event.senderFrame.url);
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  const expectedDesktopFile = new URL('../dist/index.html', import.meta.url);
  const isDesktop = frameUrl.protocol === 'file:'
    ? fileURLToPath(frameUrl) === fileURLToPath(expectedDesktopFile)
    : devUrl && frameUrl.origin === new URL(devUrl).origin;
  if (!isDesktop) throw new Error('Invalid desktop request.');
}

function browserSessionFor(event) {
  requireDesktopFrame(event);
  return session.fromPartition(browserPartition);
}

if (process.platform === 'linux') {
  ipcMain.handle('stiya-bluetooth:action', (event, action, address) => {
    requireDesktopFrame(event);
    return bluetoothAction(action, address);
  });
  ipcMain.handle('stiya-linux:setting', (event, action) => {
    requireDesktopFrame(event);
    return linuxSetting(action);
  });
  const localFiles = createLocalFileService({
    home: app.getPath('home'),
    pickFile: async event => {
      const owner = BrowserWindow.fromWebContents(event.sender);
      const options = { properties: ['openFile'] };
      const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
      return result.canceled ? null : result.filePaths[0];
    },
    pickDestination: async (event, name) => {
      const owner = BrowserWindow.fromWebContents(event.sender);
      const options = { title: 'Save a copy', defaultPath: join(app.getPath('downloads'), name) };
      const result = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options);
      return result.canceled ? null : result.filePath;
    },
    trashItem: path => shell.trashItem(path),
  });
  ipcMain.handle('stiya-files:operate', (event, command, args) => {
    requireDesktopFrame(event);
    return localFiles(command, args, event);
  });
}

ipcMain.handle('stiya-browser:downloads', (event, partition) => {
  browserSessionFor(event);
  const browserSession = browserSessions.get(partition);
  return browserSession ? browserDownloads.get(browserSession) ?? [] : [];
});

ipcMain.handle('stiya-browser:dispose-private', async (event, partition) => {
  browserSessionFor(event);
  if (typeof partition !== 'string' || !/^stiya-private-[a-z0-9]+$/i.test(partition)) throw new Error('Invalid private session.');
  const privateSession = browserSessions.get(partition);
  if (!privateSession) return;
  browserSessions.delete(partition);
  await privateSession.closeAllConnections();
  await privateSession.clearData();
});

ipcMain.handle('stiya-browser:save-pdf', async (event, id) => {
  browserSessionFor(event);
  const guest = Number.isSafeInteger(id) ? webContents.fromId(id) : null;
  if (!guest || guest.hostWebContents !== event.sender || !browserDownloads.has(guest.session)) throw new Error('Invalid browser tab.');
  const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
    title: 'Save page as PDF', defaultPath: 'page.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (result.canceled || !result.filePath) return false;
  const pdf = await guest.printToPDF({ printBackground: true });
  await fs.promises.writeFile(result.filePath, pdf);
  return true;
});

ipcMain.handle('stiya-browser:cookie-sites', async (event) => {
  const cookies = await browserSessionFor(event).cookies.get({});
  const sites = new Map();
  for (const cookie of cookies) {
    const domain = cookie.domain?.replace(/^\./, '');
    if (domain) sites.set(domain, (sites.get(domain) ?? 0) + 1);
  }
  return [...sites].sort(([a], [b]) => a.localeCompare(b)).map(([domain, count]) => ({ domain, count }));
});

ipcMain.handle('stiya-browser:clear-data', async (event, request) => {
  const browserSession = browserSessionFor(event);
  if (request?.kind === 'cache') {
    await browserSession.clearData({ dataTypes: ['cache'] });
    return;
  }
  const dataTypes = ['cookies', 'backgroundFetch', 'fileSystems', 'indexedDB', 'localStorage', 'serviceWorkers', 'webSQL'];
  if (request?.kind === 'allSites') {
    await browserSession.clearData({ dataTypes });
  } else if (request?.kind === 'site' && typeof request.origin === 'string' && browserPageAllowed(request.origin) && new URL(request.origin).origin === request.origin && request.origin !== 'about:blank') {
    await browserSession.clearData({ dataTypes: [...dataTypes, 'cache'], origins: [request.origin], originMatchingMode: 'origin-in-all-contexts' });
  } else {
    throw new Error('Invalid browser data request.');
  }
  await browserSession.cookies.flushStore();
});

// IPC Handlers
ipcMain.handle('wifi:scan', async (event) => {
  requireDesktopFrame(event);
  try {
    return await scanNetworks();
  } catch (error) {
    throw new Error(error?.cmd ? 'Failed to scan for Wi-Fi networks.' : error.message);
  }
});

ipcMain.handle('wifi:connect', (event, credentials) => {
  requireDesktopFrame(event);
  return connectWifi(credentials);
});

ipcMain.handle('wifi:disconnect', (event) => {
  requireDesktopFrame(event);
  return disconnectWifi();
});

ipcMain.handle('network:status', async (event) => {
  requireDesktopFrame(event);
  const status = await getWifiStatus().catch(() => ({
    wifiConnected: false,
    activeSsid: null,
    signalStrength: 0,
  }));
  return { ethernetConnected: getEthernetStatus(), ...status };
});

ipcMain.handle('fetch-rss', (event, feedUrl) => {
  requireDesktopFrame(event);
  return fetchRssFeed(url => net.request(url), feedUrl);
});

// App Lifecycle
app.whenReady().then(() => {
  createWindow();
  if (liveSession) return;

  globalShortcut.register("F11", () => {
    const win = BrowserWindow.getFocusedWindow();
    if (win) {
      win.setFullScreen(!win.isFullScreen());
    }
  });

  globalShortcut.register("F12", () => {
    const win = BrowserWindow.getFocusedWindow();
    if (win) {
      win.webContents.toggleDevTools();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    globalShortcut.unregisterAll();
    app.quit();
  }
});

app.on("will-quit", () => globalShortcut.unregisterAll());
