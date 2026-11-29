/**
 * Glue between the native app and the web Cabin Studio running in a WebView.
 * Read the header of app/project/studio.tsx for the overall design; this file
 * holds the three pure pieces so they stay small and testable:
 *
 * 1. buildStudioInjection(): the script injected BEFORE the page's own code.
 *    - Runs only on the storefront origin (a redirect elsewhere gets nothing).
 *    - Exposes `window.__MONTRA_APP__` (no secrets) so the page can detect the
 *      app and post messages to it.
 *    - When signed in, wraps XMLHttpRequest/fetch so requests to the API
 *      origin (and only those) carry `Authorization: Bearer <token>`. The
 *      backend accepts Bearer when no session cookie is present
 *      (common/auth/session-cookie.ts extractSession) and CORS allows the
 *      Authorization header. The token lives in a closure, never in a URL,
 *      a cookie, storage or a global.
 * 2. classifyStudioUrl(): which navigations stay in the WebView and which
 *    become native screens (sign-in, cabin orders) or the system browser.
 * 3. parseStudioMessage(): validates messages from the page bridge.
 */

export interface StudioInjectionOptions {
  token: string | null;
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
    token: o.token,
    locale: o.locale,
    platform: o.platform,
    version: o.appVersion,
  }).replace(/</g, '\\u003c');
  return `(function () {
  var cfg = ${cfg};
  if (window.location.origin !== cfg.origin || window.__MONTRA_APP__) { return; }
  var token = cfg.token;
  cfg.token = null;
  function post(type, payload) {
    try { window.ReactNativeWebView.postMessage(JSON.stringify({ source: 'montra-studio', type: type, payload: payload || null })); } catch (e) {}
  }
  window.__MONTRA_APP__ = Object.freeze({
    app: 'customer', platform: cfg.platform, version: cfg.version, locale: cfg.locale,
    signedIn: !!token, bridgeVersion: 1, postMessage: post
  });
  if (!token) { return; }
  function isApi(url) {
    try {
      var abs = new URL(String(url), window.location.href).href;
      return abs === cfg.api || abs.indexOf(cfg.api + '/') === 0 || abs.indexOf(cfg.api + '?') === 0;
    } catch (e) { return false; }
  }
  var XHR = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
  if (XHR) {
    var open = XHR.open, send = XHR.send, setHeader = XHR.setRequestHeader;
    XHR.open = function (method, url) { this.__montraApi = isApi(url); return open.apply(this, arguments); };
    XHR.send = function () {
      if (this.__montraApi) { try { setHeader.call(this, 'Authorization', 'Bearer ' + token); } catch (e) {} }
      return send.apply(this, arguments);
    };
  }
  var nativeFetch = window.fetch;
  if (nativeFetch) {
    window.fetch = function (input, init) {
      try {
        var url = typeof input === 'string' ? input : (input && input.url);
        if (isApi(url)) {
          var headers = new Headers((init && init.headers) || (typeof input !== 'string' && input && input.headers) || undefined);
          if (!headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
          init = Object.assign({}, init || {}, { headers: headers });
        }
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
  | { type: 'close' };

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
    default:
      return null;
  }
}
