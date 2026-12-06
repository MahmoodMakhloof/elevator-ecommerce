/**
 * Multipart uploads for the apps.
 *
 * WHY NOT fetch: from Expo SDK 57 on Android and iOS the global `fetch` is
 * `expo/fetch`, and its FormData encoder does not read React Native's
 * `{ uri, name, type }` file parts: it throws "Unsupported FormDataPart
 * implementation" before anything is sent. Our client turned that into a
 * "network" error, so every photo, voice note, receipt and document upload
 * failed in release builds while JSON calls kept working.
 *
 * React Native's own XMLHttpRequest still streams `{ uri, name, type }` parts
 * natively (file:// and content:// URIs) and also reports upload progress, so
 * every FormData body goes through `sendXhr` below. Pure helpers (no React
 * Native import) so scripts/check-uploads.mjs can test them in Node.
 */

/** A file on the device, in the shape React Native's FormData expects. */
export interface UploadFile {
  uri: string;
  name: string;
  type: string;
}

/** Non-standard or legacy MIME names some pickers report → the registered name. */
const MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/x-png': 'image/png',
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'audio/aac-adts': 'audio/aac',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/mp3': 'audio/mpeg',
  'application/x-pdf': 'application/pdf',
};

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  '3gp': 'audio/3gpp',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  zip: 'application/zip',
  dwg: 'image/vnd.dwg',
  dxf: 'image/vnd.dxf',
};

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/3gpp': '3gp',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-excel': 'xls',
  'text/csv': 'csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/msword': 'doc',
  'application/zip': 'zip',
};

function extOf(name: string): string {
  return /\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toLowerCase() ?? '';
}

/** A registered MIME type: the reported one (aliases fixed), else from the extension, else octet-stream. */
export function normalizeMime(reported: string | null | undefined, name = ''): string {
  const raw = String(reported ?? '').trim().toLowerCase().split(';')[0].trim();
  const fixed = MIME_ALIASES[raw] ?? raw;
  if (fixed && fixed.includes('/') && fixed !== 'application/octet-stream') return fixed;
  return MIME_BY_EXT[extOf(name)] ?? 'application/octet-stream';
}

/**
 * Makes a picked/recorded file safe to send:
 *  - a bare path ("/data/user/0/…/x.m4a", some recorders on Android) gets
 *    "file://" (React Native cannot open a part without a scheme);
 *  - the type is never empty (React Native Android rejects a part without one)
 *    and aliases like image/jpg become the registered name;
 *  - the name has no path and always ends in an extension (the server checks
 *    the extension of market/tender files against their bytes).
 */
export function normalizeUploadFile(file: UploadFile): UploadFile {
  let uri = String(file.uri ?? '').trim();
  if (uri.startsWith('/')) uri = `file://${uri}`;
  let name = String(file.name ?? '').split(/[\\/]/).pop()?.trim() ?? '';
  const type = normalizeMime(file.type, name);
  if (!name) name = 'file';
  if (!extOf(name) && EXT_BY_MIME[type]) name = `${name}.${EXT_BY_MIME[type]}`;
  return { uri, name, type };
}

/** Minimal FormData surface we use (React Native's or a test double). */
export interface FormDataLike {
  append(name: string, value: unknown): void;
}

/** Text fields first (multer sees them before the file), then the file part under `field`. */
export function buildUploadForm<F extends FormDataLike>(
  form: F,
  file: UploadFile,
  fields: Record<string, string> = {},
  field = 'file',
): F {
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append(field, normalizeUploadFile(file));
  return form;
}

// ------------------------------------------------------------------ XHR transport

/** What request() needs from an answer, whichever transport produced it. */
export interface RawResponse {
  status: number;
  header(name: string): string | null;
  text: string;
}

export type TransportFailure = 'timeout' | 'network' | 'aborted';

export class TransportError extends Error {
  constructor(readonly kind: TransportFailure) {
    super(kind);
    this.name = 'TransportError';
  }
}

/** The XMLHttpRequest members we use (React Native's implements them all). */
export interface XhrLike {
  open(method: string, url: string): void;
  setRequestHeader(name: string, value: string): void;
  send(body?: unknown): void;
  abort(): void;
  getResponseHeader(name: string): string | null;
  readonly status: number;
  readonly responseText: string;
  timeout: number;
  withCredentials: boolean;
  responseType: string;
  upload?: { onprogress: ((e: { loaded: number; total: number; lengthComputable?: boolean }) => void) | null } | null;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  ontimeout: (() => void) | null;
  onabort: (() => void) | null;
}

export interface XhrRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
  timeoutMs: number;
  signal?: AbortSignal;
  /** 0…1 while the body is sent (when the platform knows the total). */
  onProgress?: (fraction: number) => void;
}

/**
 * Sends one request with XMLHttpRequest. Never sets Content-Type for a
 * FormData body: React Native adds `multipart/form-data; boundary=…` itself,
 * and a hand-written header would lack the boundary. Cookies are not sent
 * (`withCredentials = false`): the apps authenticate with the Bearer token,
 * and on Android the WebView cookie jar (Cabin Studio) is shared with native
 * networking, so a storefront cookie would otherwise ride along.
 */
export function sendXhr(req: XhrRequest, createXhr: () => XhrLike): Promise<RawResponse> {
  return new Promise<RawResponse>((resolve, reject) => {
    const xhr = createXhr();
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      req.signal?.removeEventListener?.('abort', onAbort);
      fn();
    };
    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        /* already done */
      }
      finish(() => reject(new TransportError('aborted')));
    };
    if (req.signal?.aborted) {
      reject(new TransportError('aborted'));
      return;
    }
    xhr.open(req.method, req.url);
    xhr.responseType = 'text';
    xhr.withCredentials = false;
    xhr.timeout = req.timeoutMs;
    for (const [k, v] of Object.entries(req.headers)) {
      if (k.toLowerCase() === 'content-type') continue; // boundary is set by the platform
      xhr.setRequestHeader(k, v);
    }
    if (req.onProgress && xhr.upload) {
      xhr.upload.onprogress = (e) => {
        if (e.total > 0) req.onProgress?.(Math.min(1, e.loaded / e.total));
      };
    }
    xhr.onload = () =>
      finish(() =>
        resolve({
          status: xhr.status,
          header: (name) => xhr.getResponseHeader(name),
          text: typeof xhr.responseText === 'string' ? xhr.responseText : '',
        }),
      );
    xhr.onerror = () => finish(() => reject(new TransportError('network')));
    xhr.ontimeout = () => finish(() => reject(new TransportError('timeout')));
    xhr.onabort = () => finish(() => reject(new TransportError('aborted')));
    req.signal?.addEventListener?.('abort', onAbort);
    xhr.send(req.body);
  });
}
