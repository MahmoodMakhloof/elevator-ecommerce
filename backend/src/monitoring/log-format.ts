import { scrubString, scrubValue } from './sentry-lite';

/**
 * Log lines without PII (docs/MONITORING.md «Logs»). Every message the Nest
 * logger prints goes through scrubLogMessage: phones, e-mails, bearer/JWT/push
 * tokens and secret query parameters become placeholders (same rules as the
 * error reports, sentry-lite.ts). Long digit runs that look like phone numbers
 * are masked too, so a bare 8+ digit reference may show as [phone]; upload
 * keys (uploads/…, private-uploads/…) and UUIDs are left intact.
 *
 * LOG_FORMAT=json (default when NODE_ENV=production) prints one JSON object per
 * line, for a log collector; LOG_FORMAT=pretty keeps Nest's coloured lines.
 */

export type LogFormat = 'json' | 'pretty';

export function logFormat(env: NodeJS.ProcessEnv = process.env): LogFormat {
  const v = (env.LOG_FORMAT ?? '').trim().toLowerCase();
  if (v === 'json' || v === 'pretty') return v;
  return (env.NODE_ENV ?? '').trim() === 'production' ? 'json' : 'pretty';
}

/** UUIDs: ids in log text; an all-digit segment must not read as a phone. */
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
/** Server-generated storage keys (uploads/<timestamp>-<random>.jpg, private-uploads/…), without any query string. */
const UPLOAD_KEY = /\b(?:private-)?uploads\/[^\s"'?#&),;]+/g;
const SLOT = /\u0000(\d+)\u0000/g;

/**
 * Upload keys and UUIDs set aside before scrubbing, put back after: their
 * digit runs are not phone numbers (the shared sentry-lite core, copied into
 * the web and mobile apps, is left unchanged).
 */
class Keeper {
  private readonly kept: string[] = [];
  protect(s: string): string {
    return s.replace(UPLOAD_KEY, (m) => this.slot(m)).replace(UUID, (m) => this.slot(m));
  }
  restore(s: string): string {
    return this.kept.length ? s.replace(SLOT, (m, i: string) => this.kept[Number(i)] ?? m) : s;
  }
  protectDeep(v: unknown, depth = 0): unknown {
    if (typeof v === 'string') return this.protect(v);
    if (!v || typeof v !== 'object' || depth > 6 || v instanceof Error || v instanceof Date) return v;
    if (Array.isArray(v)) return v.map((x) => this.protectDeep(x, depth + 1));
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[k] = this.protectDeep(x, depth + 1);
    return out;
  }
  restoreDeep(v: unknown, depth = 0): unknown {
    if (typeof v === 'string') return this.restore(v);
    if (!v || typeof v !== 'object' || depth > 8) return v;
    if (Array.isArray(v)) return v.map((x) => this.restoreDeep(x, depth + 1));
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[k] = this.restoreDeep(x, depth + 1);
    return out;
  }
  private slot(m: string): string {
    return `\u0000${this.kept.push(m) - 1}\u0000`;
  }
}

function scrubLogString(s: string): string {
  const k = new Keeper();
  return k.restore(scrubString(k.protect(s), 8000));
}

/** A message with PII scrubbed; objects stay objects (Nest pretty-prints them). */
export function scrubLogMessage(message: unknown): unknown {
  if (typeof message === 'string') return scrubLogString(message);
  if (message instanceof Error) return Object.assign(new Error(scrubLogString(message.message || '')), { name: message.name, stack: message.stack ? scrubLogString(message.stack) : undefined });
  if (message && typeof message === 'object') {
    const k = new Keeper();
    return k.restoreDeep(scrubValue(k.protectDeep(message)));
  }
  return message;
}

export interface JsonLogLine {
  time: string;
  level: string;
  context?: string;
  msg: string;
  pid: number;
  stack?: string;
}

/** One JSON log line (already scrubbed input), newline-terminated. */
export function formatJsonLine(input: { level: string; context?: string; message: unknown; stack?: string; now?: Date; pid?: number }): string {
  const msg =
    typeof input.message === 'string'
      ? input.message
      : input.message instanceof Error
        ? `${input.message.name}: ${input.message.message}`
        : safeJson(input.message);
  const line: JsonLogLine = { time: (input.now ?? new Date()).toISOString(), level: input.level, msg, pid: input.pid ?? process.pid };
  if (input.context) line.context = input.context;
  if (input.stack) line.stack = input.stack;
  return `${JSON.stringify(line)}\n`;
}

function safeJson(v: unknown): string {
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return String(v);
  }
}
