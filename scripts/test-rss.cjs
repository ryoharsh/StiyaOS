const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const ts = require('typescript');

const xml = '<?xml version="1.0"?><rss version="2.0"><channel><title>News</title><item><title>नमस्ते दुनिया</title><link>https://example.com/news</link><description>Latest news</description></item></channel></rss>';
const feedUrl = 'https://feeds.feedburner.com/ndtvnews-trending-news';
function renderer({ bridge, fetch, protocol = 'http:' }) {
  const module = { exports: {} };
  const cache = new Map();
  const source = fs.readFileSync(path.join(__dirname, '../src/api/rss.ts'), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
    module, exports: module.exports,
    require: name => name === 'react' ? {} : require(name),
    window: { rssApi: bridge, location: { protocol }, setTimeout, clearTimeout },
    localStorage: { getItem: key => cache.get(key), setItem: (key, value) => cache.set(key, value) },
    fetch, AbortController, URL, setTimeout,
  });
  return module.exports.fetchRss;
}
function fakeRequest(mode = 'success') {
  const request = new EventEmitter();
  request.aborted = false;
  request.headers = {};
  request.setHeader = (name, value) => { request.headers[name] = value; };
  request.abort = () => { request.aborted = true; };
  request.end = () => {
    if (mode === 'timeout') return;
    if (mode === 'network') return request.emit('error', Error('Disconnected'));
    const response = new EventEmitter();
    response.statusCode = mode === '403' ? 403 : 200;
    request.emit('response', response);
    if (mode === '403') return;
    if (mode === 'large') response.emit('data', Buffer.alloc(2 * 1024 * 1024 + 1));
    else {
      const bytes = Buffer.from(xml);
      const split = bytes.indexOf(Buffer.from('न')) + 1;
      response.emit('data', bytes.subarray(0, split));
      response.emit('data', bytes.subarray(split));
    }
    response.emit('end');
  };
  return request;
}

(async () => {
  const exposed = {}, invokes = [];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../electron/preload.js'), 'utf8'), {
    require: () => ({ contextBridge: { exposeInMainWorld: (name, api) => { exposed[name] = api; } },
      ipcRenderer: { invoke: (channel, url) => { invokes.push([channel, url]); return Promise.resolve(xml); } } }),
    process: { platform: 'win32' },
  });
  const desktop = renderer({ bridge: exposed.rssApi, fetch: () => { throw Error('Desktop must not use browser or proxy fetch'); } });
  assert.equal((await desktop({ url: feedUrl })).items[0].title, 'नमस्ते दुनिया');
  assert.equal(invokes[0].join('|'), 'fetch-rss|' + feedUrl);
  const failedDesktop = renderer({ bridge: { fetchRss: async () => { throw Error('Feed HTTP 403'); } }, fetch: () => { throw Error('Unexpected fallback'); } });
  await assert.rejects(() => failedDesktop({ retries: 0 }), /Feed HTTP 403/);

  const calls = [];
  const browser = renderer({ fetch: async url => { calls.push(url); return { ok: true, text: async () => xml }; } });
  assert.equal((await browser({ url: feedUrl, retries: 0 })).items.length, 1);
  assert.equal(calls[0], '/api/rss/ndtvnews-trending-news');
  const deniedCalls = [];
  const denied = renderer({ fetch: async url => { deniedCalls.push(url); return { ok: false, status: 403 }; } });
  await assert.rejects(() => denied({ retries: 0 }), /HTTP 403/);
  assert.equal(deniedCalls.length, 1);
  assert.equal(deniedCalls.some(url => url.includes('corsproxy.io')), false);
  const custom = renderer({ fetch: async url => { assert.equal(url, 'https://example.com/feed'); return { ok: true, text: async () => xml }; } });
  await custom({ url: 'https://example.com/feed', retries: 0 });
  const configuredCalls = [];
  const configured = renderer({ fetch: async url => {
    configuredCalls.push(url);
    if (!url.startsWith('/own-proxy')) throw Error('Direct feed failed');
    return { ok: true, text: async () => xml };
  } });
  await configured({ retries: 0, proxyUrlBuilder: url => '/own-proxy?url=' + encodeURIComponent(url) });
  assert.equal(configuredCalls.length, 2);
  const invalid = renderer({ fetch: async () => ({ ok: true, text: async () => '<html><body>Denied</body></html>' }) });
  await assert.rejects(() => invalid({ retries: 0 }), /valid RSS or Atom/);
  const stalled = renderer({ fetch: async (_url, { signal }) => ({ ok: true,
    text: () => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Error('Body timed out')))) }) });
  await assert.rejects(() => stalled({ retries: 0, timeoutMs: 10 }), /Body timed out/);

  const { fetchRssFeed } = await import(pathToFileURL(path.join(__dirname, '../electron/rss.js')).href);
  const success = fakeRequest();
  assert.equal(await fetchRssFeed(() => success, feedUrl), xml);
  assert.ok(success.headers.Accept.includes('application/rss+xml'));
  for (const [mode, expected] of [['403', /HTTP 403/], ['large', /too large/], ['timeout', /timed out/], ['network', /connect/]]) {
    const request = fakeRequest(mode);
    await assert.rejects(() => fetchRssFeed(() => request, feedUrl, 10), expected);
    if (mode !== 'network') assert.equal(request.aborted, true);
  }
  for (const url of ['file:///etc/passwd', 'http://example.com/feed', 'https://user:password@example.com/feed']) {
    await assert.rejects(() => fetchRssFeed(() => { throw Error('Must not request invalid URL'); }, url), /HTTPS/);
  }
  console.log('Passed preload/renderer bridge, desktop no-proxy path, local preview route, explicit proxy support, provider failures, XML validation, UTF-8 chunks, body/request timeouts, size limits, and URL checks.');
})().catch(error => { console.error(error); process.exitCode = 1; });
