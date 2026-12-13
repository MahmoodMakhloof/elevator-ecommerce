/**
 * Tiny fetch client shared by every API module.
 *
 * Deliberately not axios: fetch is built in, keeps the bundle small for cheap
 * Android phones, and RN's fetch already understands `{ uri, name, type }`
 * file parts in FormData.
 *
 * The client does not import the session store (that would be a cycle: the
 * session calls the API to refresh itself). Instead the session and i18n
 * modules register providers with `configureApi()` at startup.
 */

import { config } from '../config';
import { markOffline } from './connectivity';
import { buildUploadForm, sendXhr, TransportError, type RawResponse, type UploadFile, type XhrLike } from './multipart';

export type { UploadFile };

export type QueryValue = string | number | boolean | null | undefined;
export type Query = Record<string, QueryValue | QueryValue[]>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Plain objects are sent as JSON; FormData is sent as multipart. */
  body?: unknown;
  query?: Query;
  headers?: Record<string, string>;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Send the Bearer token when there is one. Default true. */
  auth?: boolean;
  /** FormData bodies only: 0…1 while the body is sent. */
  onUploadProgress?: (fraction: number) => void;
}

interface ApiContext {
  getToken: () => string | null;
  getLocale: () => string;
  onUnauthorized: () => void;
  /** Identifies the app in server logs ("customer-app" / "business-app"). */
  clientName: string;
  /** The API renewed an ageing session token (X-Session-Token response header). */
  onTokenRenewed: (token: string) => void;
  /**
   * Headers added to every request (a call's own headers win). The business
   * app uses it to send X-Business-Id for a delegated team member.
   */
  getDefaultHeaders: () => Record<string, string>;
}

const context: ApiContext = {
  getToken: () => null,
  getLocale: () => 'ar',
  onUnauthorized: () => undefined,
  clientName: 'montra-app',
  onTokenRenewed: () => undefined,
  getDefaultHeaders: () => ({}),
};

/** Called once by the session store, the i18n provider and each app's root layout. */
export function configureApi(partial: Partial<ApiContext>): void {
  Object.assign(context, partial);
}

/** The app name sent as `x-montra-client` (the chat socket sends the same one in its handshake). */
export function getClientName(): string {
  return context.clientName;
}

export class ApiError extends Error {
  /** HTTP status; 0 for network failures and timeouts. */
  readonly status: number;
  readonly body: unknown;
  readonly isNetworkError: boolean;
  readonly isTimeout: boolean;

  constructor(
    message: string,
    status: number,
    opts: { body?: unknown; isNetworkError?: boolean; isTimeout?: boolean } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = opts.body;
    this.isNetworkError = !!opts.isNetworkError;
    this.isTimeout = !!opts.isTimeout;
  }
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

/**
 * The message to show the user. Server messages are used for 4xx answers
 * (validation, "code expired"…) because they explain what to fix; network
 * failures, timeouts and 5xx get the caller's localized fallback since the raw
 * text would only confuse.
 */
export function apiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    // 413 comes from multer/nginx in English ("File too large"): the caller's localized text reads better.
    if (err.isNetworkError || err.isTimeout || err.status >= 500 || err.status === 0 || err.status === 413) return fallback;
    return err.message || fallback;
  }
  return fallback;
}

/** `{ a: 1, b: [x, y], c: undefined }` → `?a=1&b=x&b=y` (empty values dropped). */
export function buildQuery(query?: Query): string {
  if (!query) return '';
  const parts: string[] = [];
  for (const [key, raw] of Object.entries(query)) {
    const values = Array.isArray(raw) ? raw : [raw];
    for (const v of values) {
      if (v === undefined || v === null || v === '') continue;
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
    }
  }
  return parts.length ? `?${parts.join('&')}` : '';
}

function messageFrom(body: unknown, status: number): string {
  if (body && typeof body === 'object' && 'message' in body) {
    const m = (body as { message: unknown }).message;
    if (Array.isArray(m)) return m.filter((x) => typeof x === 'string').join('\n');
    if (typeof m === 'string') return m;
  }
  if (typeof body === 'string' && body.length < 300) return body;
  return `HTTP ${status}`;
}

async function parseBody(res: Response): Promise<unknown> {
  if (res.status === 204) return undefined;
  return parseText(await res.text(), res.headers.get('content-type') ?? '');
}

