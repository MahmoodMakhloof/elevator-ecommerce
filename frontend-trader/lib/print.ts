/**
 * Print a full HTML document (delivery note, order details…) without a popup.
 *
 * The HTML is fetched asynchronously, so by the time it arrives the click's
 * user gesture is gone and `window.open` gets popup-blocked. A hidden iframe
 * is not subject to popup blocking.
 *
 * Security: the HTML is rendered by the backend but carries user-controlled
 * text (item names, addresses, notes). If any of it ever escapes the template,
 * a script in it must not run as the trader. The documents do need scripts —
 * the barcode is drawn by JsBarcode (loaded from jsDelivr with SRI) plus an
 * inline draw() call whose text differs per document — so blocking every
 * script (`sandbox` without `allow-scripts`, or CSP `script-src 'none'` like
 * the admin invoice view) would print notes without their barcode, and a hash
 * allow-list cannot cover the per-document inline call.
 *
 * Trade-off chosen: scripts run, but in a sandbox WITHOUT `allow-same-origin`,
 * so the frame gets an opaque ("null") origin. Its scripts cannot read the
 * portal's DOM, storage or cookies, cannot call the API as the trader (the API
 * CORS allow-list rejects origin "null"), and cannot navigate the portal
 * (no `allow-top-navigation`). On top of that a CSP meta limits external
 * scripts to the pinned JsBarcode path and blocks fetch/XHR/WebSocket, forms,
 * plugins and <base>. Never add `allow-same-origin` next to `allow-scripts`:
 * together they let the frame remove its own sandbox.
 *
 * Because the parent cannot touch a cross-origin frame, the frame prints
 * itself: a small bootstrap script waits for load, fonts and images, calls
 * window.print() (permitted by `allow-modals`) and reports back through
 * postMessage.
 *
 * Resolves true once the print dialog was opened, false if printing could not
 * start — callers should show a toast in that case.
 */

/** Opaque origin: scripts may run, but never as the trader. */
export const PRINT_FRAME_SANDBOX = "allow-scripts allow-modals";

/** The only external script the printed documents load (backend templates). */
export const PRINT_SCRIPT_SOURCES = ["https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/"];

export const PRINT_FRAME_CSP = [
  // 'unsafe-inline' is needed for the per-document barcode call; it is
  // contained by the opaque-origin sandbox above.
  `script-src 'unsafe-inline' ${PRINT_SCRIPT_SOURCES.join(" ")}`,
  "connect-src 'none'",
  "form-action 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'none'",
].join("; ");

const MESSAGE_TYPE = "montra-print";
/** How long the document may take to load before we give up. */
const START_TIMEOUT_MS = 30_000;

type PrintStatus = "printing" | "done" | "failed";

function bootstrapScript(token: string): string {
  // Runs inside the sandboxed frame. The token only lets the parent tell this
  // print job's messages apart; it is not a secret.
  return `<script>(function(){
var T=${JSON.stringify(token)};
function send(s){try{parent.postMessage({type:${JSON.stringify(MESSAGE_TYPE)},token:T,status:s},"*");}catch(e){}}
function images(){return Promise.all(Array.prototype.map.call(document.images,function(img){
if(img.complete)return null;
return new Promise(function(done){img.addEventListener("load",done,{once:true});img.addEventListener("error",done,{once:true});setTimeout(done,5000);});
}));}
function go(){
var fonts=document.fonts&&document.fonts.ready?document.fonts.ready:null;
Promise.resolve(fonts).catch(function(){}).then(images).then(function(){
// The templates draw the barcode ~60ms after DOMContentLoaded.
setTimeout(function(){
window.addEventListener("afterprint",function(){send("done");},{once:true});
send("printing");
try{window.focus();window.print();}catch(e){send("failed");}
},200);
});
}
if(document.readyState==="complete")go();else window.addEventListener("load",go,{once:true});
})();</script>`;
}

/**
 * Wrap server HTML for the print frame: CSP meta first thing in <head> (so it
 * governs every script after it) and the print bootstrap at the end of <body>.
 * Pure — exported for tests.
 */
export function buildPrintDocument(html: string, token: string): string {
  const csp = `<meta http-equiv="Content-Security-Policy" content="${PRINT_FRAME_CSP}">`;
  let doc = /<head[^>]*>/i.test(html)
    ? html.replace(/<head[^>]*>/i, (head: string) => head + csp)
    : csp + html;
  const boot = bootstrapScript(token);
  // Insert before the LAST </body> so a "</body>" string inside the content
  // cannot pull the bootstrap into the middle of the document.
  const closeBody = doc.toLowerCase().lastIndexOf("</body>");
  doc = closeBody >= 0 ? doc.slice(0, closeBody) + boot + doc.slice(closeBody) : doc + boot;
  return doc;
}

function randomToken(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

export function printHtmlDocument(html: string): Promise<boolean> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.resolve(false);
  }

  return new Promise<boolean>((resolve) => {
    const token = randomToken();
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    // Set before the frame gets content: the sandbox is fixed at navigation.
    iframe.setAttribute("sandbox", PRINT_FRAME_SANDBOX);
    iframe.tabIndex = -1;
    iframe.style.cssText =
      "position:fixed;inset-inline-end:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";

    let settled = false;
    let removed = false;
    const timers: number[] = [];

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };

    const cleanup = () => {
      if (removed) return;
      removed = true;
      window.removeEventListener("message", onMessage);
      timers.forEach((id) => window.clearTimeout(id));
      // Give Safari a moment after the dialog closes before detaching.
      window.setTimeout(() => iframe.remove(), 1000);
    };

    function onMessage(event: MessageEvent) {
      if (event.source !== iframe.contentWindow) return;
      const data = event.data as { type?: unknown; token?: unknown; status?: unknown } | null;
      if (!data || data.type !== MESSAGE_TYPE || data.token !== token) return;
      const status = data.status as PrintStatus;
      if (status === "printing") {
        finish(true);
        // Fallback for browsers that never fire afterprint.
        timers.push(window.setTimeout(cleanup, 5 * 60 * 1000));
      } else if (status === "done") {
        finish(true);
        cleanup();
      } else if (status === "failed") {
        finish(false);
        cleanup();
      }
    }

    window.addEventListener("message", onMessage);
    timers.push(
      window.setTimeout(() => {
        if (settled) return;
        finish(false);
        cleanup();
      }, START_TIMEOUT_MS),
    );

    try {
      iframe.srcdoc = buildPrintDocument(html, token);
      document.body.appendChild(iframe);
    } catch {
      finish(false);
      cleanup();
    }
  });
}
