/**
 * Glue between the native app and the web Cabin Studio running in a WebView.
 * Read the header of app/project/studio.tsx for the overall design; this file
 * holds the three pure pieces so they stay small and testable:
 *
 * 1. buildStudioInjection(): the script injected BEFORE the page's own code.
 *    - Runs only on the storefront origin (a redirect elsewhere gets nothing).
 *    - Exposes `window.__MONTRA_APP__` (no secrets) so the page can detect the
 *      app and post messages to it.
 *    - Session (bridgeVersion 2): the app never gives the page its 30-day
 *      session token. When signed in it injects a ONE-TIME, 10-minute
 *      exchange token (POST /cabin/studio-token) that the script trades at
 *      POST /auth/exchange (credentials included) for an httpOnly,
 *      studio-scoped storefront cookie (backend cabin/studio-session.ts:
 *      cabin routes + GET /auth/me only, a few hours, never renewed). The
 *      exchange token lives in a closure and is dropped right after use.
 *      Until the exchange settles, the page's own API requests (fetch/XHR to
 *      the API origin only) are held back, so its first /auth/me already
 *      sees the session; `__MONTRA_APP__.session` is that promise. The wait is
 *      capped at EXCHANGE_TIMEOUT_MS (then the page goes on signed out), and a
 *      held request its caller aborted meanwhile is dropped, not sent.
 *      For guests the script instead calls DELETE /auth/exchange, which
 *      clears a leftover studio cookie (previous user) without revoking
 *      anything.
 *    - For everyone (guests too): file exports and printing, which do nothing
 *      in a WebView, are handed to the app. Exports are `<a download>` clicks on
 *      blob:/data: URLs (frontend-client lib/cabin/export/download.ts): the
 *      script reads the blob in the page and posts it as base64 (`download`,
 *      capped at MAX_DOWNLOAD_BYTES); the app saves it to the cache and opens
 *      the share sheet. `window.print()` (the /studio/print spec sheet) posts the
 *      page HTML with its same-origin CSS inlined (`print`); the app prints it
 *      with expo-print.
 * 2. classifyStudioUrl(): which navigations stay in the WebView and which
 *    become native screens (sign-in, cabin orders) or the system browser.
 *    The studio moves with Next.js client-side routing, which never reaches
 *    onShouldStartLoadWithRequest, so this is only a fallback for full page
 *    loads; the flows rely on the messages below.
 * 3. parseStudioMessage(): validates messages from the page bridge
 *    (contract: frontend-client/lib/studio/app-bridge.ts).
 */

/**
 * Longest the injected script waits for the session exchange (POST
 * /auth/exchange). The page's API requests are held until it settles, and an
 * XHR's own timeout only starts once it is really sent, so without this cap a
 * stalled exchange left every API call — the price first — waiting forever.
 * After it the page goes on as signed out (designing works; saving asks again).
 */
export const EXCHANGE_TIMEOUT_MS = 10_000;

/** Largest export the page sends over the bridge (base64 adds a third; bigger GLBs stay web-only). */
export const MAX_DOWNLOAD_BYTES = 15 * 1024 * 1024;
/** Largest print document accepted from the page. */
export const MAX_PRINT_CHARS = 8 * 1024 * 1024;

export interface StudioInjectionOptions {
  /** One-time exchange token from POST /cabin/studio-token; null for guests. */
  exchangeToken: string | null;
  apiUrl: string;
  webOrigin: string;
  locale: string;
  platform: string;
  appVersion: string;
}

