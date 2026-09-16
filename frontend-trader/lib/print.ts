/**
 * Print a full HTML document (delivery note, order details…) without a popup.
 *
 * The HTML is fetched asynchronously, so by the time it arrives the click's
 * user gesture is gone and `window.open` gets popup-blocked (the old
 * implementation silently did nothing, and set its onload handler before
 * document.write, which not every browser keeps). A hidden same-origin iframe
 * is not subject to popup blocking; its scripts (e.g. the barcode renderer)
 * still run before we print.
 *
 * Resolves true once the print dialog was opened, false if printing could not
 * start — callers should show a toast in that case.
 */
export function printHtmlDocument(html: string): Promise<boolean> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.resolve(false);
  }

  return new Promise<boolean>((resolve) => {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.tabIndex = -1;
    iframe.style.cssText =
      "position:fixed;inset-inline-end:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
    document.body.appendChild(iframe);

    const win = iframe.contentWindow;
    const doc = iframe.contentDocument ?? win?.document;
    if (!win || !doc) {
      iframe.remove();
      resolve(false);
      return;
    }

    let removed = false;
    const cleanup = () => {
      if (removed) return;
      removed = true;
      // Give Safari a moment after the dialog closes before detaching.
      window.setTimeout(() => iframe.remove(), 1000);
    };

    try {
      doc.open();
      doc.write(html);
      doc.close();
    } catch {
      cleanup();
      resolve(false);
      return;
    }

    const waitForAssets = async () => {
      try {
        await doc.fonts?.ready;
      } catch {
        /* ignore font loading errors */
      }
      await Promise.all(
        Array.from(doc.images).map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise<void>((done) => {
                img.addEventListener("load", () => done(), { once: true });
                img.addEventListener("error", () => done(), { once: true });
                window.setTimeout(done, 5000);
              }),
        ),
      );
    };

    const print = async () => {
      await waitForAssets();
      try {
        win.addEventListener("afterprint", cleanup, { once: true });
        win.focus();
        win.print();
        resolve(true);
      } catch {
        cleanup();
        resolve(false);
        return;
      }
      // Fallback for browsers that never fire afterprint.
      window.setTimeout(cleanup, 5 * 60 * 1000);
    };

    // document.write replaces the document; poll readyState instead of relying
    // on a load handler that may have been attached to the old document.
    const started = Date.now();
    const waitUntilLoaded = () => {
      if (doc.readyState === "complete" || Date.now() - started > 10000) {
        void print();
      } else {
        window.setTimeout(waitUntilLoaded, 50);
      }
    };
    waitUntilLoaded();
  });
}
