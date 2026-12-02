/**
 * OWNER: agent "QUALITY" (error reporting). Crash and error reporting for both
 * apps: Sentry's envelope API over plain fetch, no SDK, no native module.
 * Off unless EXPO_PUBLIC_SENTRY_DSN is set at bundle time.
 *
 *  - installMobileMonitoring({ app }) (root _layout.tsx, module scope) chains
 *    into React Native's global ErrorUtils handler (fatal JS errors are sent,
 *    then the default handler runs as before) and, in release builds, into
 *    Hermes' unhandled-promise-rejection tracker;
 *  - <AppErrorBoundary> (root _layout.tsx, inside I18nProvider) reports render
 *    errors and shows ErrorState with a retry instead of a white screen.
 *
 * Phones, e-mails, tokens and push tokens are scrubbed before sending and at
 * most 5 events a minute leave the device. See docs/MONITORING.md.
 */

import React from 'react';
import { Platform } from 'react-native';
import { ErrorState } from './ui/ErrorState';

// <sentry-lite-core> — keep identical in every copy (see docs/MONITORING.md)
export const LITE_SDK = { name: 'montra.sentry-lite', version: '1.0.0' } as const;
const LITE_CLIENT = `${LITE_SDK.name}/${LITE_SDK.version}`;

export interface SentryDsn {
  protocol: 'http' | 'https';
  publicKey: string;
  /** host[:port] */
  host: string;
  /** '' or '/some/prefix' for a Sentry behind a sub-path. */
  pathPrefix: string;
  projectId: string;
  /** The DSN without its (deprecated) secret part, as the envelope header carries it. */
  publicDsn: string;
  /** POST target, auth in the query string (no CORS preflight in browsers). */
  envelopeUrl: string;
}

