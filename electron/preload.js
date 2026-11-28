const { contextBridge, ipcRenderer, clipboard } = require('electron');

contextBridge.exposeInMainWorld('rssApi', {
    fetchRss: feedUrl => ipcRenderer.invoke('fetch-rss', feedUrl),
});

if (process.platform === 'linux') {
    contextBridge.exposeInMainWorld('stiyaBluetooth', {
        run: (action, address) => ipcRenderer.invoke('stiya-bluetooth:action', action, address),
    });
    contextBridge.exposeInMainWorld('linuxSettings', {
        run: action => ipcRenderer.invoke('stiya-linux:setting', action),
    });
    contextBridge.exposeInMainWorld('stiyaFiles', {
        operate: (command, args) => ipcRenderer.invoke('stiya-files:operate', command, args),
    });
}

contextBridge.exposeInMainWorld("networkAPI", {
    scanWifi: () => ipcRenderer.invoke("wifi:scan"),
    connectWifi: (ssid, password) => 
        ipcRenderer.invoke('wifi:connect', { ssid, password }),
    disconnectWifi: () => ipcRenderer.invoke('wifi:disconnect'),
    getStatus: () => ipcRenderer.invoke('network:status'),
    fetchRss: (feedUrl) => ipcRenderer.invoke("fetch-rss", feedUrl),
    on: (channel, callback) => {
        ipcRenderer.on(channel, callback);
    },
    send: (channel, args) => {
        ipcRenderer.send(channel, args);
    },
    clipboardWrite: async (text) => {
        try {
            clipboard.writeText(String(text));
            return true;
        } catch (err) {
            console.error("clipboardWrite error", err);
            throw err;
        }
    },
});

contextBridge.exposeInMainWorld('stiyaBrowser', {
    onOpenUrl: (callback) => {
        const channel = 'stiya-browser:open-url';
        const listener = (_event, url) => callback(url);
        ipcRenderer.on(channel, listener);
        return () => ipcRenderer.removeListener(channel, listener);
    },
    listDownloads: (partition) => ipcRenderer.invoke('stiya-browser:downloads', partition),
    disposePrivate: (partition) => ipcRenderer.invoke('stiya-browser:dispose-private', partition),
    savePagePdf: (id) => ipcRenderer.invoke('stiya-browser:save-pdf', id),
    listCookieSites: () => ipcRenderer.invoke('stiya-browser:cookie-sites'),
    clearSiteData: (request) => ipcRenderer.invoke('stiya-browser:clear-data', request),
    onDownloadFinished: (callback) => {
        const channel = 'stiya-browser:download-finished';
        const listener = (_event, download) => callback(download);
        ipcRenderer.on(channel, listener);
        return () => ipcRenderer.removeListener(channel, listener);
    },
    onGuestAction: (callback) => {
        const channel = 'stiya-browser:guest-action';
        const listener = (_event, guestId, action) => callback(guestId, action);
        ipcRenderer.on(channel, listener);
        return () => ipcRenderer.removeListener(channel, listener);
    },
});
