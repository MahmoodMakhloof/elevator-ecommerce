import {
  typingDelayMs,
  globalGapMs,
  isQuietHours,
  nextQuietEnd,
  startOfCairoDay,
  retryBackoffMs,
  decideSend,
  canCoalesce,
  mergeBodies,
  overAiHourlyCap,
  SendContext,
  PROACTIVE_TTL_MS,
  COALESCE_WINDOW_MS,
} from './scheduling';
import { defaultQuietWindow } from '../common/quiet-hours';

const at = (iso: string) => new Date(iso);
const W = defaultQuietWindow(); // 22 -> 8

describe('typingDelayMs', () => {
  it('is 40ms per char, clamped to [1.5s, 8s], plus 0–1.5s jitter', () => {
    expect(typingDelayMs(10, 0)).toBe(1500); // 400ms → clamped up
    expect(typingDelayMs(100, 0)).toBe(4000);
    expect(typingDelayMs(1000, 0)).toBe(8000); // 40s → clamped down
    expect(typingDelayMs(100, 1)).toBe(5500);
    expect(typingDelayMs(100, 0.5)).toBe(4750);
  });
});

describe('globalGapMs', () => {
  it('is at least 4s plus up to 3s jitter', () => {
    expect(globalGapMs(0)).toBe(4000);
    expect(globalGapMs(1)).toBe(7000);
    expect(globalGapMs(0.5)).toBe(5500);
  });
});

describe('quiet hours (Africa/Cairo)', () => {
  // Egypt runs UTC+3 in September (DST) and UTC+2 in January.
  it('is quiet from 22:00 to 08:00 Cairo time (registry default)', () => {
    expect(isQuietHours(at('2026-09-22T20:30:00Z'), W)).toBe(true); // 23:30
    expect(isQuietHours(at('2026-09-22T18:59:00Z'), W)).toBe(false); // 21:59
    expect(isQuietHours(at('2026-09-22T19:00:00Z'), W)).toBe(true); // 22:00
    expect(isQuietHours(at('2026-09-22T04:59:00Z'), W)).toBe(true); // 07:59
    expect(isQuietHours(at('2026-09-22T05:00:00Z'), W)).toBe(false); // 08:00
    expect(isQuietHours(at('2026-09-22T12:00:00Z'), W)).toBe(false); // 15:00
  });

  it('follows the winter offset too', () => {
    expect(isQuietHours(at('2026-01-15T20:00:00Z'), W)).toBe(true); // 22:00
    expect(isQuietHours(at('2026-01-15T19:59:00Z'), W)).toBe(false); // 21:59
    expect(isQuietHours(at('2026-01-16T06:00:00Z'), W)).toBe(false); // 08:00
  });

  it('defers late-evening sends to 08:00 next day plus 0–20 min', () => {
    expect(nextQuietEnd(at('2026-09-22T20:30:00Z'), 0, W).toISOString()).toBe('2026-09-23T05:00:00.000Z');
    expect(nextQuietEnd(at('2026-09-22T20:30:00Z'), 1, W).toISOString()).toBe('2026-09-23T05:20:00.000Z');
  });

  it('defers early-morning sends to 08:00 the same day', () => {
    expect(nextQuietEnd(at('2026-09-22T02:00:00Z'), 0.5, W).toISOString()).toBe('2026-09-22T05:10:00.000Z');
  });

  it('handles month rollover and the winter offset', () => {
    expect(nextQuietEnd(at('2026-01-31T21:30:00Z'), 0, W).toISOString()).toBe('2026-02-01T06:00:00.000Z');
  });

  it('computes the start of the Cairo day', () => {
    expect(startOfCairoDay(at('2026-09-22T12:00:00Z')).toISOString()).toBe('2026-09-21T21:00:00.000Z');
    expect(startOfCairoDay(at('2026-09-22T22:00:00Z')).toISOString()).toBe('2026-09-22T21:00:00.000Z');
    expect(startOfCairoDay(at('2026-01-15T12:00:00Z')).toISOString()).toBe('2026-01-14T22:00:00.000Z');
  });
});

describe('retryBackoffMs', () => {
  it('grows exponentially from 30s', () => {
    expect(retryBackoffMs(1)).toBe(30_000);
    expect(retryBackoffMs(2)).toBe(60_000);
    expect(retryBackoffMs(3)).toBe(120_000);
  });
});

describe('quiet window settings', () => {
  it('honours a custom window (23 -> 8) and a disabled one', () => {
    const late = { start: 23, end: 8 };
    expect(isQuietHours(at('2026-09-22T19:30:00Z'), late)).toBe(false); // 22:30
    expect(isQuietHours(at('2026-09-22T20:30:00Z'), late)).toBe(true); // 23:30
    expect(isQuietHours(at('2026-09-22T20:30:00Z'), { start: 5, end: 5 })).toBe(false);
  });

  it('defers to the configured end hour', () => {
    expect(nextQuietEnd(at('2026-09-22T20:30:00Z'), 0, { start: 22, end: 9 }).toISOString()).toBe('2026-09-23T06:00:00.000Z');
  });
});