/** `https://<key>[:secret]@<host>[:port][/prefix]/<projectId>` → parts, or null. */
export function parseDsn(input: string | null | undefined): SentryDsn | null {
  if (!input || typeof input !== 'string') return null;
  const m = /^(https?):\/\/([^:@/\s]+)(?::[^@/\s]*)?@([^/\s?#@]+)((?:\/[^/\s?#]+)*)\/(\d+)\/?$/.exec(input.trim());
  if (!m) return null;
  const protocol = m[1] as 'http' | 'https';
  const publicKey = m[2];
  const host = m[3];
  const pathPrefix = m[4] || '';
  const projectId = m[5];
  return {
    protocol,
    publicKey,
    host,
    pathPrefix,
    projectId,
    publicDsn: `${protocol}://${publicKey}@${host}${pathPrefix}/${projectId}`,
    envelopeUrl:
      `${protocol}://${host}${pathPrefix}/api/${projectId}/envelope/` +
      `?sentry_version=7&sentry_key=${encodeURIComponent(publicKey)}&sentry_client=${encodeURIComponent(LITE_CLIENT)}`,
  };
}

export type LiteLevel = 'fatal' | 'error' | 'warning' | 'info';

export interface LiteFrame {
  function?: string;
  filename?: string;
  lineno?: number;
  colno?: number;
  in_app?: boolean;
}

/** V8 ("at fn (file:1:2)"), JavaScriptCore/Gecko/Hermes ("fn@file:1:2") stacks → Sentry frames, oldest call first. */
export function parseStack(stack: unknown, limit = 50): LiteFrame[] {
  if (typeof stack !== 'string' || !stack) return [];
  const frames: LiteFrame[] = [];
  const add = (fn: string | undefined, file: string, line?: string, col?: string) => {
    const filename = file.replace(/^address at /, '').trim();
    frames.push({
      function: fn && fn.trim() ? fn.trim() : '?',
      filename,
      lineno: line ? Number(line) : undefined,
      colno: col ? Number(col) : undefined,
      in_app: !/node_modules|^node:|^internal\/|^native$|^\[native code\]$/.test(filename),
    });
  };
  for (const raw of stack.split('\n').slice(0, 200)) {
    const l = raw.trim();
    let m = /^at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/.exec(l);
    if (m) {
      add(m[1], m[2], m[3], m[4]);
      continue;
    }
    m = /^(.*?)@(.+?):(\d+):(\d+)$/.exec(l);
    if (m) {
      add(m[1], m[2], m[3], m[4]);
      continue;
    }
    m = /^at (.+?) \((.+?)\)$/.exec(l);
    // "(native)" and the like; not the "(index 0)" of Promise.all.
    if (m && !/^index \d+$/.test(m[2])) add(m[1], m[2]);
  }
  return frames.slice(0, limit).reverse();
}

// ── PII scrubbing ───────────────────────────────────────────────────────────

/** Object keys whose values never leave the device/server. */
const SENSITIVE_KEY = /pass(word|wd)?|secret|token|authori[sz]ation|cookie|session|otp|signature|api[-_]?key|phone|e-?mail|^code$|^dsn$|^card/i;
/** 8–15 digits (optional +, single spaces/dashes between), not an ISO date, not inside a word/number/UUID. */
const PHONE = /(^|[^\w.+-])(?!\d{4}-\d{2}-\d{2})(\+?[0-9٠-٩](?:[ -]?[0-9٠-٩]){7,14})(?![\w.])/g;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const SECRET_PARAM = /([?&#;](?:access_token|refresh_token|token|t|code|otp|password|secret|sig|signature|x-amz-signature|x-amz-credential|sentry_key|key|phone|mobile|email)=)[^&#\s"']*/gi;

/** Phones, e-mails, bearer/JWT/push tokens and secret query parameters → placeholders. */
export function scrubString(input: string, max = 2000): string {
  let s = input.length > max ? `${input.slice(0, max)}…` : input;
  s = s
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [Filtered]')
    .replace(/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g, '[jwt]')
    .replace(/Expo(?:nent)?PushToken\[[^\]]*\]/g, '[push-token]')
    .replace(SECRET_PARAM, '$1[Filtered]')
    .replace(EMAIL, '[email]')
    .replace(PHONE, '$1[phone]');
  return s;
}

/** A URL without its fragment (`#t=<token>` hand-overs) and with secrets scrubbed. */
export function scrubUrl(url: string): string {
  const i = url.indexOf('#');
  return scrubString(i >= 0 ? url.slice(0, i) : url, 1000);
}

/** Deep copy with sensitive keys filtered and every string scrubbed. */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return scrubString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return String(value);
  if (typeof value === 'function' || typeof value === 'symbol') return undefined;
  if (depth >= 6) return '[depth]';
  if (value instanceof Error) return { name: value.name, message: scrubString(value.message || '') };
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => scrubValue(v, depth + 1));
  const out: Record<string, unknown> = {};
  let n = 0;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (n++ >= 100) break;
    out[k] = SENSITIVE_KEY.test(k) ? '[Filtered]' : scrubValue(v, depth + 1);
  }
  return out;
}

/** Only harmless request headers are kept: never Authorization, Cookie or anything custom. */
const SAFE_HEADERS = ['user-agent', 'content-type', 'content-length', 'accept-language', 'x-montra-app', 'referer', 'x-request-id'];

export function scrubHeaders(headers: Record<string, unknown> | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headers) return out;
  for (const [k, v] of Object.entries(headers)) {
    const key = k.toLowerCase();
    if (!SAFE_HEADERS.includes(key) || v === undefined || v === null) continue;
    const val = Array.isArray(v) ? v.join(', ') : String(v);
    out[key] = key === 'referer' ? scrubUrl(val) : scrubString(val, 500);
  }
  return out;
}

// ── events and envelopes ──────────────────────────────────────────────────

export interface LiteRequest {
  method?: string;
  url?: string;
  headers?: Record<string, unknown>;
}

export interface CaptureContext {
  level?: LiteLevel;
  tags?: Record<string, string | number | boolean | null | undefined>;
  extra?: Record<string, unknown>;
  request?: LiteRequest;
  /** How it was caught, e.g. "onerror", "unhandledrejection", "nest.filter". */
  mechanism?: string;
  /** false for crashes nothing caught. */
  handled?: boolean;
  logger?: string;
}

