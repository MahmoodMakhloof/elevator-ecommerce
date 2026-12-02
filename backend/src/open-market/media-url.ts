/**
 * Part-request photos and voice notes must be files we stored ourselves
 * (POST /upload/image, POST /upload/voice-note). Anything else (a link to
 * another site, a tracking pixel, a private file) is refused with 400.
 *
 * Accepted:
 *  - `<base>/uploads/<file>` for images, `<base>/uploads/voice/<file>` for voice,
 *    where <base> is STORAGE_PUBLIC_URL (S3/R2 CDN), BACKEND_URL (local disk,
 *    served at /uploads) or one of MARKET_MEDIA_EXTRA_BASES (comma separated,
 *    e.g. an older CDN host);
 *  - the legacy relative form `/uploads/<file>` (old rows and local dev).
 * No query string, fragment or credentials; http(s) only.
 */

export type MediaKind = 'image' | 'voice';

const IMAGE_FILE = /^uploads\/(?!voice\/)[A-Za-z0-9_-][A-Za-z0-9._-]{0,150}\.(?:jpe?g|png|webp|gif)$/i;
const VOICE_FILE = /^uploads\/voice\/[0-9]+-[a-f0-9]+\.[a-z0-9]{2,5}$/;

const trimSlash = (s: string) => s.replace(/\/+$/, '');

/** Where our public files live, from the environment. */
export function mediaBases(env: NodeJS.ProcessEnv = process.env): string[] {
  const bases = [
    env.STORAGE_PUBLIC_URL,
    env.BACKEND_URL || `http://localhost:${env.PORT || 4422}`,
    ...String(env.MARKET_MEDIA_EXTRA_BASES || '').split(','),
  ]
    .map((b) => trimSlash(String(b || '').trim()))
    .filter((b) => /^https?:\/\//i.test(b));
  return [...new Set(bases)];
}

function fileOk(path: string, kind: MediaKind): boolean {
  if (path.includes('..') || path.includes('//')) return false;
  return kind === 'image' ? IMAGE_FILE.test(path) : VOICE_FILE.test(path);
}

export function isOwnMediaUrl(url: unknown, kind: MediaKind, bases: string[]): boolean {
  if (typeof url !== 'string' || !url || url.length > 500) return false;
  if (url.startsWith('/')) {
    if (url.startsWith('//') || /[?#\\]/.test(url)) return false;
    return fileOk(url.slice(1), kind);
  }
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  if (u.username || u.password || u.search || u.hash || url.includes('\\')) return false;
  const full = `${u.origin}${u.pathname}`;
  for (const raw of bases) {
    let b: URL;
    try {
      b = new URL(raw);
    } catch {
      continue;
    }
    const prefix = `${b.origin}${trimSlash(b.pathname)}/`;
    if (full.toLowerCase().startsWith(prefix.toLowerCase()) && fileOk(full.slice(prefix.length), kind)) return true;
  }
  return false;
}

/** The URLs that are not ours (empty when all are fine). */
export function foreignMedia(images: string[] | undefined, voiceNoteUrl: string | undefined | null, bases: string[]): string[] {
  const bad = (images ?? []).filter((u) => !isOwnMediaUrl(u, 'image', bases));
  if (voiceNoteUrl && !isOwnMediaUrl(voiceNoteUrl, 'voice', bases)) bad.push(voiceNoteUrl);
  return bad;
}