function parseText(text: string, type: string): unknown {
  if (!text) return undefined;
  if (type.includes('application/json')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, headers = {}, timeoutMs = config.requestTimeoutMs, signal, auth = true, onUploadProgress } = opts;

  const token = auth ? context.getToken() : null;
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const finalHeaders: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': context.getLocale(),
    'X-Montra-Client': context.clientName,
    ...context.getDefaultHeaders(),
    ...headers,
  };
  // FormData must not get a Content-Type: the platform adds it with the boundary.
  if (body !== undefined && !isForm) finalHeaders['Content-Type'] = 'application/json';
  if (isForm) delete finalHeaders['Content-Type'];
  if (token) finalHeaders.Authorization = `Bearer ${token}`;
  const url = `${config.apiUrl}${path}${buildQuery(query)}`;

  let res: RawResponse;
  if (isForm) {
    // expo/fetch (the global fetch since SDK 57) cannot send RN file parts: see multipart.ts.
    try {
      res = await sendXhr(
        { method, url, headers: finalHeaders, body, timeoutMs, signal, onProgress: onUploadProgress },
        () => new XMLHttpRequest() as unknown as XhrLike,
      );
    } catch (err) {
      const kind = err instanceof TransportError ? err.kind : 'network';
      if (kind === 'aborted' && signal?.aborted) throw err; // caller cancelled
      markOffline(true);
      if (kind === 'timeout') throw new ApiError('timeout', 0, { isTimeout: true });
      throw new ApiError('network', 0, { isNetworkError: true });
    }
  } else {
    res = await sendFetch(url, method, finalHeaders, body, timeoutMs, signal);
  }

  markOffline(false); // any answer from the server proves we are connected

  // Sliding session: the API sends a fresh token once ours is past half-life.
  const renewed = token ? res.header('x-session-token') : null;
  if (renewed && renewed !== token) context.onTokenRenewed(renewed);

  const data = res.status === 204 ? undefined : parseText(res.text, res.header('content-type') ?? '');
  if (res.status < 200 || res.status >= 300) {
    // Only a request that carried a token can prove the session died; a 401
    // from sign-in itself just means "wrong code".
    if (res.status === 401 && token) context.onUnauthorized();
    throw new ApiError(messageFrom(data, res.status), res.status, { body: data });
  }
  return data as T;
}

async function sendFetch(
  url: string,
  method: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<RawResponse> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  // Let callers (e.g. a screen unmounting) cancel too, without losing our timeout.
  const onCallerAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onCallerAbort);
  }
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      // Bearer-token client: never send cookies (Android shares the WebView cookie jar).
      credentials: 'omit',
    });
    const text = res.status === 204 ? '' : await res.text();
    return { status: res.status, header: (name) => res.headers.get(name), text };
  } catch (err) {
    if (timedOut) {
      markOffline(true);
      throw new ApiError('timeout', 0, { isTimeout: true });
    }
    if (signal?.aborted) throw err; // caller cancelled: let them ignore it
    markOffline(true);
    throw new ApiError('network', 0, { isNetworkError: true });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onCallerAbort);
  }
}

export const http = {
  get: <T>(path: string, query?: Query, opts?: Omit<RequestOptions, 'method' | 'query'>) =>
    request<T>(path, { ...opts, method: 'GET', query }),
  post: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...opts, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...opts, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...opts, method: 'PATCH', body }),
  delete: <T>(path: string, opts?: Omit<RequestOptions, 'method'>) => request<T>(path, { ...opts, method: 'DELETE' }),
};

/**
 * GET a binary file (PDF…) with the session token and return it as a base64 data URI
 * (`data:<type>;base64,…`): expo-print opens it in the system print / share sheet
 * («Save as PDF», share) without a file-system module. Small files only (invoices).
 */
export async function getDataUri(path: string, accept = 'application/pdf'): Promise<string> {
  const token = context.getToken();
  const headers: Record<string, string> = { Accept: accept, 'Accept-Language': context.getLocale(), 'X-Montra-Client': context.clientName };
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}${path}`, { headers, credentials: 'omit' });
  } catch {
    markOffline(true);
    throw new ApiError('network', 0, { isNetworkError: true });
  }
  markOffline(false);
  if (!res.ok) {
    const data = await parseBody(res);
    if (res.status === 401 && token) context.onUnauthorized();
    throw new ApiError(messageFrom(data, res.status), res.status, { body: data });
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  const type = (res.headers.get('content-type') ?? accept).split(';')[0];
  return `data:${type};base64,${btoa(binary)}`;
}

/**
 * Multipart upload of one device file under the field name the API expects
 * ("file"). The file is normalised first (scheme, MIME aliases, extension)
 * and sent with XMLHttpRequest (multipart.ts explains why not fetch).
 */
export function upload<T = { url: string }>(
  path: string,
  file: UploadFile,
  fields: Record<string, string> = {},
  opts: Omit<RequestOptions, 'method' | 'body'> = {},
): Promise<T> {
  const form = buildUploadForm(new FormData() as unknown as { append(name: string, value: unknown): void }, file, fields);
  return request<T>(path, { timeoutMs: config.uploadTimeoutMs, ...opts, method: 'POST', body: form });
}
