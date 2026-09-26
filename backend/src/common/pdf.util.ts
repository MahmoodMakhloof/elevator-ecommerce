import { Logger } from "@nestjs/common";

const logger = new Logger("PdfUtil");

/** Concurrent renders allowed at once — each page costs ~50-100MB of RAM. */
export const PDF_MAX_CONCURRENCY = 2;

/** Hosts the invoice templates legitimately load (the Tajawal web font). */
const ALLOWED_HOSTS = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);

/**
 * Whether a sub-resource request from the PDF page may proceed.
 *
 * The HTML is built from database content (names, addresses, notes), so any
 * markup that slipped past escaping would otherwise let Chromium fetch
 * file:// paths or internal addresses (the metadata service, MySQL, Redis)
 * from inside the backend's network — SSRF. Only inline data, the blank page
 * and Google Fonts over HTTPS are allowed; everything else is aborted, which
 * also covers every private/loopback IP.
 */
export function isAllowedPdfRequest(rawUrl: string): boolean {
  if (rawUrl === "about:blank" || rawUrl.startsWith("data:")) return true;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  return url.protocol === "https:" && ALLOWED_HOSTS.has(url.hostname) && !url.port;
}

// --- shared browser -------------------------------------------------------

let browserPromise: Promise<any> | null = null;

async function launchBrowser(): Promise<any> {
  // Lazy import so the (heavy) browser dependency is only loaded when a PDF is
  // actually requested, never at application boot. Puppeteer ships an ESM-only
  // entry (`export * from 'puppeteer-core'`); use a native dynamic import.
  const mod: any = await import("puppeteer");
  const puppeteer = mod.default ?? mod;

  const browser = await puppeteer.launch({
    headless: true,
    args: [
      // Required in the container: the backend runs Debian's chromium as a
      // non-root user without the user-namespace/SUID sandbox helpers, so the
      // sandbox cannot start. The page is locked down instead (JS off, all
      // network except Google Fonts blocked).
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--font-render-hinting=none",
    ],
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
  });

  browser.on("disconnected", () => {
    logger.warn("PDF browser disconnected; it will be relaunched on next use");
    browserPromise = null;
  });
  return browser;
}

/** One Chromium for the whole process, relaunched if it dies. */
function getBrowser(): Promise<any> {
  if (!browserPromise) {
    browserPromise = launchBrowser().catch((err) => {
      browserPromise = null;
      throw err;
    });
  }
  return browserPromise;
}

/** Test/shutdown hook: close the shared browser if one is running. */
export async function closePdfBrowser(): Promise<void> {
  const pending = browserPromise;
  browserPromise = null;
  if (pending) {
    const browser = await pending.catch(() => null);
    await browser?.close().catch(() => undefined);
  }
}

// --- concurrency limit ----------------------------------------------------

let active = 0;
const waiters: Array<() => void> = [];

/**
 * Close the shared browser after this long without renders, so an idle API
 * does not hold a Chromium (~100MB) forever and test runners can exit.
 */
const IDLE_CLOSE_MS = 60_000;
let idleTimer: NodeJS.Timeout | null = null;

async function acquire(): Promise<void> {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  if (active < PDF_MAX_CONCURRENCY) {
    active++;
    return;
  }
  await new Promise<void>((resolve) => waiters.push(resolve));
  // The releasing caller handed its slot straight to us; `active` unchanged.
}

function release(): void {
  const next = waiters.shift();
  if (next) {
    next();
    return;
  }
  active--;
  if (active === 0 && browserPromise) {
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (active === 0) void closePdfBrowser();
    }, IDLE_CLOSE_MS);
    idleTimer.unref?.();
  }
}

/**
 * Render a complete HTML document to an A4 PDF buffer via headless Chromium.
 *
 * The image is expected to provide the browser binary (PUPPETEER_EXECUTABLE_PATH
 * and PUPPETEER_SKIP_DOWNLOAD at build time). Locally, Puppeteer's bundled
 * Chromium is used automatically.
 *
 * JavaScript is disabled: the invoice templates rendered here are static
 * (no JsBarcode — that is only in the browser-printed delivery notes).
 */
export async function htmlToPdf(html: string): Promise<Buffer> {
  await acquire();
  let page: any;
  try {
    const browser = await getBrowser();
    page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on("request", (req: any) => {
      if (req.isInterceptResolutionHandled?.()) return;
      if (isAllowedPdfRequest(req.url())) {
        req.continue();
      } else {
        logger.warn(`Blocked PDF sub-resource request: ${req.url().slice(0, 200)}`);
        req.abort("blockedbyclient");
      }
    });

    await page.setContent(html, { waitUntil: "load" });
    // Wait for the (web-font) stylesheet to finish so the PDF renders in Tajawal.
    // DevTools evaluation still works with page scripts disabled.
    await page.evaluateHandle("document.fonts.ready");
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "12mm", right: "12mm", bottom: "12mm", left: "12mm" },
    });
    return Buffer.from(pdf);
  } catch (error) {
    logger.error("Failed to render PDF", error as Error);
    throw error;
  } finally {
    if (page) await page.close().catch(() => undefined);
    release();
  }
}