export function buildStudioInjection(o: StudioInjectionOptions): string {
  // JSON.stringify gives safe JS string literals (quotes / </script> escaped by the engine context).
  const cfg = JSON.stringify({
    origin: o.webOrigin,
    api: o.apiUrl.replace(/\/+$/, ''),
    exchange: o.exchangeToken,
    locale: o.locale,
    platform: o.platform,
    version: o.appVersion,
    maxDownload: MAX_DOWNLOAD_BYTES,
    maxPrint: MAX_PRINT_CHARS,
    exchangeTimeout: EXCHANGE_TIMEOUT_MS,
  }).replace(/</g, '\\u003c');
  return `(function () {
  var cfg = ${cfg};
  if (window.location.origin !== cfg.origin || window.__MONTRA_APP__) { return; }
  var exchange = cfg.exchange;
  cfg.exchange = null;
  var signedIn = !!exchange;
  var nativeFetch = window.fetch;
  var settled = false;
  var appHeaders = { 'Content-Type': 'application/json', 'X-Montra-App': 'client' };
  var abort = typeof AbortController === 'function' ? new AbortController() : null;
  var call = !nativeFetch
    ? Promise.resolve(false)
    : exchange
      ? nativeFetch.call(window, cfg.api + '/auth/exchange', { method: 'POST', credentials: 'include', headers: appHeaders, body: JSON.stringify({ token: exchange }), signal: abort ? abort.signal : undefined })
          .then(function (r) { return r.ok; }, function () { return false; })
      : nativeFetch.call(window, cfg.api + '/auth/exchange', { method: 'DELETE', credentials: 'include', headers: appHeaders, signal: abort ? abort.signal : undefined })
          .then(function () { return false; }, function () { return false; });
  // Never hold the page's requests longer than cfg.exchangeTimeout.
  var ready = Promise.race([call, new Promise(function (resolve) {
    setTimeout(function () { try { if (abort) { abort.abort(); } } catch (e) {} resolve(false); }, cfg.exchangeTimeout);
  })]);
  exchange = null;
  ready.then(function () { settled = true; });
  function post(type, payload) {
    try { window.ReactNativeWebView.postMessage(JSON.stringify({ source: 'montra-studio', type: type, payload: payload || null })); } catch (e) {}
  }
  window.__MONTRA_APP__ = Object.freeze({
    app: 'customer', platform: cfg.platform, version: cfg.version, locale: cfg.locale,
    signedIn: signedIn, bridgeVersion: 2, postMessage: post, session: ready
  });
  function sendDownload(href, name) {
    try {
      fetch(href).then(function (r) { return r.blob(); }).then(function (blob) {
        if (blob.size > cfg.maxDownload) { post('download-failed', { reason: 'too-large' }); return; }
        var reader = new FileReader();
        reader.onload = function () {
          var s = String(reader.result || '');
          post('download', { name: String(name || 'download'), mime: blob.type || 'application/octet-stream', data: s.slice(s.indexOf(',') + 1) });
        };
        reader.onerror = function () { post('download-failed', { reason: 'read' }); };
        reader.readAsDataURL(blob);
      }).catch(function () { post('download-failed', { reason: 'read' }); });
    } catch (e) { post('download-failed', { reason: 'read' }); }
  }
  function isFileHref(href) { return /^(blob:|data:)/i.test(String(href || '')); }
  var anchorClick = window.HTMLAnchorElement && HTMLAnchorElement.prototype.click;
  if (anchorClick) {
    HTMLAnchorElement.prototype.click = function () {
      if (this.hasAttribute('download') && isFileHref(this.href)) { sendDownload(this.href, this.getAttribute('download')); return; }
      return anchorClick.apply(this, arguments);
    };
  }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
    if (a && isFileHref(a.href)) { e.preventDefault(); sendDownload(a.href, a.getAttribute('download')); }
  }, true);
  window.print = function () {
    try {
      var css = '';
      for (var i = 0; i < document.styleSheets.length; i++) {
        try {
          var rules = document.styleSheets[i].cssRules;
          for (var j = 0; j < rules.length; j++) { css += rules[j].cssText + '\\n'; }
        } catch (e) {}
      }
      var root = document.documentElement.cloneNode(true);
      var drop = root.querySelectorAll('script, link[rel="stylesheet"], link[rel="preload"], noscript');
      for (var k = 0; k < drop.length; k++) { drop[k].parentNode.removeChild(drop[k]); }
      var head = root.querySelector('head');
      if (head) {
        var base = document.createElement('base'); base.href = cfg.origin + '/';
        var style = document.createElement('style'); style.textContent = css;
        head.insertBefore(style, head.firstChild); head.insertBefore(base, head.firstChild);
      }
      var html = '<!DOCTYPE html>' + root.outerHTML;
      if (html.length > cfg.maxPrint) { post('print-failed', { reason: 'too-large' }); return; }
      post('print', { html: html });
    } catch (e) { post('print-failed', { reason: 'read' }); }
  };
  function isApi(url) {
    try {
      var abs = new URL(String(url), window.location.href).href;
      return abs === cfg.api || abs.indexOf(cfg.api + '/') === 0 || abs.indexOf(cfg.api + '?') === 0;
    } catch (e) { return false; }
  }
  var XHR = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
  if (XHR) {
    var open = XHR.open, send = XHR.send, abortXhr = XHR.abort;
    XHR.open = function (method, url) { this.__montraApi = isApi(url); this.__montraAborted = false; return open.apply(this, arguments); };
    XHR.abort = function () { this.__montraAborted = true; return abortXhr.apply(this, arguments); };
    XHR.send = function () {
      var xhr = this, args = arguments;
      if (xhr.__montraApi && !settled) {
        // A request its caller gave up on while held (timeout, abort) is never sent.
        ready.then(function () { if (!xhr.__montraAborted && xhr.readyState === 1) { try { send.apply(xhr, args); } catch (e) {} } });
        return;
      }
      return send.apply(xhr, args);
    };
  }
  if (nativeFetch) {
    window.fetch = function (input, init) {
      var self = this;
      try {
        var url = typeof input === 'string' ? input : (input && input.url);
        if (!settled && isApi(url)) { return ready.then(function () { return nativeFetch.call(self, input, init); }); }
      } catch (e) {}
      return nativeFetch.call(this, input, init);
    };
  }
})();
true;`;
}

