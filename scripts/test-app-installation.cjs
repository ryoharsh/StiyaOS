const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
const React = require('react');

const memory = new Map();
let failWrites = false;
const storage = {
  getItem: key => memory.get(key) ?? null,
  setItem: (key, value) => {
    if (failWrites) throw Error('Storage full');
    memory.set(key, value);
  },
};

function load(file, resolve = require, globals = {}) {
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const resolveLocal = name => {
    const local = path.resolve(path.dirname(path.join(__dirname, '..', file)), name);
    if (name.startsWith('.') && /\.(svg|png|ico)$/.test(name)) return { __esModule: true, default: local };
    try { return resolve(name); }
    catch (error) {
      if (name.startsWith('.')) {
        const target = [local, local + '.ts', local + '.tsx'].find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
        if (target) return load(path.relative(path.join(__dirname, '..'), target), require, globals);
      }
      throw error;
    }
  };
  vm.runInNewContext(code, { module, exports: module.exports, require: resolveLocal, URL, crypto: require('node:crypto').webcrypto, localStorage: storage, ...globals });
  return module.exports;
}

const apps = load('src/store/useInstalledApps.ts');
const store = apps.useInstalledApps;
for (const id of apps.protectedApps) assert.throws(() => store.getState().uninstall(id), /required/);
for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'http://example.com', 'https://user:pass@example.com']) {
  assert.throws(() => apps.normalizeAppUrl(url));
}
assert.throws(() => store.getState().addCustom(' ', 'https://example.com'), /name/);
const id = store.getState().addCustom('My Tool', 'https://example.com/#/editor');
assert.equal(store.getState().customApps[0].url, 'https://example.com/#/editor');
assert.equal(store.getState().addCustom('Duplicate', 'https://example.com/#/editor'), id);
assert.equal(store.getState().customApps.length, 1);
store.getState().uninstall(id);
assert.ok(store.getState().removedIds.includes(id));
store.getState().install(id);
assert.ok(!store.getState().removedIds.includes(id));
assert.equal(load('src/store/useInstalledApps.ts').useInstalledApps.getState().customApps[0].id, id);
failWrites = true;
assert.throws(() => store.getState().uninstall(id), /Storage full/);
assert.ok(!store.getState().removedIds.includes(id));
failWrites = false;
const normalized = apps.normalizeAppState({
  removedIds: ['appstore', 'settings', 'spotify', 'spotify'],
  customApps: [{ id: 'settings', name: 'Bad', url: 'https://example.com' }, { id: 'custom-bad', name: 'Bad', url: 'javascript:alert(1)' }],
});
assert.equal(normalized.customApps.length, 0);
assert.equal(normalized.removedIds.join(','), 'spotify');

const tiles = load('src/apps/webView/webAppCatalog.ts');
for (const app of tiles.webApps) {
  assert.ok(fs.existsSync(tiles.webAppIcon(app)), app.id + ' has a bundled icon');
}
const iconUtils = load('src/utils/appIcons.ts');
const uploadedIcon = 'data:image/png;base64,aWNvbg==';
assert.ok(iconUtils.isStoredAppIcon(uploadedIcon));
assert.equal(iconUtils.isStoredAppIcon('data:image/svg+xml,<svg onload="alert(1)"/>'), false);
assert.equal(iconUtils.websiteAppIcon('https://example.com/path'), 'https://example.com/favicon.ico');
assert.equal(iconUtils.websiteAppIcon('javascript:alert(1)'), iconUtils.defaultAppIcon);
store.getState().setIcon(id, uploadedIcon);
assert.equal(load('src/store/useInstalledApps.ts').useInstalledApps.getState().customApps[0].icon, uploadedIcon);
assert.throws(() => store.getState().setIcon(id, 'https://example.com/icon.svg'), /valid app icon/);
const AppIcon = load('src/components/AppIcon.tsx').AppIcon;
const image = AppIcon({ src: 'https://example.com/missing.ico', alt: 'Example' });
const target = { src: 'https://example.com/missing.ico', getAttribute() { return this.src; } };
image.props.onError({ currentTarget: target });
assert.equal(target.src, iconUtils.defaultAppIcon);
image.props.onError({ currentTarget: target });
assert.equal(target.src, iconUtils.defaultAppIcon);
assert.equal(AppIcon({ alt: 'Missing' }).props.src, iconUtils.defaultAppIcon);
let slots = [], cursor = 0, tree;
const opened = [], closed = [], recent = [], updates = [];
const react = {
  ...React,
  useState: initial => {
    const index = cursor++;
    if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
    return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
  },
  useEffect() {},
  useRef: value => ({ current: value }),
};
const base = {
  appstore: { id: 'appstore', name: 'App Store', icon: 'icon', component: React.createElement('div') },
  settings: { id: 'settings', name: 'Settings', icon: 'icon', component: React.createElement('div') },
  codepen: { id: 'codepen', name: 'CodePen', icon: 'icon', component: React.createElement('webview', { url: 'https://codepen.io/' }) },
};
const registry = load('src/apps/webView/installedAppRegistry.tsx', name => name === '../appRegistry' ? { allApps: base }
  : name === './webAppCatalog' ? tiles : name === './webViewApps' ? { default: 'webview' } : require(name));
