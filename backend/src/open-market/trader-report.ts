/**
 * Trader performance report (growth item 6): the monthly numbers a trader sees
 * on the market page and receives at the start of each month. Pure: no
 * Nest/Prisma imports, so every metric is unit-tested with fixtures.
 *
 * Definitions (docs/OPEN_MARKET.md «تقرير أداء التاجر»). The period is a
 * calendar month in the trader's country time zone, [start, end).
 *  - received  dispatch rows created for the trader in the period (every way a
 *              request reached him: category match, widening, backfill, admin invite).
 *  - seen      of those, the ones he opened (seenAt) or answered (an offer implies he saw it).
 *  - replied   of those, the ones he sent an offer on (whenever he sent it; a decline is
 *              NOT a reply). One offer per request per trader (unique in the schema).
 *  - declined  of those, «غير متوفر» without an offer.
 *  - chosen    of those, the ones where the customer revealed his contact on his offer.
 *  - responseMinutes  MEDIAN of (offer.createdAt − dispatch.createdAt) over the replied
 *              ones, in whole minutes (average of the two middle values, rounded).
 *  - missed    received, no offer, not declined, not hidden by moderation, and the request
 *              is over (not OPEN, or past expiresAt): requests he let pass. Newest first, capped by a setting.
 *  - rank      among peers (see rankAmong): active traders of his country who share his
 *              primary category and received at least one request in the period.
 */

export type MonthOffset = 0 | -1;

export interface MonthWindow {
  /** First instant of the month in the zone (UTC Date). */
  start: Date;
  /** First instant of the next month (exclusive). */
  end: Date;
  /** YYYY-MM of the month in the zone. */
  key: string;
}

interface LocalParts {
  y: number;
  m: number; // 1..12
  d: number;
  h: number;
}

function localParts(timezone: string | null | undefined, at: Date): LocalParts {
  try {
    const f = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'UTC',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      hourCycle: 'h23',
    });
    const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
    return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour) % 24 };
  } catch {
    return { y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate(), h: at.getUTCHours() };
  }
}

/** Minutes the zone is ahead of UTC at `at` (Cairo summer = +180). */
export function zoneOffsetMinutes(timezone: string | null | undefined, at: Date): number {
  try {
    const f = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'UTC',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hourCycle: 'h23',
    });
    const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
    const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour) % 24, Number(p.minute), Number(p.second));
    return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60_000);
  } catch {
    return 0;
  }
}

/** The UTC instant of local midnight on the 1st of (year, month 1..12) in the zone. */
function localMonthStart(timezone: string | null | undefined, year: number, month: number): Date {
  const guess = Date.UTC(year, month - 1, 1);
  let t = guess - zoneOffsetMinutes(timezone, new Date(guess)) * 60_000;
  // A DST change between the guess and the real instant: correct once more.
  t = guess - zoneOffsetMinutes(timezone, new Date(t)) * 60_000;
  return new Date(t);
}

/** This month (0) or last month (-1) in the zone, as [start, end). */
export function monthWindow(timezone: string | null | undefined, now: Date, offset: MonthOffset = 0): MonthWindow {
  const { y, m } = localParts(timezone, now);
  let year = y;
  let month = m + offset;
  if (month < 1) {
    month += 12;
    year -= 1;
  }
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return {
    start: localMonthStart(timezone, year, month),
    end: localMonthStart(timezone, nextYear, nextMonth),
    key: `${year}-${String(month).padStart(2, '0')}`,
  };
}

/** One request that reached the trader in the period. */
export interface DispatchFact {
  requestId: string;
  reference: string;
  title: string;
  dispatchedAt: Date;
  seenAt: Date | null;
  declinedAt: Date | null;
  /** createdAt of the trader's offer on this request, or null. */
  offerAt: Date | null;
  /** The customer revealed the trader's contact on that offer. */
  revealed: boolean;
  requestStatus: string;
  requestExpiresAt: Date;
  /** Hidden by moderation: never counted as missed. */
  requestHidden?: boolean;
}

