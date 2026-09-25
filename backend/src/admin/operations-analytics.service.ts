import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Operations analytics — the business lines the original analytics page does
 * not cover: returns, cabin orders, service requests and the project (RFQ)
 * funnel. Each has an admin page for handling individual records; this answers
 * the aggregate questions ("what share of orders come back, and why?").
 *
 * Aggregation lives in the exported pure `summarize*` functions so the maths is
 * unit-tested without a database; the service only fetches rows.
 */

export const ANALYTICS_WINDOWS = [7, 30, 90, 365] as const;
export type AnalyticsWindow = (typeof ANALYTICS_WINDOWS)[number];

export function parseWindow(raw?: string | number): AnalyticsWindow {
  const n = Number(raw);
  return (ANALYTICS_WINDOWS as readonly number[]).includes(n)
    ? (n as AnalyticsWindow)
    : 30;
}

type Num = number | string | { toString(): string } | null | undefined;
const num = (v: Num) => (v == null ? 0 : Number(v.toString()) || 0);
const round = (v: number, dp = 1) => Math.round(v * 10 ** dp) / 10 ** dp;
/** Percentage, or null when the denominator is empty (0/0 is not "0%"). */
const pct = (part: number, whole: number) => (whole > 0 ? round((part / whole) * 100) : null);

function countBy<T>(rows: T[], key: (r: T) => string | null | undefined) {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const k = key(r);
    if (k) out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

function topN(counts: Record<string, number>, n: number) {
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([label, count]) => ({ label, count }));
}

