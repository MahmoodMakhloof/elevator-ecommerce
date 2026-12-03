/**
 * Pure pacing / cap / quiet-hours / coalescing rules for the WhatsApp outbox.
 * Every function takes the clock (`now`) and randomness (`rand` in [0,1)) as
 * arguments so the ban-avoidance rules are unit-testable to the millisecond.
 */
import { MAX_MESSAGE_CHARS } from './format';
import { defaultQuietWindow, hourInQuietWindow, type QuietWindow } from '../common/quiet-hours';

export const TIME_ZONE = 'Africa/Cairo';
export const MIN_GAP_MS = 4_000;
export const GAP_JITTER_MS = 3_000;
export const TYPING_MS_PER_CHAR = 40;
export const TYPING_MIN_MS = 1_500;
export const TYPING_MAX_MS = 8_000;
export const TYPING_JITTER_MS = 1_500;
export const QUIET_END_JITTER_MS = 20 * 60_000;
export const PROACTIVE_TTL_MS = 24 * 3_600_000;
export const COALESCE_WINDOW_MS = 3 * 60_000;
/** A fresh notification waits this long so a burst can coalesce into it. */
export const NOTIFICATION_HOLD_MS = 60_000;
export const MAX_ATTEMPTS = 3;
export const RETRY_BASE_MS = 30_000;
export const AI_REPLIES_PER_HOUR = 20;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const unit = (r: number) => clamp(Number.isFinite(r) ? r : 0, 0, 1);

/** How long to show "typing…" before a reply of `len` characters. */
export function typingDelayMs(len: number, rand: number): number {
  return Math.round(clamp(len * TYPING_MS_PER_CHAR, TYPING_MIN_MS, TYPING_MAX_MS) + unit(rand) * TYPING_JITTER_MS);
}

/** Minimum gap between any two sends, globally. */
export function globalGapMs(rand: number): number {
  return Math.round(MIN_GAP_MS + unit(rand) * GAP_JITTER_MS);
}

export function retryBackoffMs(attempts: number): number {
  return RETRY_BASE_MS * 2 ** Math.max(0, attempts - 1);
}

// ───────────────────────── Cairo wall clock ─────────────────────────

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function cairoWall(at: Date): WallClock {
  const p: Record<string, number> = {};
  for (const part of fmt.formatToParts(at)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  return { year: p.year, month: p.month, day: p.day, hour: p.hour % 24, minute: p.minute, second: p.second };
}

function offsetMs(at: Date): number {
  const w = cairoWall(at);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** The UTC instant of a Cairo wall-clock time (handles Egypt's DST). */
function cairoToUtc(year: number, month: number, day: number, hour: number, minute = 0): Date {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  let t = naive - offsetMs(new Date(naive));
  const corrected = naive - offsetMs(new Date(t));
  if (corrected !== t) t = corrected;
  return new Date(t);
}

function addDays(w: WallClock, days: number): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(w.year, w.month - 1, w.day + days));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** Quiet per the configured window (notifications.quiet*Hour), on the Cairo clock. */
export function isQuietHours(now: Date, window: QuietWindow): boolean {
  return hourInQuietWindow(cairoWall(now).hour, window);
}

/**
 * The next time the quiet window ends (window.end hour, Cairo) plus 0-20 min:
 * today if it is still before that hour, else tomorrow. `forceTomorrow` is for
 * the daily-cap deferral, which always waits for the next day.
 */
export function nextQuietEnd(now: Date, rand: number, window: QuietWindow, forceTomorrow = false): Date {
  const w = cairoWall(now);
  const day = !forceTomorrow && w.hour < window.end ? addDays(w, 0) : addDays(w, 1);
  const base = cairoToUtc(day.year, day.month, day.day, window.end);
  return new Date(base.getTime() + Math.round(unit(rand) * QUIET_END_JITTER_MS));
}

/** Midnight Cairo of the day `now` falls on — "today" for the daily cap. */
export function startOfCairoDay(now: Date): Date {
  const w = cairoWall(now);
  return cairoToUtc(w.year, w.month, w.day, 0);
}

// ───────────────────────── send decision ─────────────────────────

export interface OutboxCandidate {
  proactive: boolean;
  createdAt: Date;
}

export interface SendContext {
  now: Date;
  sessionWorking: boolean;
  /** Earliest moment the global gap allows another send (null = never sent). */
  nextAllowedAt: Date | null;
  sentLastMinute: number;
  maxPerMinute: number;
  proactiveToday: number;
  dailyProactiveCap: number;
  notificationsEnabled: boolean;
  /** Configured quiet hours (common/quiet-hours.ts). */
  quietWindow: QuietWindow;
  rand: number;
}

export type SendDecision =
  | { action: 'send' }
  | { action: 'wait'; reason: string }
  | { action: 'defer'; until: Date; reason: string }
  | { action: 'skip'; reason: string };

export function decideSend(msg: OutboxCandidate, ctx: SendContext): SendDecision {
  const { now } = ctx;
  if (msg.proactive && now.getTime() - new Date(msg.createdAt).getTime() > PROACTIVE_TTL_MS) {
    return { action: 'skip', reason: 'expired: proactive message older than 24h' };
  }
  if (!ctx.sessionWorking) return { action: 'wait', reason: 'session not WORKING' };
  if (ctx.nextAllowedAt && now.getTime() < ctx.nextAllowedAt.getTime()) {
    return { action: 'wait', reason: 'global gap' };
  }
  if (ctx.sentLastMinute >= ctx.maxPerMinute) return { action: 'wait', reason: 'per-minute cap' };

  if (msg.proactive) {
    if (!ctx.notificationsEnabled) return { action: 'wait', reason: 'notifications paused' };
    if (isQuietHours(now, ctx.quietWindow)) {
      return { action: 'defer', until: nextQuietEnd(now, ctx.rand, ctx.quietWindow), reason: 'quiet hours' };
    }
    if (ctx.proactiveToday >= ctx.dailyProactiveCap) {
      // Tomorrow morning, when the quiet window ends. With quiet hours off
      // (start === end) there is no "morning", so use the registry default
      // rather than releasing the backlog at midnight.
      const morning = ctx.quietWindow.start === ctx.quietWindow.end ? defaultQuietWindow() : ctx.quietWindow;
      return { action: 'defer', until: nextQuietEnd(now, ctx.rand, morning, true), reason: 'daily proactive cap' };
    }
  }
  return { action: 'send' };
}

// ───────────────────────── coalescing ─────────────────────────

export function mergeBodies(a: string, b: string): string {
  return `${a}\n\n${b}`;
}

/** May a new notification be appended to this still-queued one? */
export function canCoalesce(
  existing: { createdAt: Date; body: string } | null | undefined,
  now: Date,
  newBody: string,
): boolean {
  if (!existing) return false;
  if (now.getTime() - new Date(existing.createdAt).getTime() > COALESCE_WINDOW_MS) return false;
  return mergeBodies(existing.body, newBody).length <= MAX_MESSAGE_CHARS;
}

export function overAiHourlyCap(aiRepliesLastHour: number): boolean {
  return aiRepliesLastHour >= AI_REPLIES_PER_HOUR;
}
