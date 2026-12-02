/**
 * Native side of studio exports and printing (see studioBridge.ts): a WebView
 * cannot download blob:/data: files or print, so the page hands them over.
 *
 * - Exports are written to the cache directory and offered through the share
 *   sheet (save to Files, send on WhatsApp…). The cache is reclaimed by the OS.
 * - Printing goes through expo-print (system print dialog / save as PDF).
 */

import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP: Record<string, number> = {};
for (let i = 0; i < B64.length; i++) LOOKUP[B64[i]] = i;

/** Plain base64 → bytes (no atob dependency; ignores whitespace and padding). */
export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = LOOKUP[clean[i]] ?? 0;
    const b = LOOKUP[clean[i + 1]] ?? 0;
    const c = LOOKUP[clean[i + 2]];
    const d = LOOKUP[clean[i + 3]];
    out[o++] = (a << 2) | (b >> 4);
    if (c !== undefined) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (d !== undefined) out[o++] = ((c! & 3) << 6) | d;
  }
  return o === out.length ? out : out.slice(0, o);
}

export type ShareResult = 'shared' | 'unavailable';

/** Saves an export to the cache and opens the share sheet. Throws if writing fails. */
export async function shareStudioFile(name: string, mime: string, base64: string): Promise<ShareResult> {
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(base64ToBytes(base64));
  await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: name });
  return 'shared';
}

/** Opens the system print dialog for the page's HTML (the spec sheet). */
export async function printStudioHtml(html: string): Promise<void> {
  await Print.printAsync({ html });
}
