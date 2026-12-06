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
}

/** A file picked on the device, in the shape RN's FormData expects. */
export interface UploadFile {
  uri: string;
  name: string;
  type: string;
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
    if (err.isNetworkError || err.isTimeout || err.status >= 500 || err.status === 0) return fallback;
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
  const text = await res.text();
  if (!text) return undefined;
  const type = res.headers.get('content-type') ?? '';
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
  const { method = 'GET', body, query, headers = {}, timeoutMs = config.requestTimeoutMs, signal, auth = true } = opts;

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

  const token = auth ? context.getToken() : null;
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const finalHeaders: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': context.getLocale(),
    'X-Montra-Client': context.clientName,
    ...context.getDefaultHeaders(),
    ...headers,
  };
  // FormData must not get a Content-Type: fetch adds it with the boundary.
  if (body !== undefined && !isForm) finalHeaders['Content-Type'] = 'application/json';
  if (token) finalHeaders.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}${path}${buildQuery(query)}`, {
      method,
      headers: finalHeaders,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      signal: controller.signal,
    });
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

  markOffline(false); // any answer from the server proves we are connected

  // Sliding session: the API sends a fresh token once ours is past half-life.
  const renewed = token ? res.headers.get('x-session-token') : null;
  if (renewed && renewed !== token) context.onTokenRenewed(renewed);

  const data = await parseBody(res);
  if (!res.ok) {
    // Only a request that carried a token can prove the session died; a 401
    // from sign-in itself just means "wrong code".
    if (res.status === 401 && token) context.onUnauthorized();
    throw new ApiError(messageFrom(data, res.status), res.status, { body: data });
  }
  return data as T;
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
    res = await fetch(`${config.apiUrl}${path}`, { headers });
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

/** Multipart upload of one device file under the field name the API expects ("file"). */
export function upload<T = { url: string }>(
  path: string,
  file: UploadFile,
  fields: Record<string, string> = {},
  opts: Omit<RequestOptions, 'method' | 'body'> = {},
): Promise<T> {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  // RN's FormData accepts this object as a file part; the DOM typings don't know it.
  form.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
  return request<T>(path, { timeoutMs: config.uploadTimeoutMs, ...opts, method: 'POST', body: form });
}
