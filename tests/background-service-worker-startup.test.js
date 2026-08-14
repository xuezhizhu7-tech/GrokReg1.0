const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

function createChromeApiProxy(registeredListeners, label = 'chrome') {
  const callable = function () {
    return Promise.resolve(undefined);
  };
  return new Proxy(callable, {
    get(target, property) {
      if (property === 'then') return undefined;
      if (property === 'lastError') return null;
      if (property === Symbol.toPrimitive) return () => label;
      if (property === 'toString') return () => label;
      if (property === 'addListener') {
        return (listener) => registeredListeners.push({ label, listener });
      }
      if (property === 'hasListener') return () => false;
      if (property === 'removeListener') return () => {};
      if (!(property in target)) {
        target[property] = createChromeApiProxy(
          registeredListeners,
          `${label}.${String(property)}`
        );
      }
      return target[property];
    },
    apply() {
      return Promise.resolve(undefined);
    },
  });
}

test('background service worker starts and registers the extension action listener', async () => {
  const root = process.cwd();
  const registeredListeners = [];
  const backgroundErrors = [];
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  const chrome = createChromeApiProxy(registeredListeners);

  chrome.runtime.lastError = null;
  chrome.runtime.getManifest = () => manifest;
  chrome.runtime.getURL = (value = '') => `chrome-extension://test/${value}`;
  chrome.storage.local.get = async () => ({});
  chrome.storage.session.get = async () => ({});
  chrome.storage.sync.get = async () => ({});
  chrome.tabs.query = async () => [];
  chrome.tabs.get = async (id) => ({
    id,
    windowId: 1,
    status: 'complete',
    url: 'https://example.com/',
  });
  chrome.alarms.get = async () => null;
  chrome.cookies.getAll = async () => [];
  chrome.windows.getCurrent = async () => ({ id: 1 });

  const context = {
    console: {
      log() {},
      warn() {},
      error(...args) {
        backgroundErrors.push(args.map((item) => String(item)).join(' '));
      },
    },
    chrome,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    AbortController,
    Blob,
    FormData,
    Headers,
    Request,
    Response,
    crypto: webcrypto,
    fetch: async () => new Response('{}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
    structuredClone,
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 1,
    clearInterval() {},
    atob: (value) => Buffer.from(value, 'base64').toString('binary'),
    btoa: (value) => Buffer.from(value, 'binary').toString('base64'),
  };
  context.self = context;
  context.globalThis = context;
  vm.createContext(context);
  context.importScripts = (...files) => {
    for (const file of files) {
      const filename = path.join(root, file);
      vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
    }
  };

  const backgroundPath = path.join(root, 'background.js');
  vm.runInContext(fs.readFileSync(backgroundPath, 'utf8'), context, {
    filename: backgroundPath,
  });

  assert.ok(
    registeredListeners.some(({ label }) => label === 'chrome.action.onClicked'),
    'Service Worker 启动后应注册扩展图标点击监听'
  );
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  assert.doesNotMatch(backgroundErrors.join('\n'), /ReferenceError/);
});
