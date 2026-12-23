/**
 * Pure maths behind «المؤشرات» (admin metrics dashboard): date windows, weekly
 * buckets of the north-star, funnel step definitions and conversion rates.
 * No Nest / Prisma here, so every rule is unit-tested without a database.
 */

import type { AnalyticsEventName, Market } from './event-catalogue';

const DAY_MS = 24 * 3600_000;
/** Weeks start on Saturday (the Arab-world work week): 6 = Saturday in getUTCDay(). */
export const WEEK_START_DAY = 6;
export const DEFAULT_RANGE_DAYS = 84; // 12 weeks
export const MAX_RANGE_DAYS = 400;

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const startOfUtcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/**
 * `from` / `to` as YYYY-MM-DD (inclusive days, UTC). Defaults to the last 12
 * weeks; clamped to MAX_RANGE_DAYS; a reversed range is swapped.
 * Returns [start, end) instants.
 */
export function metricsWindow(from?: string, to?: string, now = new Date()): { start: Date; end: Date; from: string; to: string } {
  const parse = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(`${s}T00:00:00Z`)) ? new Date(`${s}T00:00:00Z`) : null);
  let endDay = parse(to) ?? startOfUtcDay(now);
  let startDay = parse(from) ?? new Date(endDay.getTime() - (DEFAULT_RANGE_DAYS - 1) * DAY_MS);
  if (startDay > endDay) [startDay, endDay] = [endDay, startDay];
  if ((endDay.getTime() - startDay.getTime()) / DAY_MS + 1 > MAX_RANGE_DAYS) {
    startDay = new Date(endDay.getTime() - (MAX_RANGE_DAYS - 1) * DAY_MS);
  }
  const end = new Date(endDay.getTime() + DAY_MS);
  return { start: startDay, end, from: ymd(startDay), to: ymd(endDay) };
}

/** The Saturday (UTC) that starts the week containing `d`, as YYYY-MM-DD. */
export function weekStartOf(d: Date | string): string {
  const day = startOfUtcDay(typeof d === 'string' ? new Date(`${d.slice(0, 10)}T00:00:00Z`) : d);
  const back = (day.getUTCDay() - WEEK_START_DAY + 7) % 7;
  return ymd(new Date(day.getTime() - back * DAY_MS));
}

/** Every week start between start and end (exclusive), oldest first. */
export function weekStarts(start: Date, end: Date): string[] {
  const out: string[] = [];
  let w = new Date(`${weekStartOf(start)}T00:00:00Z`);
  while (w < end) {
    out.push(ymd(w));
    w = new Date(w.getTime() + 7 * DAY_MS);
  }
  return out;
}

export interface DailyDealRow {
  /** YYYY-MM-DD (or a Date from the driver). */
  day: string | Date;
  /** OPEN | USED | SERVICES */
  market: string;
  n: number | bigint | string;
}

export interface NorthStarWeek {
  weekStart: string;
  open: number;
  used: number;
  services: number;
  total: number;
}

const toNum = (v: unknown) => (v == null ? 0 : Number(typeof v === 'bigint' ? v : String(v)) || 0);
const dayKey = (d: string | Date) => (typeof d === 'string' ? d.slice(0, 10) : ymd(d));

/**
 * North-star: confirmed deals per week = buyers who answered «اشتريت» (BOUGHT,
 * open + used market) plus customers who answered «اتفقت» with a provider
 * they contacted (HIRED, services). Self-reported, one answer per request /
 * listing contact / job, so a week is never double-counted.
 */
