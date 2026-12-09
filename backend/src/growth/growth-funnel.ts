/**
 * Concierge KPIs (concierge item 5): the funnel contact → request → first valid offer → confirmed deal,
 * confirmed-deal value, Montra's margin from manual work, and trader replies by link vs app.
 * Pure functions (no Nest/Prisma), like growth-kpis.ts; the service reads bounded fact rows.
 *
 * Conventions (docs/ANALYTICS.md):
 *  - Everything is a cohort of the requests POSTED in the window: a deal counts for the request's day.
 *  - "valid offer" = not hidden by moderation and not withdrawn.
 *  - "fast" = the first valid offer came within `firstOfferMinutes` of posting. Like the headline KPI,
 *    a request younger than that window without a fast offer is "pending" and kept out of the percentage.
 *  - Money is never added across currencies: every sum is a list of { currency, amount }.
 */
import { MINUTE_MS, pct } from './growth-kpis';

export interface FunnelFact {
  channel: string;
  regionId: string | null;
  createdAt: Date;
  /** Earliest valid offer, null when none. */
  firstValidAt: Date | null;
  /** A BOUGHT deal exists for the request. */
  bought: boolean;
  /** Deal value (sell price on Montra deals, the customer's stated amount otherwise); null when not given. */
  dealAmount: number | null;
  dealCurrency: string | null;
  /** Montra's margin (concierge deals only). */
  dealMargin: number | null;
  /** MarketDeal.source: CONCIERGE for a Montra-branded offer the customer chose. */
  dealSource: string | null;
}

export interface MoneyLine { currency: string; amount: number }

export interface FunnelRow {
  key: string;
  /** People who first wrote to Montra (WhatsApp chats); null where the stage cannot be measured. */
  contacts: number | null;
  requests: number;
  withOffer: number;
  withOfferPct: number | null;
  /** Fast first offer: hit / settled. */
  fastFirst: number;
  fastFirstSettled: number;
  fastFirstPct: number | null;
  bought: number;
  boughtPct: number | null;
}

export interface FunnelSummary {
  firstOfferMinutes: number;
  total: FunnelRow;
  byChannel: FunnelRow[];
  byRegion: FunnelRow[];
  deals: {
    count: number;
    withAmount: number;
    value: MoneyLine[];
    average: MoneyLine[];
    conciergeCount: number;
    conciergeValue: MoneyLine[];
    margin: MoneyLine[];
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function addMoney(map: Map<string, number>, currency: string | null, amount: number | null) {
  if (!currency || amount === null || !Number.isFinite(amount)) return;
  map.set(currency, (map.get(currency) ?? 0) + amount);
}
const lines = (map: Map<string, number>): MoneyLine[] =>
  [...map.entries()].map(([currency, amount]) => ({ currency, amount: round2(amount) })).sort((a, b) => a.currency.localeCompare(b.currency));

function row(key: string, facts: FunnelFact[], now: Date, firstOfferMinutes: number): FunnelRow {
  const windowMs = firstOfferMinutes * MINUTE_MS;
  let withOffer = 0, fast = 0, settled = 0, bought = 0;
  for (const f of facts) {
    const hit = !!f.firstValidAt && f.firstValidAt.getTime() - f.createdAt.getTime() <= windowMs;
    const old = f.createdAt.getTime() + windowMs <= now.getTime();
    if (f.firstValidAt) withOffer += 1;
    if (hit) fast += 1;
    if (hit || old) settled += 1;
    if (f.bought) bought += 1;
  }
  return {
    key, contacts: null, requests: facts.length,
    withOffer, withOfferPct: pct(withOffer, facts.length),
    fastFirst: fast, fastFirstSettled: settled, fastFirstPct: pct(fast, settled),
    bought, boughtPct: pct(bought, facts.length),
  };
}

function group(facts: FunnelFact[], keyOf: (f: FunnelFact) => string): Map<string, FunnelFact[]> {
  const m = new Map<string, FunnelFact[]>();
  for (const f of facts) {
    const k = keyOf(f);
    (m.get(k) ?? m.set(k, []).get(k)!).push(f);
  }
  return m;
}

export function summarizeFunnel(
  facts: FunnelFact[],
  opts: { now: Date; firstOfferMinutes: number; channelOrder: readonly string[] },
): FunnelSummary {
  const { now, firstOfferMinutes } = opts;
  const byCh = group(facts, (f) => f.channel);
  const byChannel = [...opts.channelOrder, ...[...byCh.keys()].filter((k) => !opts.channelOrder.includes(k))]
    .filter((k) => byCh.has(k))
    .map((k) => row(k, byCh.get(k)!, now, firstOfferMinutes));
  const byReg = group(facts, (f) => f.regionId ?? '');
  const byRegion = [...byReg.entries()]
    .map(([k, v]) => row(k, v, now, firstOfferMinutes))
    .sort((a, b) => b.requests - a.requests);

  const value = new Map<string, number>();
  const cValue = new Map<string, number>();
  const margin = new Map<string, number>();
  const count = new Map<string, number>();
  let deals = 0, withAmount = 0, concierge = 0;
  for (const f of facts) {
    if (!f.bought) continue;
    deals += 1;
    const isConcierge = f.dealSource === 'CONCIERGE';
    if (isConcierge) concierge += 1;
    if (f.dealCurrency && f.dealAmount !== null) {
      withAmount += 1;
      addMoney(value, f.dealCurrency, f.dealAmount);
      count.set(f.dealCurrency, (count.get(f.dealCurrency) ?? 0) + 1);
      if (isConcierge) addMoney(cValue, f.dealCurrency, f.dealAmount);
    }
    if (isConcierge) addMoney(margin, f.dealCurrency, f.dealMargin);
  }
  const average = lines(value).map((l) => ({ currency: l.currency, amount: round2(l.amount / (count.get(l.currency) || 1)) }));
  return {
    firstOfferMinutes,
    total: row('ALL', facts, now, firstOfferMinutes),
    byChannel,
    byRegion,
    deals: { count: deals, withAmount, value: lines(value), average, conciergeCount: concierge, conciergeValue: lines(cValue), margin: lines(margin) },
  };
}

// ── Trader replies: signed link vs the app ───────────────────────────────────

export interface ReplyVia { via: 'LINK' | 'APP'; replies: number; traders: number; avgSecs: number | null }

export interface ReplyChannelSummary {
  link: { replies: number; traders: number; avgReplyMinutes: number | null };
  app: { replies: number; traders: number; avgReplyMinutes: number | null };
  linkSharePct: number | null;
}

export function summarizeReplyChannels(rows: ReplyVia[]): ReplyChannelSummary {
  const one = (via: 'LINK' | 'APP') => {
    const r = rows.find((x) => x.via === via);
    return {
      replies: r?.replies ?? 0,
      traders: r?.traders ?? 0,
      avgReplyMinutes: r && r.avgSecs !== null ? Math.round((r.avgSecs / 60) * 10) / 10 : null,
    };
  };
  const link = one('LINK');
  const app = one('APP');
  return { link, app, linkSharePct: pct(link.replies, link.replies + app.replies) };
}