export interface LiteException {
  type: string;
  value: string;
  mechanism?: { type: string; handled: boolean };
  stacktrace?: { frames: LiteFrame[] };
}

export interface LiteEvent {
  event_id: string;
  timestamp: number;
  platform: string;
  level: LiteLevel;
  logger?: string;
  environment?: string;
  release?: string;
  server_name?: string;
  message?: { formatted: string };
  exception?: { values: LiteException[] };
  tags: Record<string, string>;
  extra: Record<string, unknown>;
  request?: { method?: string; url?: string; headers: Record<string, string> };
  sdk: { name: string; version: string };
}

export interface EventBase {
  platform: string;
  environment?: string;
  release?: string;
  serverName?: string;
}

/** 32 hex characters (a UUID without dashes), as Sentry wants event ids. */
export function newEventId(): string {
  const bytes = new Uint8Array(16);
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  let hex = '';
  for (let i = 0; i < 16; i++) hex += (bytes[i] + 0x100).toString(16).slice(1);
  return hex;
}

function describeNonError(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(scrubValue(value)) ?? String(value);
  } catch {
    return String(value);
  }
}

function exceptionsOf(error: unknown, ctx: CaptureContext): LiteException[] {
  const out: LiteException[] = [];
  let cur: unknown = error;
  for (let i = 0; i < 4 && cur !== undefined && cur !== null; i++) {
    const isErr = typeof cur === 'object' && typeof (cur as { message?: unknown }).message === 'string';
    const e = cur as { name?: unknown; message?: unknown; stack?: unknown; cause?: unknown };
    const frames = isErr ? parseStack(e.stack) : [];
    out.push({
      type: isErr && typeof e.name === 'string' && e.name ? e.name : i === 0 ? 'Error' : 'Cause',
      value: scrubString(isErr ? String(e.message) : describeNonError(cur)),
      ...(frames.length ? { stacktrace: { frames } } : {}),
    });
    cur = isErr ? e.cause : undefined;
  }
  // Sentry lists chained exceptions innermost (the cause) first; the mechanism belongs to the outermost.
  out[0].mechanism = { type: ctx.mechanism || 'generic', handled: ctx.handled !== false };
  return out.reverse();
}

export function buildEvent(base: EventBase, input: CaptureContext & { error?: unknown; message?: string }, now = Date.now()): LiteEvent {
  const tags: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.tags || {})) {
    if (v !== undefined && v !== null) tags[k.slice(0, 32)] = scrubString(String(v), 200);
  }
  const event: LiteEvent = {
    event_id: newEventId(),
    timestamp: now / 1000,
    platform: base.platform,
    level: input.level || 'error',
    tags,
    extra: (scrubValue(input.extra || {}) as Record<string, unknown>) || {},
    sdk: { name: LITE_SDK.name, version: LITE_SDK.version },
  };
  if (input.logger) event.logger = input.logger;
  if (base.environment) event.environment = base.environment;
  if (base.release) event.release = base.release;
  if (base.serverName) event.server_name = base.serverName;
  if (input.error !== undefined) event.exception = { values: exceptionsOf(input.error, input) };
  if (input.message !== undefined) event.message = { formatted: scrubString(String(input.message)) };
  if (input.request) {
    event.request = {
      method: input.request.method,
      url: input.request.url ? scrubUrl(input.request.url) : undefined,
      headers: scrubHeaders(input.request.headers),
    };
  }
  return event;
}

/** Sentry envelope: header line, item header line, event line. */
export function buildEnvelope(event: LiteEvent, dsn: SentryDsn, now = Date.now()): string {
  const header = { event_id: event.event_id, sent_at: new Date(now).toISOString(), dsn: dsn.publicDsn, sdk: event.sdk };
  return `${JSON.stringify(header)}\n${JSON.stringify({ type: 'event', content_type: 'application/json' })}\n${JSON.stringify(event)}\n`;
}