export function northStarSeries(rows: DailyDealRow[], start: Date, end: Date, now = new Date()) {
  const weeks = weekStarts(start, end);
  const byWeek = new Map<string, NorthStarWeek>(weeks.map((w) => [w, { weekStart: w, open: 0, used: 0, services: 0, total: 0 }]));
  for (const r of rows) {
    const w = byWeek.get(weekStartOf(dayKey(r.day)));
    if (!w) continue;
    const n = toNum(r.n);
    if (r.market === 'OPEN') w.open += n;
    else if (r.market === 'USED') w.used += n;
    else if (r.market === 'SERVICES') w.services += n;
    else continue;
    w.total += n;
  }
  const series = weeks.map((w) => byWeek.get(w)!);
  const currentWeek = weekStartOf(now);
  // "Last full week" = the newest week in range that has ended.
  const full = series.filter((w) => w.weekStart < currentWeek);
  const last = full[full.length - 1] ?? null;
  const prev = full[full.length - 2] ?? null;
  const total = series.reduce((s, w) => s + w.total, 0);
  return {
    series,
    total,
    weeklyAverage: series.length ? Math.round((total / series.length) * 10) / 10 : 0,
    lastFullWeek: last,
    changePct: last && prev && prev.total > 0 ? Math.round(((last.total - prev.total) / prev.total) * 1000) / 10 : null,
    thisWeekSoFar: series.find((w) => w.weekStart === currentWeek) ?? null,
  };
}

// -------------------------------------------------------------------- funnels

export interface FunnelStepDef {
  key: string;
  /** Arabic label for the dashboard. */
  label: string;
  event: AnalyticsEventName;
  /** Count distinct values of this prop (e.g. requests that got ≥1 offer) instead of events. */
  distinctBy?: string;
  /** Only events whose props match (e.g. outcome BOUGHT). */
  where?: Record<string, string | string[]>;
}

export interface FunnelDef {
  /** The market the funnel belongs to, or NEEDS for the «محتاج إيه؟» entry point. */
  market: Market | 'NEEDS';
  label: string;
  steps: FunnelStepDef[];
}

/** request → offer → reveal → deal, per market (props are catalogue-checked). */
export const FUNNELS: FunnelDef[] = [
  {
    market: 'OPEN',
    label: 'السوق المفتوح (قطع الغيار)',
    steps: [
      { key: 'request', label: 'طلبات منشورة', event: 'market.request_posted' },
      { key: 'offer', label: 'طلبات وصلها عرض', event: 'market.offer_sent', distinctBy: 'requestId' },
      { key: 'reveal', label: 'طلبات كُشف فيها رقم تاجر', event: 'market.contact_revealed', distinctBy: 'requestId' },
      { key: 'deal', label: 'صفقات مؤكدة («اشتريت»)', event: 'deal.answered', distinctBy: 'refId', where: { market: 'OPEN', outcome: 'BOUGHT' } },
    ],
  },
  {
    market: 'SERVICES',
    label: 'الخدمات («اطلب فني»)',
    steps: [
      { key: 'request', label: 'طلبات فني منشورة', event: 'services.job_posted' },
      { key: 'offer', label: 'طلبات وصلها عرض', event: 'services.offer_sent', distinctBy: 'jobId' },
      { key: 'reveal', label: 'طلبات كُشف فيها رقم مقدم خدمة', event: 'services.contact_revealed', distinctBy: 'jobId' },
      { key: 'deal', label: 'تعاقدات مؤكدة («اتفقت»)', event: 'deal.answered', distinctBy: 'refId', where: { market: 'SERVICES', outcome: 'HIRED' } },
    ],
  },
  {
    market: 'USED',
    label: 'سوق المستعمل',
    steps: [
      { key: 'request', label: 'إعلانات منشورة', event: 'used.listing_posted' },
      { key: 'offer', label: 'إعلانات شوهدت', event: 'used.listing_viewed', distinctBy: 'listingId' },
      { key: 'reveal', label: 'إعلانات كُشف فيها رقم البائع', event: 'used.contact_revealed', distinctBy: 'listingId' },
      { key: 'deal', label: 'صفقات مؤكدة («اشتريت»)', event: 'deal.answered', distinctBy: 'refId', where: { market: 'USED', outcome: 'BOUGHT' } },
    ],
  },
  {
    market: 'TENDERS',
    label: 'المناقصات',
    steps: [
      { key: 'request', label: 'مناقصات منشورة', event: 'tenders.published' },
      { key: 'offer', label: 'مناقصات وصلها عرض', event: 'tenders.bid_submitted', distinctBy: 'tenderId' },
      { key: 'deal', label: 'مناقصات تمت ترسيتها', event: 'tenders.awarded', distinctBy: 'tenderId' },
    ],
  },
  {
    market: 'NEEDS',
    label: 'مدخل «محتاج إيه؟»',
    steps: [
      { key: 'opened', label: 'فتحوا المدخل', event: 'needs.opened' },
      { key: 'answered', label: 'أجابوا السؤال الأول', event: 'needs.answered', where: { step: 'KIND' } },
      { key: 'routed', label: 'اتوجّهوا لخدمة', event: 'needs.routed' },
      { key: 'parts', label: 'منهم: طلب قطعة', event: 'needs.routed', where: { destination: 'PARTS' } },
      { key: 'technician', label: 'منهم: اطلب فني', event: 'needs.routed', where: { destination: 'TECHNICIAN' } },
      { key: 'tender', label: 'منهم: مناقصة', event: 'needs.routed', where: { destination: 'TENDER' } },
      { key: 'cabin', label: 'منهم: كابينة', event: 'needs.routed', where: { destination: 'CABIN' } },
    ],
  },
  {
    market: 'STORE',
    label: 'المتجر',
    steps: [
      { key: 'view', label: 'مشاهدات منتجات', event: 'store.product_viewed' },
      { key: 'cart', label: 'إضافات إلى السلة', event: 'store.cart_added' },
      { key: 'request', label: 'طلبات مُنشأة', event: 'store.order_placed' },
      { key: 'deal', label: 'طلبات مدفوعة', event: 'store.order_paid', distinctBy: 'orderId' },
    ],
  },
];