const hoursBetween = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 36e5;
const avg = (xs: number[]) => (xs.length ? round(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

/** Delta vs the previous window of the same length, or null when there is no baseline. */
export const trend = (current: number, previous: number) => ({
  current,
  previous,
  changePct: previous > 0 ? round(((current - previous) / previous) * 100) : null,
});

// ---------------------------------------------------------------- returns

export interface ReturnRow {
  orderId: string;
  status: string;
  returnType: string;
  reason: string;
  isShippingError: boolean;
  requestedAt: Date;
  completedAt: Date | null;
  refundAmount: Num;
  trader?: { companyName: string | null } | null;
  returnItems: Array<{
    quantity: number;
    orderItem: {
      item: { id: string; nameAr: string | null; name: string; category?: { nameAr: string | null; name: string } | null } | null;
    } | null;
  }>;
}

/** Free-text reasons are grouped by their normalised first 60 chars. */
const normaliseReason = (r: string) =>
  r.trim().replace(/\s+/g, " ").replace(/[.،,!؟?]+$/, "").slice(0, 60);

export function summarizeReturns(rows: ReturnRow[], deliveredOrders: number, previousCount: number) {
  const items: Record<string, number> = {};
  const categories: Record<string, number> = {};
  for (const r of rows) {
    for (const ri of r.returnItems) {
      const it = ri.orderItem?.item;
      if (!it) continue;
      const label = it.nameAr || it.name;
      items[label] = (items[label] ?? 0) + ri.quantity;
      const cat = it.category ? it.category.nameAr || it.category.name : null;
      if (cat) categories[cat] = (categories[cat] ?? 0) + ri.quantity;
    }
  }
  const resolved = rows.filter((r) => r.completedAt);
  const ordersWithReturn = new Set(rows.map((r) => r.orderId)).size;

  return {
    total: trend(rows.length, previousCount),
    /** Orders with a return ÷ delivered orders placed in the same window. */
    returnRatePct: pct(ordersWithReturn, deliveredOrders),
    deliveredOrders,
    shippingErrors: rows.filter((r) => r.isShippingError).length,
    refundedAmount: round(rows.reduce((s, r) => s + num(r.refundAmount), 0), 2),
    avgResolutionHours: avg(resolved.map((r) => hoursBetween(r.requestedAt, r.completedAt!))),
    open: rows.filter((r) => ["REQUESTED", "UNDER_REVIEW", "APPROVED", "PROCESSING"].includes(r.status)).length,
    byStatus: countBy(rows, (r) => r.status),
    byType: countBy(rows, (r) => r.returnType),
    topReasons: topN(countBy(rows, (r) => normaliseReason(r.reason)), 6),
    topItems: topN(items, 8),
    topCategories: topN(categories, 6),
    bySupplier: topN(countBy(rows, (r) => r.trader?.companyName), 6),
  };
}

// ----------------------------------------------------------------- cabins

export interface CabinDesignRow {
  status: string;
  model?: { nameAr: string | null; name: string } | null;
}
export interface CabinOrderRow {
  status: string;
  total: Num;
  createdAt: Date;
  deliveredAt: Date | null;
}

export function summarizeCabins(designs: CabinDesignRow[], orders: CabinOrderRow[], previousOrders: number) {
  const live = orders.filter((o) => o.status !== "CANCELLED");
  const revenue = live.reduce((s, o) => s + num(o.total), 0);
  const delivered = orders.filter((o) => o.deliveredAt);
  return {
    designsStarted: designs.length,
    designsSubmitted: designs.filter((d) => d.status === "SUBMITTED").length,
    /** Share of designs started in the window that became an order. */
    designToOrderPct: pct(designs.filter((d) => d.status === "SUBMITTED").length, designs.length),
    orders: trend(orders.length, previousOrders),
    cancelled: orders.length - live.length,
    revenue: round(revenue, 2),
    avgOrderValue: live.length ? round(revenue / live.length, 2) : null,
    avgDeliveryDays: avg(delivered.map((o) => hoursBetween(o.createdAt, o.deliveredAt!) / 24)),
    byStatus: countBy(orders, (o) => o.status),
    topModels: topN(countBy(designs, (d) => (d.model ? d.model.nameAr || d.model.name : "تصميم حر")), 6),
  };
}

// --------------------------------------------------------------- services

export interface ServiceRow {
  type: string;
  status: string;
  governorate: string;
  inspectionFee: Num;
  paidAt: Date | null;
  createdAt: Date;
  completedAt: Date | null;
  quote?: { total: Num; acceptedAt: Date | null; declinedAt: Date | null; declineReason: string | null } | null;
}

export function summarizeServices(rows: ServiceRow[], previousCount: number) {
  const quoted = rows.filter((r) => r.quote);
  const accepted = quoted.filter((r) => r.quote!.acceptedAt);
  const declined = quoted.filter((r) => r.quote!.declinedAt);
  const paid = rows.filter((r) => r.paidAt);

  const byType: Record<string, { requests: number; quoted: number; accepted: number; acceptedValue: number }> = {};
  for (const r of rows) {
    const t = (byType[r.type] ??= { requests: 0, quoted: 0, accepted: 0, acceptedValue: 0 });
    t.requests++;
    if (r.quote) t.quoted++;
    if (r.quote?.acceptedAt) {
      t.accepted++;
      t.acceptedValue += num(r.quote.total);
    }
  }

  return {
    total: trend(rows.length, previousCount),
    /** Paid the inspection fee ÷ all requests — drop-off at the first step. */
    paidPct: pct(paid.length, rows.length),
    inspectionFeesCollected: round(paid.reduce((s, r) => s + num(r.inspectionFee), 0), 2),
    quoted: quoted.length,
    /** Accepted ÷ quotes the customer has answered (pending quotes excluded). */
    quoteAcceptancePct: pct(accepted.length, accepted.length + declined.length),
    acceptedValue: round(accepted.reduce((s, r) => s + num(r.quote!.total), 0), 2),
    completed: rows.filter((r) => r.status === "COMPLETED").length,
    cancelled: rows.filter((r) => r.status === "CANCELLED").length,
    byStatus: countBy(rows, (r) => r.status),
    byType: Object.entries(byType).map(([type, v]) => ({ type, ...v, acceptedValue: round(v.acceptedValue, 2) })),
    topGovernorates: topN(countBy(rows, (r) => r.governorate), 8),
    declineReasons: topN(countBy(declined, (r) => (r.quote!.declineReason ? normaliseReason(r.quote!.declineReason) : null)), 5),
  };
}

// --------------------------------------------------------------- projects

export interface ProjectRow {
  status: string;
  bomConfirmedAt: Date | null;
  elevatorsCount: number;
  createdAt: Date;
  _count?: { quotes: number };
}

export function summarizeProjects(rows: ProjectRow[], previousCount: number, orderedValue: number) {
  const bom = rows.filter((r) => r.bomConfirmedAt);
  const quoted = rows.filter((r) => ["QUOTED", "ORDERED"].includes(r.status) || (r._count?.quotes ?? 0) > 0);
  const ordered = rows.filter((r) => r.status === "ORDERED");
  return {
    total: trend(rows.length, previousCount),
    /** Each step counts projects created in the window that reached it. */
    funnel: [
      { step: "created", count: rows.length },
      { step: "bomConfirmed", count: bom.length },
      { step: "quoted", count: quoted.length },
      { step: "ordered", count: ordered.length },
    ],
    winRatePct: pct(ordered.length, rows.length),
    orderedValue: round(orderedValue, 2),
    elevators: rows.reduce((s, r) => s + (r.elevatorsCount || 0), 0),
    avgHoursToBom: avg(bom.map((r) => hoursBetween(r.createdAt, r.bomConfirmedAt!))),
    byStatus: countBy(rows, (r) => r.status),
  };
}

// ---------------------------------------------------------------- service

@Injectable()
export class OperationsAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOperationsAnalytics(rawDays?: string | number) {
    const days = parseWindow(rawDays);
    const now = new Date();
    const since = new Date(now.getTime() - days * 864e5);
    const prevSince = new Date(since.getTime() - days * 864e5);
    const inWindow = { gte: since };
    const inPrev = { gte: prevSince, lt: since };

    const [
      returns, returnsPrev, deliveredOrders,
      designs, cabinOrders, cabinOrdersPrev,
      services, servicesPrev,
      projects, projectsPrev, projectOrderValue,
    ] = await Promise.all([
      this.prisma.returnRequest.findMany({
        where: { requestedAt: inWindow },
        select: {
          orderId: true, status: true, returnType: true, reason: true, isShippingError: true,
          requestedAt: true, completedAt: true, refundAmount: true,
          trader: { select: { companyName: true } },
          returnItems: {
            select: {
              quantity: true,
              orderItem: {
                select: {
                  item: {
                    select: { id: true, name: true, nameAr: true, category: { select: { name: true, nameAr: true } } },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.returnRequest.count({ where: { requestedAt: inPrev } }),
      this.prisma.order.count({ where: { createdAt: inWindow, status: "DELIVERED" } }),

      this.prisma.cabinDesign.findMany({
        where: { createdAt: inWindow },
        select: { status: true, model: { select: { name: true, nameAr: true } } },
      }),
      this.prisma.cabinOrder.findMany({
        where: { createdAt: inWindow },
        select: { status: true, total: true, createdAt: true, deliveredAt: true },
      }),
      this.prisma.cabinOrder.count({ where: { createdAt: inPrev } }),

      this.prisma.serviceRequest.findMany({
        where: { createdAt: inWindow },
        select: {
          type: true, status: true, governorate: true, inspectionFee: true,
          paidAt: true, createdAt: true, completedAt: true,
          quote: { select: { total: true, acceptedAt: true, declinedAt: true, declineReason: true } },
        },
      }),
      this.prisma.serviceRequest.count({ where: { createdAt: inPrev } }),

      this.prisma.project.findMany({
        where: { createdAt: inWindow },
        select: {
          status: true, bomConfirmedAt: true, elevatorsCount: true, createdAt: true,
          _count: { select: { quotes: true } },
        },
      }),
      this.prisma.project.count({ where: { createdAt: inPrev } }),
      this.prisma.projectOrder.aggregate({
        where: { project: { createdAt: inWindow }, status: { not: "CANCELLED" } },
        _sum: { total: true },
      }),
    ]);

    return {
      window: { days, since: since.toISOString(), until: now.toISOString() },
      returns: summarizeReturns(returns as ReturnRow[], deliveredOrders, returnsPrev),
      cabins: summarizeCabins(designs, cabinOrders, cabinOrdersPrev),
      services: summarizeServices(services, servicesPrev),
      projects: summarizeProjects(projects, projectsPrev, num(projectOrderValue._sum.total)),
    };
  }
}
