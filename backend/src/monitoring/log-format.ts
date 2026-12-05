import { scrubString, scrubValue } from './sentry-lite';

/**
 * Log lines without PII (docs/MONITORING.md «Logs»). Every message the Nest
 * logger prints goes through scrubLogMessage: phones, e-mails, bearer/JWT/push
 * tokens and secret query parameters become placeholders (same rules as the
 * error reports, sentry-lite.ts). Long digit runs that look like phone numbers
 * are masked too, so an 8+ digit reference may show as [phone]; use UUIDs or
 * the PR-/SJ- references in log text.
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

/** A message with PII scrubbed; objects stay objects (Nest pretty-prints them). */
export function scrubLogMessage(message: unknown): unknown {
  if (typeof message === 'string') return scrubString(message, 8000);
  if (message instanceof Error) return Object.assign(new Error(scrubString(message.message || '', 8000)), { name: message.name, stack: message.stack ? scrubString(message.stack, 8000) : undefined });
  if (message && typeof message === 'object') return scrubValue(message);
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
