import { ConsoleLogger, LogLevel } from '@nestjs/common';
import { redactUrl } from '../common/redact-url';
import { hostname } from 'os';
import { CaptureContext, LiteReporter, LiteTransport, scrubString } from './sentry-lite';
import { LogFormat, formatJsonLine, logFormat, scrubLogMessage } from './log-format';

/**
 * Backend error reporting (Sentry envelope API over plain fetch, no SDK).
 *
 * Off unless SENTRY_DSN is set: every function here is then a no-op, so tests,
 * e2e and local development never send anything. What is reported:
 *  - every 5xx answered by AllExceptionsFilter (with method, scrubbed URL and safe headers);
 *  - every Logger.error() line (scheduler steps, WhatsApp/push failures, …) via MonitoringLogger;
 *  - unhandled promise rejections and uncaught exceptions (the process still crashes as before).
 * PII is scrubbed and sends are rate-limited in sentry-lite.ts. See docs/MONITORING.md.
 */

const fetchTransport: LiteTransport = async (url, body) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/x-sentry-envelope' }, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
};

export function createBackendReporter(env: NodeJS.ProcessEnv = process.env, transport: LiteTransport = fetchTransport): LiteReporter {
  const rate = Number(env.SENTRY_MAX_EVENTS_PER_MINUTE);
  return new LiteReporter({
    dsn: env.SENTRY_DSN,
    platform: 'node',
    environment: env.SENTRY_ENVIRONMENT || env.NODE_ENV || 'development',
    release: env.SENTRY_RELEASE || env.GIT_SHA || undefined,
    serverName: env.SENTRY_SERVER_NAME || hostname(),
    maxPerMinute: Number.isFinite(rate) && rate > 0 ? rate : 20,
    transport,
  });
}

let reporter: LiteReporter = createBackendReporter();

/** Tests (or a late .env load) can swap the reporter. */
export function setReporter(r: LiteReporter): void {
  reporter = r;
}

export function getReporter(): LiteReporter {
  return reporter;
}

export function reportError(error: unknown, ctx: CaptureContext = {}): string | null {
  try {
    return reporter.captureException(error, ctx);
  } catch {
    return null; // reporting must never take a request or a job down with it
  }
}

/** The hook AllExceptionsFilter calls for every 5xx it answers. */
export function reportServerError(
  exception: unknown,
  req: { method?: string; originalUrl?: string; url?: string; headers?: Record<string, unknown> } | undefined,
  status: number,
): string | null {
  if (status < 500) return null;
  return reportError(exception, {
    mechanism: 'nest.exception-filter',
    tags: { status },
    request: req ? { method: req.method, url: redactUrl(req.originalUrl || req.url), headers: req.headers } : undefined,
  });
}

/**
 * Nest logger that also reports `error` lines. Context "ExceptionFilter" is
 * skipped: the filter reports those itself, with the real exception.
 */
export class MonitoringLogger extends ConsoleLogger {
  /** json (one object per line) or Nest's pretty lines; both scrubbed of PII (log-format.ts). */
  private readonly format: LogFormat;

  constructor(levels: LogLevel[] = ['error', 'warn', 'log'], env: NodeJS.ProcessEnv = process.env) {
    super();
    this.setLogLevels(levels);
    this.format = logFormat(env);
  }

  protected override printMessages(messages: unknown[], context = '', logLevel: LogLevel = 'log', writeStreamType?: 'stdout' | 'stderr'): void {
    const clean = messages.map(scrubLogMessage);
    if (this.format !== 'json') {
      super.printMessages(clean, context, logLevel, writeStreamType);
      return;
    }
    const stream = (writeStreamType ?? (logLevel === 'error' || logLevel === 'fatal' ? 'stderr' : 'stdout')) === 'stderr' ? process.stderr : process.stdout;
    for (const message of clean) stream.write(formatJsonLine({ level: logLevel, context: context || undefined, message }));
  }

  protected override printStackTrace(stack: string): void {
    if (!stack) return;
    const clean = scrubString(stack, 8000);
    if (this.format !== 'json') {
      super.printStackTrace(clean);
      return;
    }
    process.stderr.write(formatJsonLine({ level: 'error', message: 'stack', stack: clean }));
  }

  override error(message: any, ...optional: any[]): void {
    super.error(message, ...optional);
    if (!reporter.enabled) return;
    // Nest calls error(msg, context) or error(msg, stack, context).
    const context = optional.length && typeof optional[optional.length - 1] === 'string' ? optional[optional.length - 1] : undefined;
    const stack = optional.length >= 2 && typeof optional[0] === 'string' ? optional[0] : undefined;
    if (context === 'ExceptionFilter') return;
    if (message instanceof Error) {
      reportError(message, { mechanism: 'logger', logger: context });
      return;
    }
    const text = typeof message === 'string' ? message : safeJson(message);
    if (stack) {
      const err = new Error(text);
      err.name = context ? `${context}Error` : 'LoggedError';
      err.stack = `${err.name}: ${text}\n${stack.split('\n').filter((l) => /^\s*at /.test(l)).join('\n')}`;
      reportError(err, { mechanism: 'logger', logger: context });
    } else {
      try {
        reporter.captureMessage(text, { level: 'error', logger: context, tags: { context } });
      } catch {
        /* never throw from logging */
      }
    }
  }
}

function safeJson(v: unknown): string {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

let processHooksInstalled = false;
/** Errors this module re-throws after an unhandled rejection: already reported. */
const rethrown = new WeakSet<object>();

/**
 * Reports crashes without changing how the process behaves: an unhandled
 * rejection still crashes it (Node's default), only after up to 2 s to send
 * the report; uncaught exceptions are observed with the *Monitor* event, which
 * does not stop the crash. Nothing is installed when SENTRY_DSN is unset.
 */
export function installProcessHooks(proc: NodeJS.Process = process): boolean {
  if (processHooksInstalled || !reporter.enabled) return false;
  processHooksInstalled = true;
  proc.on('uncaughtExceptionMonitor', (err, origin) => {
    if (err && typeof err === 'object' && rethrown.has(err)) return;
    reportError(err, { mechanism: origin === 'unhandledRejection' ? 'unhandledrejection' : 'uncaughtexception', handled: false, level: 'fatal' });
  });
  proc.on('unhandledRejection', (reason) => {
    reportError(reason, { mechanism: 'unhandledrejection', handled: false, level: 'fatal' });
    void reporter.flush(2000).then(() => {
      // Re-throw outside the promise chain: the same crash Node's default "throw" mode gives.
      const err = reason instanceof Error ? reason : new Error(`Unhandled rejection: ${safeJson(reason)}`);
      rethrown.add(err);
      proc.nextTick(() => {
        throw err;
      });
    });
  });
  return true;
}

/**
 * Called from main.ts once the app (and with it ConfigModule's .env) is
 * loaded: re-reads SENTRY_* and installs the process hooks when enabled.
 */
export function initMonitoring(env: NodeJS.ProcessEnv = process.env): boolean {
  setReporter(createBackendReporter(env));
  installProcessHooks();
  return reporter.enabled;
}
