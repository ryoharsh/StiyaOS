const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { pathToFileURL } = require('node:url');
const ts = require('typescript');
const React = require('react');
const zustand = require('zustand');

function load(file, modules = {}, globals = {}) {
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, URL,
    require: name => modules[name] ?? require(name), ...globals });
  return module.exports;
}
function content(session = new EventEmitter()) {
  const source = new EventEmitter();
  source.session = session;
  source.setWindowOpenHandler = handler => { source.open = handler; };
  source.send = (...args) => source.messages.push(args);
  source.messages = [];
  source.getURL = () => 'file:///stiya/dist/index.html';
  return source;
}

(async () => {
  const native = await import(pathToFileURL(path.join(__dirname, '../electron/linkRouting.js')).href);
  const host = content();
  const sessions = new Map();
  const getSession = key => {
    if (!sessions.has(key)) sessions.set(key, new EventEmitter());
    return sessions.get(key);
  };
  let nativeWindows = 0;
  const source = fs.readFileSync(path.join(__dirname, '../electron/main.js'), 'utf8')
    .replaceAll('import.meta.url', JSON.stringify(pathToFileURL(path.join(__dirname, '../electron/main.js')).href));
  const electron = { BrowserWindow: class { constructor() { nativeWindows++; } },
    app: { whenReady: () => ({ then() {} }), on() {} }, ipcMain: { handle() {} },
    session: { fromPartition: getSession }, globalShortcut: {}, net: {}, webContents: {} };
  const module = { exports: {} };
  const context = vm.createContext({ module, exports: module.exports, URL, console, Buffer,
    process: { platform: 'win32', env: {} },
    require: name => name === 'electron' ? electron : name === './linkRouting.js' ? native
      : name === './wifi.js' || name === './localFiles.js' || name === './rss.js' ? {} : require(name), host });
  vm.runInContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context);
  vm.runInContext('setupBrowserGuests(host)', context);
  assert.equal(host.open({ url: 'https://example.com/shell' }).action, 'deny');
  assert.equal(host.messages.pop()[0], 'stiya-browser:open-url');
  for (const url of ['about:blank', 'file:///private', 'javascript:alert(1)', 'https://user:pass@example.com/']) {
    const count = host.messages.length;
    assert.equal(host.open({ url }).action, 'deny');
    assert.equal(host.messages.length, count);
  }
  let prevented = false;
  host.emit('will-navigate', { preventDefault() { prevented = true; } }, 'https://example.com/article');
  assert.equal(prevented, true);
  assert.equal(host.messages.pop()[1], 'https://example.com/article');
  host.getURL = () => 'http://localhost:5173/desktop';
  prevented = false;
  host.emit('will-navigate', { preventDefault() { prevented = true; } }, 'http://localhost:5173/signIn');
  assert.equal(prevented, false);

  for (const [partition, expected] of [
    ['persist:webcontent', 'stiya-browser:guest-action'],
    ['stiya-private-0123456789abcdef0123456789abcdef', 'stiya-browser:guest-action'],
    ['', 'stiya-browser:open-url'], ['stiya-private-gamehub', 'stiya-browser:open-url'],
  ]) {
    host.emit('will-attach-webview', { preventDefault() { throw Error('Valid guest rejected'); } }, {}, { partition, src: 'https://example.com/' });
    const guest = content(getSession(partition));
    guest.id = 42;
    host.emit('did-attach-webview', {}, guest);
    assert.equal(guest.open({ url: 'https://example.com/popup' }).action, 'deny');
    const action = host.messages.pop();
    assert.equal(action[0], expected, partition);
    if (expected.endsWith('guest-action')) assert.equal(action[2].url, 'https://example.com/popup');
    else assert.equal(action[1], 'https://example.com/popup');
  }
  assert.equal(nativeWindows, 0);

  const state = load('src/apps/chrome/browserState.ts');
  const queue = load('src/store/useBrowserLinks.ts', { '../apps/chrome/browserState': state });
  const effects = [], listeners = {}, dom = {};
  let received, opened = 0;
  const focuses = [];
  const normal = { id: 'chrome', component: React.createElement('div') };
  const manager = { windows: [], openWindow: () => 'browser-' + ++opened, unminimizeWindow: id => focuses.push(id) };
  class Element { closest() { return this.anchor; } }
  load('src/hooks/useBrowserLinks.ts', {
    react: { ...React, useCallback: fn => fn, useEffect: fn => effects.push(fn), useEffectEvent: fn => fn, useRef: value => ({ current: value }) },
    '../apps/chrome/browserState': state, '../store/useBrowserLinks': queue,
  }, { Element, window: { location: { origin: 'http://localhost:5173' }, stiyaBrowser: { onOpenUrl: callback => { received = callback; return () => {}; } } },
    document: { addEventListener: (name, callback) => { dom[name] = callback; }, removeEventListener() {} } }).useOpenBrowserUrl(manager, normal, () => {});
  effects.forEach(effect => effect());
  received('https://example.com/one');
  received('https://example.com/two');
  assert.equal(opened, 1, 'rapid links reuse the opening Browser');
  assert.equal(queue.useBrowserLinks.getState().take('browser-1').map(link => link.url).join('|'), 'https://example.com/one|https://example.com/two');
  assert.equal(queue.useBrowserLinks.getState().take('browser-1').length, 0, 'requests are consumed once');
  manager.windows = [{ instanceId: 'browser-1', appId: 'chrome', state: 'minimized', component: React.createElement('div') },
    { instanceId: 'private', appId: 'chrome', state: 'open', component: React.createElement('div', { privatePartition: 'private' }) }];
  effects[0]();
  received('https://example.com/three');
  assert.equal(opened, 1);
  assert.equal(focuses.at(-1), 'browser-1', 'normal external links do not enter a private Browser');
  assert.equal(queue.useBrowserLinks.getState().take('browser-1').length, 1);
  const anchor = { href: 'https://example.com/article', target: '_blank', hasAttribute: () => false, getAttribute: () => 'https://example.com/article' };
  const child = new Element(); child.anchor = anchor;
  let clicked = false;
  dom.click({ target: child, button: 0, preventDefault() { clicked = true; } });
  assert.equal(clicked, true);
  assert.equal(queue.useBrowserLinks.getState().take('browser-1')[0].url, anchor.href);
  anchor.hasAttribute = () => true;
  clicked = false;
  dom.click({ target: child, button: 0, preventDefault() { clicked = true; } });
  assert.equal(clicked, false, 'downloads keep their normal behavior');
  const count = opened;
  received('file:///private');
  received('javascript:alert(1)');
  assert.equal(opened, count);

  const exposed = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../electron/preload.js'), 'utf8'), {
    require: () => ({ contextBridge: { exposeInMainWorld: (name, api) => { exposed[name] = api; } },
      ipcRenderer: { on: (name, callback) => { listeners[name] = callback; }, removeListener: name => { delete listeners[name]; } } }), process: { platform: 'win32' },
  });
  let delivered;
  const unsubscribe = exposed.stiyaBrowser.onOpenUrl(url => { delivered = url; });
  listeners['stiya-browser:open-url']({}, 'https://example.com/from-native');
  assert.equal(delivered, 'https://example.com/from-native');
  unsubscribe();
  assert.equal(listeners['stiya-browser:open-url'], undefined);
  console.log('Passed shell/app/game/private pop-up routing, native-window denial, shell navigation, bridge cleanup, rapid-link queueing, Browser reuse/focus, private isolation, anchor routing, downloads, and invalid URLs.');
})().catch(error => { console.error(error); process.exitCode = 1; });
