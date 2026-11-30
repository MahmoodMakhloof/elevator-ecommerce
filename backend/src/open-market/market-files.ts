/**
 * Files attached to quote requests and offers (the customer's BOM in Excel, a
 * PDF drawing, the trader's priced sheet). Private: stored under
 * `market-files/` in private storage and served only by
 * GET /market/files/:filename to the uploader, admins, the request owner and
 * the traders the request was dispatched to (request files), or the request
 * owner (offer files). Pure rules here; specs in market-files.spec.ts.
 *
 * Files cannot be masked like text: a phone number written inside a sheet or
 * a PDF reaches the other side. Only the displayed file name is masked.
 */

import { createHmac, timingSafeEqual } from 'crypto';

export const MARKET_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const MAX_REQUEST_FILES = 5;
export const MAX_OFFER_FILES = 1;
/** Per uploader, rolling 24 h. */
export const MARKET_FILES_PER_DAY = 40;
export const MARKET_FILE_BYTES_PER_DAY = 150 * 1024 * 1024;

export const MARKET_FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** The random names we generate; nothing else is addressable. */
export const MARKET_FILE_NAME = /^[0-9]{10,16}-[a-f0-9]{12}\.(?:pdf|xlsx|xls|csv|docx|doc|jpg|png|webp)$/;

const startsWith = (b: Buffer, bytes: number[], at = 0) => bytes.every((x, i) => b[at + i] === x);

function isUtf8Text(b: Buffer): boolean {
  const head = b.subarray(0, 64 * 1024);
  if (head.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(head.length === b.length ? head : head.subarray(0, Math.max(0, head.length - 4)));
    return true;
  } catch {
    return false;
  }
}

/**
 * The file's type from its bytes, constrained by the extension of its name
 * (a ".xlsx" must be a ZIP holding a workbook, a ".pdf" a PDF…). Null when
 * not one of the accepted formats or when the bytes do not match.
 */
export function detectMarketFile(buffer: Buffer | null | undefined, originalName: string): { ext: string; mime: string } | null {
  if (!buffer || !buffer.length) return null;
  let ext = (originalName.split('.').pop() ?? '').toLowerCase();
  if (ext === 'jpeg') ext = 'jpg';
  const mime = MARKET_FILE_TYPES[ext];
  if (!mime || !originalName.includes('.')) return null;
  const zip = startsWith(buffer, [0x50, 0x4b, 0x03, 0x04]);
  const ole = startsWith(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  // ZIP entry names are stored uncompressed: a workbook has xl/, a document word/.
  const has = (s: string) => buffer.includes(Buffer.from(s, 'latin1'));
  let ok = false;
  switch (ext) {
    case 'pdf':
      ok = startsWith(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d]);
      break;
    case 'xlsx':
      ok = zip && has('xl/');
      break;
    case 'docx':
      ok = zip && has('word/');
      break;
    case 'xls':
    case 'doc':
      ok = ole;
      break;
    case 'csv':
      ok = isUtf8Text(buffer);
      break;
    case 'jpg':
      ok = startsWith(buffer, [0xff, 0xd8, 0xff]);
      break;
    case 'png':
      ok = startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      break;
    case 'webp':
      ok = startsWith(buffer, [0x52, 0x49, 0x46, 0x46]) && startsWith(buffer, [0x57, 0x45, 0x42, 0x50], 8);
      break;
  }
  return ok ? { ext, mime } : null;
}

/**
 * A safe display name from the uploaded name: multer hands it over as latin1
 * (Arabic names arrive garbled), no path, no control characters, ≤ 120 chars,
 * keeping the extension.
 */
export function displayFileName(originalName: string, ext: string): string {
  let name = String(originalName ?? '');
  try {
    const utf8 = Buffer.from(name, 'latin1').toString('utf8');
    if (!utf8.includes('\uFFFD') && Buffer.from(utf8, 'utf8').toString('latin1') === name) name = utf8;
  } catch {
    /* keep as is */
  }
  name = name.split(/[\\/]/).pop() ?? '';
  name = name.replace(/[\u0000-\u001f\u007f"<>|*?:]+/g, ' ').replace(/\s+/g, ' ').trim();
  const dot = name.lastIndexOf('.');
  const base = (dot > 0 ? name.slice(0, dot) : name).slice(0, 110).trim() || 'file';
  return `${base}.${ext}`;
}

function prefix(env: NodeJS.ProcessEnv = process.env): string {
  return (env.API_PREFIX || 'api/v1').replace(/^\/+|\/+$/g, '');
}

/** The URL we hand back and store (path only, so it survives a domain change). */
export function marketFileUrl(filename: string, env: NodeJS.ProcessEnv = process.env): string {
  return `/${prefix(env)}/market/files/${filename}`;
}

/** The generated file name of a URL we issued (path or absolute), or null. */
export function marketFileName(url: unknown, env: NodeJS.ProcessEnv = process.env): string | null {
  if (typeof url !== 'string' || !url || url.length > 300) return null;
  let path = url;
  if (/^https?:\/\//i.test(url)) {
    try {
      const u = new URL(url);
      if (u.search || u.hash || u.username || u.password) return null;
      path = u.pathname;
    } catch {
      return null;
    }
  }
  const name = path.slice(path.lastIndexOf('/') + 1);
  return MARKET_FILE_NAME.test(name) && path === marketFileUrl(name, env) ? name : null;
}

export interface MarketFileRef {
  url: string;
  name: string;
  size: number;
  mime: string;
}

/** Content-Disposition for a download: ASCII fallback plus the UTF-8 name (RFC 6266/5987). */
export function contentDisposition(name: string, inline: boolean): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

// ── short-lived download links ──────────────────────────────────────────────
// Apps and browsers open a file with a plain link (no Authorization header):
// an authorised user asks POST /market/files/:filename/link and gets
// /market/files/dl/<exp>/<sig>/<filename>, valid MARKET_FILE_LINK_SECONDS,
// signed with HMAC-SHA256 (like the signed links of private object storage).


export const MARKET_FILE_LINK_SECONDS = 300;

function linkSecret(env: NodeJS.ProcessEnv): string {
  const s = env.MARKET_FILE_LINK_SECRET || env.JWT_SECRET;
  if (!s) throw new Error('MARKET_FILE_LINK_SECRET or JWT_SECRET is required');
  return s;
}

function sign(filename: string, exp: number, env: NodeJS.ProcessEnv): string {
  return createHmac('sha256', linkSecret(env)).update(`market-file|${filename}|${exp}`).digest('base64url');
}

/** The path (under the API prefix) of a download link for `filename`, valid for a few minutes. */
export function signedFilePath(filename: string, now = Date.now(), env: NodeJS.ProcessEnv = process.env): { path: string; expiresAt: Date } {
  const exp = Math.floor(now / 1000) + MARKET_FILE_LINK_SECONDS;
  return { path: `/market/files/dl/${exp}/${sign(filename, exp, env)}/${filename}`, expiresAt: new Date(exp * 1000) };
}

/** Whether a link's parts are ours and not expired. */
export function verifyFileLink(filename: string, exp: string, sig: string, now = Date.now(), env: NodeJS.ProcessEnv = process.env): boolean {
  if (!MARKET_FILE_NAME.test(filename) || !/^[0-9]{9,11}$/.test(exp) || !/^[A-Za-z0-9_-]{43}$/.test(sig)) return false;
  const e = Number(exp);
  if (e * 1000 < now || e * 1000 > now + (MARKET_FILE_LINK_SECONDS + 60) * 1000) return false;
  const want = Buffer.from(sign(filename, e, env));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}