describe('decideSend', () => {
  const now = at('2026-09-22T12:00:00Z'); // 15:00 Cairo
  const ctx = (over: Partial<SendContext> = {}): SendContext => ({
    now,
    sessionWorking: true,
    nextAllowedAt: null,
    sentLastMinute: 0,
    maxPerMinute: 8,
    proactiveToday: 0,
    dailyProactiveCap: 150,
    notificationsEnabled: true,
    quietWindow: W,
    rand: 0,
    ...over,
  });
  const reply = { proactive: false, createdAt: now };
  const notif = { proactive: true, createdAt: now };

  it('sends a reply when everything is clear', () => {
    expect(decideSend(reply, ctx())).toEqual({ action: 'send' });
  });

  it('waits while the session is not WORKING', () => {
    expect(decideSend(reply, ctx({ sessionWorking: false }))).toMatchObject({ action: 'wait' });
  });

  it('waits for the global gap between sends', () => {
    expect(decideSend(reply, ctx({ nextAllowedAt: new Date(now.getTime() + 1000) }))).toMatchObject({
      action: 'wait',
    });
    expect(decideSend(reply, ctx({ nextAllowedAt: new Date(now.getTime() - 1) }))).toEqual({ action: 'send' });
  });

  it('waits once the per-minute cap is reached', () => {
    expect(decideSend(reply, ctx({ sentLastMinute: 8 }))).toMatchObject({ action: 'wait' });
    expect(decideSend(reply, ctx({ sentLastMinute: 7 }))).toEqual({ action: 'send' });
  });

  it('always sends replies in quiet hours', () => {
    const night = at('2026-09-22T21:00:00Z'); // 00:00 Cairo
    expect(decideSend({ proactive: false, createdAt: night }, ctx({ now: night }))).toEqual({ action: 'send' });
  });

  it('defers proactive notifications in quiet hours to 08:00 + jitter', () => {
    const night = at('2026-09-22T21:00:00Z');
    const d = decideSend({ proactive: true, createdAt: night }, ctx({ now: night, rand: 0 }));
    expect(d).toMatchObject({ action: 'defer' });
    expect((d as any).until.toISOString()).toBe('2026-09-23T05:00:00.000Z');
  });

  it('with quiet hours off, the daily-cap deferral still waits for the default morning, not midnight', () => {
    const d = decideSend(notif, ctx({ proactiveToday: 150, quietWindow: { start: 0, end: 0 } }));
    expect(d).toMatchObject({ action: 'defer' });
    expect((d as any).until.toISOString()).toBe('2026-09-23T05:00:00.000Z');
  });

  it('defers proactive notifications past the daily cap to tomorrow morning', () => {
    const d = decideSend(notif, ctx({ proactiveToday: 150 }));
    expect(d).toMatchObject({ action: 'defer' });
    expect((d as any).until.toISOString()).toBe('2026-09-23T05:00:00.000Z');
  });

  it('does not apply the daily cap to replies', () => {
    expect(decideSend(reply, ctx({ proactiveToday: 999 }))).toEqual({ action: 'send' });
  });

  it('holds proactive notifications while notifications are paused', () => {
    expect(decideSend(notif, ctx({ notificationsEnabled: false }))).toMatchObject({ action: 'wait' });
    expect(decideSend(reply, ctx({ notificationsEnabled: false }))).toEqual({ action: 'send' });
  });

  it('expires proactive messages older than 24h, even when the session is down', () => {
    const old = { proactive: true, createdAt: new Date(now.getTime() - PROACTIVE_TTL_MS - 1) };
    expect(decideSend(old, ctx({ sessionWorking: false }))).toMatchObject({ action: 'skip' });
  });

  it('never expires replies', () => {
    const old = { proactive: false, createdAt: new Date(now.getTime() - 3 * PROACTIVE_TTL_MS) };
    expect(decideSend(old, ctx())).toEqual({ action: 'send' });
  });
});

describe('coalescing', () => {
  const now = at('2026-09-22T12:00:00Z');

  it('merges into a queued notification created within the 3-minute window', () => {
    const existing = { createdAt: new Date(now.getTime() - COALESCE_WINDOW_MS + 1000), body: 'a' };
    expect(canCoalesce(existing, now, 'b')).toBe(true);
  });

  it('does not merge outside the window', () => {
    const existing = { createdAt: new Date(now.getTime() - COALESCE_WINDOW_MS - 1), body: 'a' };
    expect(canCoalesce(existing, now, 'b')).toBe(false);
  });

  it('does not merge when there is nothing queued', () => {
    expect(canCoalesce(null, now, 'b')).toBe(false);
  });

  it('does not merge when the result would exceed the message cap', () => {
    const existing = { createdAt: now, body: 'x'.repeat(3000) };
    expect(canCoalesce(existing, now, 'y'.repeat(600))).toBe(false);
  });

  it('joins bodies with a blank line', () => {
    expect(mergeBodies('a', 'b')).toBe('a\n\nb');
  });
});

describe('overAiHourlyCap', () => {
  it('allows up to 20 AI replies per chat per hour', () => {
    expect(overAiHourlyCap(19)).toBe(false);
    expect(overAiHourlyCap(20)).toBe(true);
  });
});
