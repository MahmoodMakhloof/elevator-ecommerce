/**
 * Browser-only download helpers and the shared export filename convention.
 *
 * No top-level DOM access: `document`/`URL`/`Blob` are only touched inside
 * function bodies, so importing this module in a node test (e.g. to test
 * `exportFilename`) never crashes.
 */

function triggerDownload(href: string, filename: string): void {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** Download a text payload (DXF, SVG markup, …) as a file. */
export function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  try {
    triggerDownload(url, filename);
  } finally {
    // Some browsers (Safari) start reading the blob after click() returns: revoke later.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Download a binary payload (a GLB model, a large PNG) as a file. */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  try {
    triggerDownload(url, filename);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}

/** Download a data: URL (e.g. a canvas PNG export) as a file. */
export function downloadDataUrl(filename: string, dataUrl: string): void {
  triggerDownload(dataUrl, filename);
}

/** ASCII-only slug: letters/digits separated by single hyphens, trimmed. */
function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // strip combining diacritics
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

/**
 * `montra-cabin-<slug(name)||'design'>-<yyyymmdd>.<ext>`. A name with no
 * ASCII-slug-able characters (e.g. Arabic) falls back to `design`. The date
 * is local (not UTC); pass `now` for testability.
 */
export function exportFilename(name: string, ext: string, now: Date = new Date()): string {
  const slug = slugify(name) || "design";
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `montra-cabin-${slug}-${yyyy}${mm}${dd}.${ext}`;
}
