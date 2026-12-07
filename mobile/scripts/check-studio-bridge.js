#!/usr/bin/env node
/**
 * Behaviour check for the Cabin Studio WebView bridge
 * (apps/customer/src/features/projects/cabin/studioBridge.ts).
 *
 * The injected script is plain browser JS built as a string, so nothing else
 * exercises it before a phone does. This runs it in a node `vm` with a fake
 * window (fetch, XMLHttpRequest, timers) and checks the session handoff:
 *   - signed in: the page's API requests wait for POST /auth/exchange, then go;
 *   - a stalled exchange never holds the page's requests past
 *     EXCHANGE_TIMEOUT_MS (the studio's price used to wait forever);
 *   - a held request its caller aborted (timeout) is never sent;
 *   - guests clear a leftover studio cookie (DELETE /auth/exchange);
 *   - another origin gets nothing;
 * plus the pure helpers (URL classification, message parsing).
 *
 *   node scripts/check-studio-bridge.js
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Module = require('module');
const { loadTs } = require('./lib/common');

const ts = loadTs();
const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'apps/customer/src/features/projects/cabin/studioBridge.ts');

function loadBridge() {
  const src = fs.readFileSync(FILE, 'utf8');
  const { outputText } = ts.transpileModule(src, {
    fileName: FILE,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const m = new Module(FILE, module);
  m.filename = FILE;
  m._compile(outputText, FILE);
  return m.exports;
}

const bridge = loadBridge();
const ORIGIN = 'https://montralift.com';
const API = 'https://api.montralift.com/api/v1';

/** A fake browser window. `exchange` decides how POST /auth/exchange answers. */
function makeWindow({ origin = ORIGIN, exchange = 'ok' } = {}) {
  const calls = [];
  const sent = [];
  const timers = [];
  const win = {
    location: { origin, href: origin + '/studio' },
    ReactNativeWebView: { postMessage() {} },
    document: { addEventListener() {}, styleSheets: [], documentElement: { cloneNode: () => ({}) } },
    HTMLAnchorElement: function () {},
    URL,
    JSON,
    Promise,
    Object,
    String,
    FileReader: function () {},
    AbortController,
    // Timers run at once, but report the delay asked for.
    setTimeout(fn, ms) {
      timers.push(ms);
      return setImmediate(fn);
    },
  };
  win.HTMLAnchorElement.prototype = { click() {} };
  win.window = win;
  win.fetch = function (url, init) {
    calls.push({ url: String(url), method: (init && init.method) || 'GET' });
    if (String(url).endsWith('/auth/exchange')) {
      if (exchange === 'stall') {
        // Never answers by itself; rejects only when aborted.
        return new Promise((_, reject) => init.signal && init.signal.addEventListener('abort', () => reject(new Error('aborted'))));
      }
      return Promise.resolve({ ok: exchange === 'ok' });
    }
    return Promise.resolve({ ok: true, url: String(url) });
  };
  function XHR() {
    this.readyState = 0;
  }
  XHR.prototype.open = function (method, url) {
    this.readyState = 1;
    this.url = url;
  };
  XHR.prototype.send = function () {
    sent.push(this.url);
  };
  XHR.prototype.abort = function () {
    this.readyState = 0;
  };
  win.XMLHttpRequest = XHR;
  return { win, calls, sent, timers };
}

function inject(win, exchangeToken) {
  const code = bridge.buildStudioInjection({
    exchangeToken,
    apiUrl: API,
    webOrigin: ORIGIN,
    locale: 'ar',
    platform: 'android',
    appVersion: '1.0.0',
  });
  vm.runInNewContext(code, win);
}

const tick = () => new Promise((r) => setImmediate(r));
async function settle(times = 6) {
  for (let i = 0; i < times; i += 1) await tick();
}