/** What makes two events "the same" for de-duplication. */
export function fingerprintOf(event: LiteEvent): string {
  const ex = event.exception?.values[event.exception.values.length - 1];
  const top = ex?.stacktrace?.frames[ex.stacktrace.frames.length - 1];
  return [event.level, ex?.type, ex?.value ?? event.message?.formatted, top?.filename, top?.lineno].join('|').slice(0, 500);
}

/** At most `maxPerMinute` events a minute, and the same event once per `dedupeMs`. */
export class SendGate {
  private sent: number[] = [];
  private seen = new Map<string, number>();

  constructor(
    readonly maxPerMinute = 10,
    readonly dedupeMs = 60_000,
  ) {}

  allow(key: string, now = Date.now()): boolean {
    this.sent = this.sent.filter((t) => now - t < 60_000);
    const last = this.seen.get(key);
    if (last !== undefined && now - last < this.dedupeMs) return false;
    if (this.sent.length >= this.maxPerMinute) return false;
    this.sent.push(now);
    this.seen.set(key, now);
    if (this.seen.size > 200) {
      for (const [k, t] of this.seen) if (now - t >= this.dedupeMs) this.seen.delete(k);
    }
    return true;
  }
}

/** POSTs the envelope; must never throw synchronously into the app. */
export type LiteTransport = (url: string, body: string) => Promise<unknown>;

export interface LiteReporterOptions extends Partial<EventBase> {
  dsn: string | null | undefined;
  platform: string;
  transport: LiteTransport;
  maxPerMinute?: number;
  dedupeMs?: number;
  /** Last chance to change or drop (return null) an event. */
  beforeSend?: (event: LiteEvent) => LiteEvent | null;
}

export class LiteReporter {
  readonly dsn: SentryDsn | null;
  private readonly gate: SendGate;
  private readonly pending = new Set<Promise<void>>();
  private readonly reported = new WeakSet<object>();

  constructor(private readonly opts: LiteReporterOptions) {
    this.dsn = parseDsn(opts.dsn);
    this.gate = new SendGate(opts.maxPerMinute ?? 10, opts.dedupeMs ?? 60_000);
  }

  get enabled(): boolean {
    return this.dsn !== null;
  }

  /** Returns the event id, or null when disabled, rate-limited or a duplicate. */
  captureException(error: unknown, ctx: CaptureContext = {}): string | null {
    if (!this.dsn) return null;
    if (error !== null && typeof error === 'object') {
      if (this.reported.has(error)) return null;
      this.reported.add(error);
    }
    return this.send(buildEvent(this.base(), { ...ctx, error }));
  }

  captureMessage(message: string, ctx: CaptureContext = {}): string | null {
    if (!this.dsn) return null;
    return this.send(buildEvent(this.base(), { level: 'warning', ...ctx, message }));
  }

  /** Resolves true once every send finished, false if `timeoutMs` passed first. */
  flush(timeoutMs = 2000): Promise<boolean> {
    if (!this.pending.size) return Promise.resolve(true);
    return Promise.race([
      Promise.all([...this.pending]).then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
    ]);
  }

  private base(): EventBase {
    return {
      platform: this.opts.platform,
      environment: this.opts.environment,
      release: this.opts.release,
      serverName: this.opts.serverName,
    };
  }

  private send(event: LiteEvent): string | null {
    const dsn = this.dsn;
    if (!dsn || !this.gate.allow(fingerprintOf(event))) return null;
    const final = this.opts.beforeSend ? this.opts.beforeSend(event) : event;
    if (!final) return null;
    let sending: Promise<unknown>;
    try {
      sending = Promise.resolve(this.opts.transport(dsn.envelopeUrl, buildEnvelope(final, dsn)));
    } catch (err) {
      sending = Promise.reject(err);
    }
    // A failed report is dropped silently: reporting it would only loop.
    const tracked: Promise<void> = sending.then(
      () => undefined,
      () => undefined,
    );
    this.pending.add(tracked);
    void tracked.then(() => this.pending.delete(tracked));
    return final.event_id;
  }
}
// </sentry-lite-core>