export interface MissedRequest {
  requestId: string;
  reference: string;
  title: string;
  dispatchedAt: string;
  status: string;
}

export interface TraderMonthSummary {
  received: number;
  seen: number;
  replied: number;
  declined: number;
  chosen: number;
  /** Median minutes from dispatch to offer; null with no reply. */
  responseMinutes: number | null;
  /** % of received answered with an offer; null with nothing received. */
  replyRate: number | null;
  /** How many requests were missed in total (the list below is capped). */
  missedCount: number;
  missed: MissedRequest[];
}

/** Median of numbers (average of the two middle values), null for none. */
export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function percentOf(part: number, whole: number): number | null {
  if (!whole) return null;
  return Math.round((part / whole) * 1000) / 10;
}

export function summarizeTraderMonth(facts: DispatchFact[], now: Date, missedLimit: number): TraderMonthSummary {
  let seen = 0;
  let replied = 0;
  let declined = 0;
  let chosen = 0;
  const minutes: number[] = [];
  const missed: DispatchFact[] = [];
  for (const f of facts) {
    if (f.seenAt || f.offerAt) seen += 1;
    if (f.offerAt) {
      replied += 1;
      minutes.push(Math.max(0, f.offerAt.getTime() - f.dispatchedAt.getTime()) / 60_000);
      if (f.revealed) chosen += 1;
    } else if (f.declinedAt) {
      declined += 1;
    } else if (!f.requestHidden && (f.requestStatus !== 'OPEN' || f.requestExpiresAt.getTime() <= now.getTime())) {
      missed.push(f);
    }
  }
  const med = median(minutes);
  missed.sort((a, b) => b.dispatchedAt.getTime() - a.dispatchedAt.getTime());
  const limit = Math.max(0, Math.floor(missedLimit));
  return {
    received: facts.length,
    seen,
    replied,
    declined,
    chosen,
    responseMinutes: med == null ? null : Math.round(med),
    replyRate: percentOf(replied, facts.length),
    missedCount: missed.length,
    missed: missed.slice(0, limit).map((f) => ({
      requestId: f.requestId,
      reference: f.reference,
      title: f.title,
      dispatchedAt: f.dispatchedAt.toISOString(),
      status: f.requestStatus === 'OPEN' ? 'EXPIRED' : f.requestStatus,
    })),
  };
}

export interface PeerScore {
  traderId: string;
  received: number;
  replied: number;
}

export interface TraderRank {
  /** 1 = best. Traders with the same score share a rank. */
  rank: number;
  /** Peers ranked, the trader included. */
  of: number;
}

/**
 * Rank among peers by requests replied to (more is better), then by reply rate
 * (replied / received). rank = 1 + peers strictly better. The trader is always
 * counted, even with no request in the period. null with no peers to compare.
 */
export function rankAmong(peers: PeerScore[], me: PeerScore): TraderRank | null {
  const others = peers.filter((p) => p.traderId !== me.traderId);
  if (!others.length) return null;
  const rate = (p: PeerScore) => (p.received ? p.replied / p.received : 0);
  const better = others.filter((p) => p.replied > me.replied || (p.replied === me.replied && rate(p) > rate(me))).length;
  return { rank: better + 1, of: others.length + 1 };
}

export interface MonthlySendSettings {
  enabled: boolean;
  /** Day of the month (local) from which last month's summary goes out. */
  day: number;
  /** Local hour from which it goes out. */
  hour: number;
}

/**
 * Is it time to send last month's summary in this zone? From `day` at `hour`
 * (local) to the end of the month; the per-trader marker keeps it to once.
 */
export function monthlySummaryDue(timezone: string | null | undefined, now: Date, s: MonthlySendSettings): boolean {
  if (!s.enabled) return false;
  const { d, h } = localParts(timezone, now);
  return d > s.day || (d === s.day && h >= s.hour);
}

/** Enough activity last month to be worth a message. */
export function worthSending(summary: Pick<TraderMonthSummary, 'received'>, minReceived: number): boolean {
  return summary.received >= Math.max(1, Math.floor(minReceived));
}