const failures = [];
let passed = 0;
async function check(name, fn) {
  let timer;
  try {
    // A promise that never settles must fail the check, not end the process silently.
    await Promise.race([fn(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('never settled (hangs)')), 3000); })]);
    passed += 1;
  } catch (e) {
    failures.push(`${name}: ${e.message}`);
  } finally {
    clearTimeout(timer);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

(async () => {
  await check('signed in: API requests wait for the exchange, then go; other hosts never wait', async () => {
    const { win, calls, sent } = makeWindow({ exchange: 'ok' });
    inject(win, 'one-time');
    assert(win.__MONTRA_APP__ && win.__MONTRA_APP__.signedIn === true, 'marker with signedIn');
    const xhr = new win.XMLHttpRequest();
    xhr.open('POST', API + '/cabin/quote');
    xhr.send('{}');
    assert(sent.length === 0, 'the quote is held until the exchange settles');
    await win.fetch('https://cdn.example/x.js');
    assert(calls.some((c) => c.url === 'https://cdn.example/x.js'), 'non-API fetch goes straight out');
    const ok = await win.__MONTRA_APP__.session;
    assert(ok === true, 'session resolves true');
    await settle();
    assert(sent[0] === API + '/cabin/quote', 'the held quote is sent once the session is in');
    assert(calls[0].url === API + '/auth/exchange' && calls[0].method === 'POST', 'POST /auth/exchange first');
  });

  await check('a stalled exchange releases the page after EXCHANGE_TIMEOUT_MS', async () => {
    const { win, sent, timers } = makeWindow({ exchange: 'stall' });
    inject(win, 'one-time');
    const xhr = new win.XMLHttpRequest();
    xhr.open('POST', API + '/cabin/quote');
    xhr.send('{}');
    const ok = await win.__MONTRA_APP__.session;
    assert(ok === false, 'session resolves false (signed out) instead of waiting forever');
    assert(timers.includes(bridge.EXCHANGE_TIMEOUT_MS), `a ${bridge.EXCHANGE_TIMEOUT_MS} ms cap is armed`);
    assert(bridge.EXCHANGE_TIMEOUT_MS > 0 && bridge.EXCHANGE_TIMEOUT_MS <= 15000, 'the cap is short enough for a price pill');
    await settle();
    assert(sent.length === 1, 'the held quote goes out after the cap');
  });

  await check('a held request its caller aborted is never sent', async () => {
    const { win, sent } = makeWindow({ exchange: 'ok' });
    inject(win, 'one-time');
    const xhr = new win.XMLHttpRequest();
    xhr.open('POST', API + '/cabin/quote');
    xhr.send('{}');
    xhr.abort();
    await win.__MONTRA_APP__.session;
    await settle();
    assert(sent.length === 0, 'aborted while held → not sent');
  });

  await check('guests clear a leftover studio cookie and are signed out', async () => {
    const { win, calls } = makeWindow();
    inject(win, null);
    assert(win.__MONTRA_APP__.signedIn === false, 'signedIn false');
    assert((await win.__MONTRA_APP__.session) === false, 'no session');
    assert(calls[0].method === 'DELETE' && calls[0].url === API + '/auth/exchange', 'DELETE /auth/exchange');
  });

  await check('another origin gets nothing', async () => {
    const { win, calls } = makeWindow({ origin: 'https://evil.example' });
    inject(win, 'one-time');
    assert(!win.__MONTRA_APP__, 'no marker');
    assert(calls.length === 0, 'no exchange call');
  });

  await check('URL classification and message parsing', async () => {
    assert(bridge.classifyStudioUrl(ORIGIN + '/login?redirect=%2Fstudio', ORIGIN).kind === 'signIn', '/login → native sign-in');
    assert(bridge.classifyStudioUrl(ORIGIN + '/studio', ORIGIN).kind === 'allow', '/studio stays');
    assert(bridge.classifyStudioUrl('https://other.example/', ORIGIN).kind === 'external', 'foreign → browser');
    assert(bridge.parseStudioMessage('{"source":"montra-studio","type":"auth-required"}').type === 'auth-required', 'auth-required');
    assert(bridge.parseStudioMessage('{"source":"x","type":"close"}') === null, 'foreign source dropped');
    assert(bridge.parseStudioMessage('not json') === null, 'garbage dropped');
  });

  if (failures.length) {
    console.error(`check-studio-bridge: ${failures.length} failed, ${passed} passed`);
    failures.forEach((f) => console.error('  ✗ ' + f));
    process.exit(1);
  }
  console.log(`check-studio-bridge: ${passed} checks passed`);
})();