function context() {
  const availableApps = registry.availableAppRegistry(store.getState().customApps);
  return { availableApps, allApps: Object.fromEntries(Object.entries(availableApps).filter(([id]) => !store.getState().removedIds.includes(id))),
    openApp: id => opened.push(id), defaultPinnedApps: ['codepen'],
    windowManager: { windows: [{ appId: 'codepen', instanceId: 'running-codepen' }], closeWindow: id => closed.push(id) } };
}
const settings = { preferences: { pinnedApps: ['codepen'], startPinnedApps: ['codepen'] }, update: (key, value) => updates.push([key, value]) };
const AppStore = load('src/apps/appstore/appstore.tsx', name => name === 'react' ? react
  : name.includes('useAppManager') ? { useAppManager: context }
    : name.includes('useInstalledApps') ? { ...apps, useInstalledApps: () => store.getState() }
      : name.includes('useStiyaSettings') ? { useStiyaSettings: { getState: () => settings } }
        : name.includes('useRecentApps') ? { useRecentApps: { getState: () => ({ remove: id => recent.push(id) }) } }
          : name === './catalog' ? { categories: ['Utilities', 'Developer'], listings: { codepen: { category: 'Developer', description: 'Code editor', kind: 'Web app' } } }
            : name.endsWith('.css') ? {} : name.includes('MediaUI') ? { MediaHeader: 'header', MediaToast: 'aside' }
              : name === '@phosphor-icons/react' ? new Proxy({}, { get: () => 'svg' }) : require(name));
function render() { cursor = 0; tree = AppStore.default(); }
function walk(node) {
  if (Array.isArray(node)) return node.flatMap(walk);
  if (!node || typeof node !== 'object') return [];
  return [node, ...walk(node.props?.children)];
}
function nodes() { return walk(tree); }
function button(label) { return nodes().find(node => node.type === 'button' && node.props['aria-label'] === label); }
render();
assert.equal(button('Uninstall App Store'), undefined);
button('Uninstall CodePen').props.onClick(); render();
assert.ok(button('Install CodePen'));
assert.equal(context().allApps.codepen, undefined);
assert.equal(closed[0], 'running-codepen');
assert.equal(recent[0], 'codepen');
assert.ok(updates.every(([, values]) => !values.includes('codepen')));
button('Install CodePen').props.onClick(); render();
button('Open CodePen').props.onClick();
assert.equal(opened[0], 'codepen');
for (const [placeholder, value] of [['My app', 'My Website'], ['https://example.com', 'https://my.example.org/']]) {
  nodes().find(node => node.type === 'input' && node.props.placeholder === placeholder).props.onChange({ target: { value } }); render();
}
nodes().find(node => node.type === 'form').props.onSubmit({ preventDefault() {} }); render();
const custom = store.getState().customApps.find(app => app.name === 'My Website');
assert.ok(custom);
assert.ok(button('Open My Website'));
button('Uninstall My Website').props.onClick(); render();
assert.ok(button('Install My Website'));
assert.equal(context().allApps[custom.id], undefined);
const installedTab = nodes().find(node => node.type === 'button' && Array.isArray(node.props.children) && node.props.children.includes('Installed'));
installedTab.props.onClick(); render();
assert.equal(button('Install My Website'), undefined);
assert.ok(button('Open CodePen'));
for (const [placeholder, value] of [['My app', 'CodePen Again'], ['https://example.com', 'https://codepen.io/']]) {
  nodes().find(node => node.type === 'input' && node.props.placeholder === placeholder).props.onChange({ target: { value } }); render();
}
const beforeDuplicate = store.getState().customApps.length;
nodes().find(node => node.type === 'form').props.onSubmit({ preventDefault() {} }); render();
assert.equal(store.getState().customApps.length, beforeDuplicate);
assert.equal(store.getState().customApps.some(app => app.name === 'CodePen Again'), false);

