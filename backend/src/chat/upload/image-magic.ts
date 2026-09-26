/**
 * Identify an uploaded image from its leading bytes. Multer's `mimetype` is
 * whatever the client put in the multipart header, so it proves nothing; the
 * bytes do. Returns null for anything that is not JPEG / PNG / WEBP / GIF.
 */
export type DetectedImageMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

function startsWith(buf: Buffer, sig: number[], offset = 0): boolean {
  if (buf.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (buf[offset + i] !== sig[i]) return false;
  }
  return true;
}

const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

export function detectImageMime(buf: Buffer | undefined | null): DetectedImageMime | null {
  if (!buf || !Buffer.isBuffer(buf) || buf.length < 4) return null;
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(buf, ascii('GIF87a')) || startsWith(buf, ascii('GIF89a'))) return 'image/gif';
  if (startsWith(buf, ascii('RIFF')) && startsWith(buf, ascii('WEBP'), 8)) return 'image/webp';
  return null;
}
