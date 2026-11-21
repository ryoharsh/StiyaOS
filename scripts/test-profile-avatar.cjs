const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const zustand = require('zustand');

const memory = new Map();
let failWrites = false;
let auth = { email: 'Alice@example.com', username: 'alice', avatar: 'https://example.com/alice.jpg' };
const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => {
  if (failWrites) throw Error('Storage full');
  memory.set(key, value);
} };
const setup = { useSetupStore: select => select({ wizardData: { auth } }) };
const stateLibrary = { create: initialize => {
  const store = zustand.create(initialize);
  const select = selector => selector(store.getState());
  select.getState = store.getState;
  return select;
} };
function load(file, modules = {}, globals = {}) {
  const module = { exports: {} };
  const location = path.resolve(__dirname, '..', file);
  const code = ts.transpileModule(fs.readFileSync(location, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const resolve = name => {
    if (modules[name]) return modules[name];
    if (name === 'zustand') return stateLibrary;
    if (name === './useSetupStore') return setup;
    if (name.startsWith('.')) {
      const absolute = path.resolve(path.dirname(location), name);
      const target = [absolute, absolute + '.ts', absolute + '.tsx'].find(file => fs.existsSync(file));
      return load(path.relative(path.resolve(__dirname, '..'), target), modules, globals);
    }
    return require(name);
  };
  vm.runInNewContext(code, { module, exports: module.exports, require: resolve, localStorage: storage, ...globals });
  return module.exports;
}

const utils = load('src/utils/profileAvatar.ts');
const profiles = load('src/store/useProfileAvatar.ts');
const store = profiles.useProfileAvatars;
const ProfileAvatar = load('src/components/ProfileAvatar.tsx', { '../store/useProfileAvatar': profiles }).ProfileAvatar;
const alice = utils.profileAccountKey(auth);
const photoA = 'data:image/jpeg;base64,cGhvdG8=';
const photoB = 'data:image/png;base64,cGljdHVyZQ==';
assert.equal(profiles.useAccountAvatar(), auth.avatar);
store.getState().setAvatar(alice, photoA);
assert.equal(ProfileAvatar({}).props.src, photoA);
assert.equal(load('src/store/useProfileAvatar.ts').useAccountAvatar(), photoA);
auth = { email: 'bob@example.com', username: 'bob', avatar: 'https://example.com/bob.jpg' };
const bob = utils.profileAccountKey(auth);
assert.equal(profiles.useAccountAvatar(), auth.avatar);
store.getState().setAvatar(bob, photoB);
assert.equal(profiles.useAccountAvatar(), photoB);
auth = null;
assert.equal(profiles.useAccountAvatar(), utils.defaultProfileAvatar);
auth = { email: ' ALICE@EXAMPLE.COM ', avatar: 'https://example.com/alice.jpg' };
assert.equal(profiles.useAccountAvatar(), photoA);
store.getState().setAvatar(alice, null);
assert.equal(profiles.useAccountAvatar(), utils.defaultProfileAvatar);
assert.equal(load('src/store/useProfileAvatar.ts').useAccountAvatar(), utils.defaultProfileAvatar);
assert.equal(store.getState().avatars[bob], photoB);
failWrites = true;
assert.throws(() => store.getState().setAvatar(alice, photoA), /Storage full/);
assert.equal(store.getState().avatars[alice], null);
failWrites = false;
assert.throws(() => store.getState().setAvatar(alice, 'data:image/svg+xml,<svg/>'), /valid profile photo/);
assert.throws(() => store.getState().setAvatar('invalid-key', photoA), /valid profile photo/);
assert.equal(Object.keys(profiles.normalizeAvatars({ [alice]: photoA, invalid: photoB, 'email:bad': 'javascript:alert(1)' })).length, 1);
assert.equal(utils.profileAccountKey({ username: ' Alice ' }), 'username:alice');
const image = ProfileAvatar({ alt: 'Alice' });
const target = { src: 'https://example.com/broken.jpg', getAttribute() { return this.src; } };
image.props.onError({ currentTarget: target });
assert.equal(target.src, utils.defaultProfileAvatar);
image.props.onError({ currentTarget: target });
assert.equal(target.src, utils.defaultProfileAvatar);

let closed = false, drawArguments;
const imageUtils = load('src/utils/profileAvatar.ts', {}, {
  createImageBitmap: async () => ({ width: 800, height: 400, close() { closed = true; } }),
  document: { createElement: () => ({
    getContext: () => ({ fillRect() {}, drawImage: (...args) => { drawArguments = args; } }),
    toDataURL: (format, quality) => { assert.equal(format, 'image/jpeg'); assert.equal(quality, .9); return photoA; },
  }) },
});
(async () => {
  assert.equal(await imageUtils.readProfileAvatar({ type: 'image/png', size: 1024 }), photoA);
  assert.equal(drawArguments.slice(1).join(','), '200,0,400,400,0,0,256,256');
  assert.equal(closed, true);
  await assert.rejects(() => imageUtils.readProfileAvatar({ type: 'image/png', size: 6 * 1024 * 1024 }), /under 5 MB/);
  await assert.rejects(() => imageUtils.readProfileAvatar({ type: 'image/svg+xml', size: 1024 }), /Choose a PNG/);
  const corrupt = load('src/utils/profileAvatar.ts', {}, { createImageBitmap: async () => { throw Error('bad image'); } });
  await assert.rejects(() => corrupt.readProfileAvatar({ type: 'image/png', size: 1024 }), /could not be opened/);
  console.log('Passed account separation, sign-out/sign-in, persistence, removal, storage rollback, avatar validation, shared profile rendering, fallback, square crop, resize, and corrupt/oversized upload checks.');
})().catch(error => { console.error(error); process.exitCode = 1; });
