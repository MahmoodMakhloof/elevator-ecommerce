import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { getJwtSecret } from '../common/config/jwt.config';
import { detectImageMime } from '../chat/upload/image-magic';
import { detectAudio } from '../upload/upload.service';

/**
 * Photos and voice notes customers send on WhatsApp (concierge item 1). Kept privately under
 * `whatsapp-media/` so an admin can see/play them in the inbox and turn them into a request.
 * Pure rules: no Nest/Prisma.
 */

export const WA_MEDIA_DIR = 'whatsapp-media';
export const WA_MEDIA_MAX_BYTES = 5 * 1024 * 1024;
/** How long an inbox link works (the admin's page renders <img>/<audio> straight from it). */
export const WA_MEDIA_LINK_SECONDS = 3600;

export type WaMediaKind = 'IMAGE' | 'VOICE';

/** What a file's bytes are, or null (stickers/gifs/documents/video are not kept). The bytes decide, not the declared type. */
export function detectWaMedia(buf: Buffer | null | undefined): { kind: WaMediaKind; mime: string; ext: string } | null {
  if (!buf || !buf.length || buf.length > WA_MEDIA_MAX_BYTES) return null;
  const img = detectImageMime(buf);
  if (img === 'image/jpeg') return { kind: 'IMAGE', mime: img, ext: 'jpg' };
  if (img === 'image/png') return { kind: 'IMAGE', mime: img, ext: 'png' };
  if (img === 'image/webp') return { kind: 'IMAGE', mime: img, ext: 'webp' };
  const audio = detectAudio(buf);
  if (audio) return { kind: 'VOICE', mime: audio.mime, ext: audio.ext };
  return null;
}

export const WA_MEDIA_FILE = /^[0-9]{10,16}-[a-f0-9]{12}\.(?:jpg|png|webp|ogg|m4a|3gp|webm|wav|aac|mp3)$/;

export function newWaMediaFile(ext: string, now = Date.now()): string {
  return `${now}-${randomBytes(6).toString('hex')}.${ext}`;
}

export const waMediaKey = (file: string) => `${WA_MEDIA_DIR}/${file}`;

function sign(messageId: string, exp: number, secret: string): string {
  return createHmac('sha256', secret).update(`wa-media:v1|${messageId}|${exp}`).digest('base64url');
}

/** `/admin/whatsapp/media/<exp>/<sig>/<messageId>`: the path (under the API prefix) of a short-lived link. */
export function signedWaMediaPath(messageId: string, now = Date.now(), ttlSeconds = WA_MEDIA_LINK_SECONDS, secret = getJwtSecret()): string {
  const exp = Math.floor(now / 1000) + ttlSeconds;
  return `/admin/whatsapp/media/${exp}/${sign(messageId, exp, secret)}/${messageId}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function verifyWaMediaLink(messageId: string, exp: string, sig: string, now = Date.now(), secret = getJwtSecret()): boolean {
  if (!UUID.test(messageId) || !/^[0-9]{9,11}$/.test(exp) || !/^[A-Za-z0-9_-]{43}$/.test(sig)) return false;
  const e = Number(exp);
  if (e * 1000 < now || e * 1000 > now + (WA_MEDIA_LINK_SECONDS + 60) * 1000) return false;
  const want = Buffer.from(sign(messageId, e, secret));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Absolute link on the API host (a web page renders it as an <img> source as is). */
export function waMediaUrl(messageId: string, now = Date.now(), env: NodeJS.ProcessEnv = process.env): string {
  const prefix = (env.API_PREFIX || 'api/v1').replace(/^\/+|\/+$/g, '');
  let origin = '';
  try {
    origin = env.BACKEND_URL ? new URL(env.BACKEND_URL).origin : '';
  } catch {
    origin = '';
  }
  return `${origin}/${prefix}${signedWaMediaPath(messageId, now)}`;
}