// ── React Native ────────────────────────────────────────────────────────────

const mobileTransport: LiteTransport = (url, body) =>
  fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/x-sentry-envelope' } });

let reporter: LiteReporter | null = null;
let appName = 'unknown';

export function getMonitoringReporter(): LiteReporter {
  if (!reporter) {
    reporter = new LiteReporter({
      // Literal process.env.EXPO_PUBLIC_* reads: Expo inlines them at bundle time.
      dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
      platform: 'javascript',
      environment: process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT || (__DEV__ ? 'development' : 'production'),
      release: process.env.EXPO_PUBLIC_SENTRY_RELEASE || undefined,
      maxPerMinute: 5,
      transport: mobileTransport,
    });
  }
  return reporter;
}

/** Reports an error (no-op when EXPO_PUBLIC_SENTRY_DSN is unset). Never throws. */
export function captureError(error: unknown, ctx: CaptureContext = {}): string | null {
  try {
    return getMonitoringReporter().captureException(error, { ...ctx, tags: { app: appName, os: Platform.OS, ...ctx.tags } });
  } catch {
    return null;
  }
}

type GlobalHandler = (error: unknown, isFatal?: boolean) => void;
interface ErrorUtilsLike {
  getGlobalHandler(): GlobalHandler;
  setGlobalHandler(handler: GlobalHandler): void;
}
interface HermesLike {
  enablePromiseRejectionTracker?: (options: {
    allRejections: boolean;
    onUnhandled: (id: number, rejection: unknown) => void;
    onHandled: (id: number) => void;
  }) => void;
}

let installed = false;

/** Call once at module scope of the root layout. Returns false when disabled. */
export function installMobileMonitoring(options: { app: string }): boolean {
  appName = options.app;
  if (installed || !getMonitoringReporter().enabled) return false;
  installed = true;
  const g = globalThis as { ErrorUtils?: ErrorUtilsLike; HermesInternal?: HermesLike };
  const errorUtils = g.ErrorUtils;
  if (errorUtils) {
    const previous = errorUtils.getGlobalHandler();
    errorUtils.setGlobalHandler((error, isFatal) => {
      captureError(error, { mechanism: 'react-native.global-handler', handled: false, level: isFatal ? 'fatal' : 'error' });
      if (!isFatal) {
        previous(error, isFatal);
        return;
      }
      // Give the report a moment before the default handler tears the app down.
      void getMonitoringReporter()
        .flush(1500)
        .then(() => previous(error, isFatal));
    });
  }
  // In development React Native's own tracker shows the LogBox warning; keep it.
  if (!__DEV__ && g.HermesInternal?.enablePromiseRejectionTracker) {
    g.HermesInternal.enablePromiseRejectionTracker({
      allRejections: true,
      onUnhandled: (_id, rejection) => {
        captureError(rejection, { mechanism: 'unhandledrejection', handled: false });
      },
      onHandled: () => undefined,
    });
  }
  return true;
}

interface BoundaryProps {
  children?: React.ReactNode;
}

interface BoundaryState {
  error: unknown;
}

/**
 * React.Component seen through a deliberately small type: the members this
 * class defines are then its own, so the code is valid both with the real
 * @types/react (noImplicitOverride) and with typecheck-lite's shim.
 */
const BoundaryBase = React.Component as unknown as new (props: BoundaryProps) => {
  props: BoundaryProps;
  setState(state: BoundaryState): void;
};

/** Root error boundary: reports the render error, shows ErrorState with a retry. Needs I18nProvider above it. */
export class AppErrorBoundary extends BoundaryBase {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { error: error ?? new Error('Unknown render error') };
  }

  componentDidCatch(error: unknown, info: { componentStack?: string | null }) {
    captureError(error, { mechanism: 'react.error-boundary', extra: { componentStack: info?.componentStack ?? null } });
  }

  render(): React.ReactNode {
    if (this.state.error) {
      return React.createElement(ErrorState, { error: this.state.error, onRetry: () => this.setState({ error: null }) });
    }
    return this.props.children ?? null;
  }
}