/** Adds the conversion from the previous step and from the first step (null when undefined). */
export function withConversion(steps: Array<{ key: string; label: string; count: number }>) {
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
  return steps.map((s, i) => ({
    ...s,
    fromPrevious: i === 0 ? null : pct(s.count, steps[i - 1].count),
    fromFirst: i === 0 ? null : pct(s.count, steps[0].count),
  }));
}

// --------------------------------------------------------------- active users

export const ACTIVE_SURFACES = ['CUSTOMER_APP', 'BUSINESS_APP', 'WEB_CLIENT', 'WEB_TRADER', 'WEB_ADMIN'] as const;

export interface SurfaceRow {
  surface: string;
  users: unknown;
  signedIn: unknown;
  events: unknown;
}

/** One row per client surface (zeros for silent ones), in a stable order. */
export function activeUsersBySurface(rows: SurfaceRow[]) {
  const by = new Map(rows.map((r) => [r.surface, r]));
  return ACTIVE_SURFACES.map((surface) => {
    const r = by.get(surface);
    return { surface, users: toNum(r?.users), signedIn: toNum(r?.signedIn), events: toNum(r?.events) };
  });
}

export interface DailySurfaceRow {
  day: string | Date;
  surface: string;
  users: unknown;
}

/** Daily active users per surface over the window (every day present, zeros filled). */
export function dailyActiveSeries(rows: DailySurfaceRow[], start: Date, end: Date) {
  const days: string[] = [];
  for (let t = start.getTime(); t < end.getTime(); t += DAY_MS) days.push(ymd(new Date(t)));
  const map = new Map<string, Record<string, number>>(days.map((d) => [d, {}]));
  for (const r of rows) {
    const m = map.get(dayKey(r.day));
    if (m) m[r.surface] = toNum(r.users);
  }
  return days.map((day) => {
    const m = map.get(day)!;
    const row: Record<string, number | string> = { day };
    for (const s of ACTIVE_SURFACES) row[s] = m[s] ?? 0;
    return row;
  });
}
