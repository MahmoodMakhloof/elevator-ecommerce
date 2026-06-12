import { Logger } from "@nestjs/common";

const logger = new Logger("PdfUtil");

/**
 * Render a complete HTML document to an A4 PDF buffer via headless Chromium.
 *
 * In containers Chromium must run with the sandbox disabled, and the image is
 * expected to provide the browser binary (set PUPPETEER_EXECUTABLE_PATH and
 * PUPPETEER_SKIP_DOWNLOAD at build time). Locally, Puppeteer's bundled
 * Chromium is used automatically.
 */
export async function htmlToPdf(html: string): Promise<Buffer> {
  // Lazy import so the (heavy) browser dependency is only loaded when a PDF is
  // actually requested, never at application boot. Puppeteer ships an ESM-only
  // entry (`export * from 'puppeteer-core'`); load it via a native dynamic
  // import built at runtime so transpilers (ts-jest) can't downlevel it to a
  // `require()` that would choke on the ESM syntax.
  const dynamicImport: (m: string) => Promise<any> = new Function(
    "m",
    "return import(m)"
  ) as (m: string) => Promise<any>;
  const mod: any = await dynamicImport("puppeteer");
  const puppeteer = mod.default ?? mod;

  const browser = await puppeteer.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--font-render-hinting=none",
    ],
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
  });

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    // Wait for the (web-font) stylesheet to finish so the PDF renders in Tajawal.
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
    await browser.close();
  }
}