export type StudioNavigation =
  | { kind: 'allow' }
  | { kind: 'signIn' }
  | { kind: 'cabinOrder'; id: string }
  | { kind: 'cabinOrders' }
  | { kind: 'close' }
  | { kind: 'external'; url: string }
  | { kind: 'block' };

/** Paths of the storefront the studio flow needs (studio, saved designs, order review). */
const IN_WEBVIEW = [/^\/studio(\/|$)/, /^\/design-cabin(\/|$)/];

export function classifyStudioUrl(url: string, webOrigin: string): StudioNavigation {
  if (url === 'about:blank' || url.startsWith('blob:') || url.startsWith('data:')) return { kind: 'allow' };
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { kind: 'block' };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    // tel:, mailto:, whatsapp:, intent: … belong to the OS.
    return /^(tel|mailto|sms|whatsapp|geo):$/.test(u.protocol) ? { kind: 'external', url } : { kind: 'block' };
  }
  if (u.origin !== webOrigin) return { kind: 'external', url };
  const path = u.pathname.replace(/\/+$/, '') || '/';
  if (IN_WEBVIEW.some((re) => re.test(path))) return { kind: 'allow' };
  if (path === '/login' || path === '/register') return { kind: 'signIn' };
  const order = /^\/cabin-orders\/([0-9a-f-]{36})$/i.exec(path);
  if (order) return { kind: 'cabinOrder', id: order[1] };
  if (path === '/cabin-orders') return { kind: 'cabinOrders' };
  if (path === '/') return { kind: 'close' };
  return { kind: 'external', url };
}

export type StudioMessage =
  | { type: 'order-request'; designId: string }
  | { type: 'order-created'; orderId: string }
  | { type: 'design-saved'; designId: string }
  | { type: 'auth-required' }
  | { type: 'close' }
  /** Injected by the app's own script (not the web bridge): an export to save/share. */
  | { type: 'download'; name: string; mime: string; data: string }
  | { type: 'download-failed'; reason: 'too-large' | 'read' }
  | { type: 'print'; html: string }
  | { type: 'print-failed'; reason: 'too-large' | 'read' };

/** Safe cache file name: no path separators or control characters, keeps the extension, ≤ 100 chars. */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/^\.+/, '').trim();
  const fallback = cleaned || 'montra-cabin';
  if (fallback.length <= 100) return fallback;
  const dot = fallback.lastIndexOf('.');
  const ext = dot > 0 && fallback.length - dot <= 10 ? fallback.slice(dot) : '';
  return fallback.slice(0, 100 - ext.length) + ext;
}

function failReason(v: unknown): 'too-large' | 'read' {
  return v === 'too-large' ? 'too-large' : 'read';
}

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Messages the page sends through `window.__MONTRA_APP__.postMessage` (see the
 * CHANGE_REQUESTS entry for the web side). Anything malformed is ignored.
 */
export function parseStudioMessage(raw: string): StudioMessage | null {
  let msg: { source?: unknown; type?: unknown; payload?: Record<string, unknown> | null };
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!msg || msg.source !== 'montra-studio' || typeof msg.type !== 'string') return null;
  const p = msg.payload ?? {};
  switch (msg.type) {
    case 'order-request':
      return typeof p.designId === 'string' && UUID.test(p.designId) ? { type: 'order-request', designId: p.designId } : null;
    case 'order-created':
      return typeof p.orderId === 'string' && UUID.test(p.orderId) ? { type: 'order-created', orderId: p.orderId } : null;
    case 'design-saved':
      return typeof p.designId === 'string' && UUID.test(p.designId) ? { type: 'design-saved', designId: p.designId } : null;
    case 'auth-required':
      return { type: 'auth-required' };
    case 'close':
      return { type: 'close' };
    case 'download': {
      const { name, mime, data } = p as { name?: unknown; mime?: unknown; data?: unknown };
      if (typeof name !== 'string' || typeof data !== 'string' || !data) return null;
      // base64 of at most MAX_DOWNLOAD_BYTES (4 chars per 3 bytes, plus padding).
      if (data.length > Math.ceil(MAX_DOWNLOAD_BYTES / 3) * 4 + 4) return null;
      return {
        type: 'download',
        name: safeFileName(name),
        mime: typeof mime === 'string' && /^[\w.+-]+\/[\w.+-]+$/.test(mime) ? mime : 'application/octet-stream',
        data,
      };
    }
    case 'download-failed':
      return { type: 'download-failed', reason: failReason(p.reason) };
    case 'print':
      return typeof p.html === 'string' && p.html.length > 0 && p.html.length <= MAX_PRINT_CHARS ? { type: 'print', html: p.html } : null;
    case 'print-failed':
      return { type: 'print-failed', reason: failReason(p.reason) };
    default:
      return null;
  }
}
