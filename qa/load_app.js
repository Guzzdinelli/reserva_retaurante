const fs = require('fs');
const vm = require('vm');
const path = require('path');

function createLocalStorage(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, value) { store.set(key, String(value)); },
    removeItem(key) { store.delete(key); },
    clear() { store.clear(); },
    key(index) { return [...store.keys()][index] || null; },
    get length() { return store.size; },
    dump() { return Object.fromEntries(store.entries()); },
  };
}

function baseContext({ search = '', localSeed = {}, downloads = [] } = {}) {
  const localStorage = createLocalStorage(localSeed);
  const context = {
    console,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    localStorage,
    window: { location: { search } },
    document: {
      addEventListener() {},
      querySelectorAll() { return []; },
      querySelector() { return null; },
      getElementById() { return null; },
      createElement() {
        return {
          className: '',
          innerHTML: '',
          href: '',
          download: '',
          remove() {},
          click() { downloads.push({ href: this.href, download: this.download }); },
          setAttribute() {},
        };
      },
      body: { appendChild() {} },
    },
    indexedDB: {},
    Blob: function Blob(parts, options) { this.parts = parts; this.options = options; },
    URL: { createObjectURL() { return 'blob:test'; }, revokeObjectURL() {} },
  };
  context.globalThis = context;
  return { context, localStorage };
}

function loadApp(extraExports = '', { search = '', localSeed = {} } = {}) {
  const root = path.join(__dirname, '..');
  const sources = [
    fs.readFileSync(path.join(root, 'js', 'core-utils.js'), 'utf8'),
    fs.readFileSync(path.join(root, 'js', 'core-storage.js'), 'utf8'),
    fs.readFileSync(path.join(root, 'app.js'), 'utf8'),
  ];
  const downloads = [];
  const { context, localStorage } = baseContext({ search, localSeed, downloads });
  vm.createContext(context);
  vm.runInContext(`${sources.join('\n\n')}\n\nglobalThis.__crExports = {\n${extraExports}\n};`, context);
  return { exports: context.__crExports, context, localStorage, downloads };
}

module.exports = { loadApp, createLocalStorage };