// App-list changes must update shortcuts without moving retained icons.
slots = [];
const effects = [], frames = [];
const desktopHooks = load('src/hooks/useDesktopIcons.ts', () => ({ ...react,
  useCallback: callback => callback,
  useEffect: callback => effects.push(callback),
}), { window: { innerHeight: 800 }, requestAnimationFrame: callback => frames.push(callback), cancelAnimationFrame() {} });
let desktopApps = [{ id: 'one', name: 'One', icon: 'icon', x: 0, y: 0 }, { id: 'two', name: 'Two', icon: 'icon', x: 0, y: 0 }];
const desktopEl = { clientHeight: 800, getBoundingClientRect: () => ({ height: 800 }) };
function renderShortcuts() {
  cursor = 0; effects.length = 0;
  const result = desktopHooks.useDesktopIcons({ icons: desktopApps, desktopEl, taskbarHeight: 64 });
  effects.forEach(effect => effect());
  while (frames.length) frames.shift()();
  return result;
}
renderShortcuts();
const before = renderShortcuts().icons.find(app => app.id === 'two');
desktopApps = [desktopApps[1], { id: 'three', name: 'Three', icon: 'icon', x: 0, y: 0 }];
renderShortcuts();
const after = renderShortcuts().icons;
assert.equal(after.some(app => app.id === 'one'), false);
assert.equal(after.some(app => app.id === 'three'), true);
assert.equal(after.find(app => app.id === 'two').x, before.x);
assert.equal(after.find(app => app.id === 'two').y, before.y);
assert.equal(new Set(after.map(app => `${app.x},${app.y}`)).size, after.length);
desktopApps = desktopApps.map(app => app.id === 'two' ? { ...app, icon: 'updated-icon' } : app);
renderShortcuts();
assert.equal(renderShortcuts().icons.find(app => app.id === 'two').icon, 'updated-icon');

let bitmapClosed = false, drawArguments;
const imageUtils = load('src/utils/appIcons.ts', require, {
  createImageBitmap: async () => ({ width: 256, height: 128, close() { bitmapClosed = true; } }),
  document: { createElement: () => ({ getContext: () => ({ drawImage: (...args) => { drawArguments = args; } }), toDataURL: () => uploadedIcon }) },
});
(async () => {
  assert.equal(await imageUtils.readAppIcon({ type: 'image/png', size: 1024 }), uploadedIcon);
  assert.equal(bitmapClosed, true);
  assert.equal(drawArguments.slice(1).join(','), '0,32,128,64');
  await assert.rejects(() => imageUtils.readAppIcon({ type: 'image/svg+xml', size: 1024 }), /Choose a PNG/);
  await assert.rejects(() => imageUtils.readAppIcon({ type: 'image/png', size: 3 * 1024 * 1024 }), /under 2 MB/);
  console.log('Passed bundled icons, upload resize/validation/persistence, broken-icon fallback, website icons, app lifecycle, installer controls, protected apps, persistence, duplicate detection, deep links, storage rollback, shortcut reconciliation, and window/pin/recent cleanup.');
})().catch(error => { console.error(error); process.exitCode = 1; });
