import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Admin operations inbox: every queue an admin has to clear, with how many
 * rows are waiting and how long the oldest one has been waiting. The home
 * page «تحتاج إجراء» box renders this; labels and links live in the admin app
 * (frontend-admin/lib/dashboard/needs-action.ts) and are listed in
 * docs/OPS_INBOX.md.
 */

export type OpsInboxGroup = "receipts" | "verification" | "reports" | "content" | "fulfilment" | "disputes" | "money" | "growth" | "other";

export interface OpsInboxItem {
  key: string;
  group: OpsInboxGroup;
  count: number;
  /** When the oldest waiting row was created (null when the queue is clear). */
  oldestAt: Date | null;
  /** Whole hours the oldest row has been waiting (null when the queue is clear). */
  oldestAgeHours: number | null;
}

/** A source = a Prisma model, the filter that means "waiting for an admin", and the timestamp to age it by. */
export interface OpsInboxSource {
  key: string;
  group: OpsInboxGroup;
  model: string;
  where: Record<string, unknown>;
  ageField: string;
}

export const OPS_INBOX_SOURCES: readonly OpsInboxSource[] = [
  // Receipts (the five receipt pages + service-visit fees).
  { key: "orderDeposits", group: "receipts", model: "order", ageField: "paymentReceiptAt",
    where: { depositStatus: "RECEIPT_SUBMITTED", status: { notIn: ["CANCELLED", "DELIVERED"] } } },
  { key: "cabinDeposits", group: "receipts", model: "cabinOrder", ageField: "depositReceiptAt",
    where: { depositStatus: "RECEIPT_SUBMITTED" } },
  { key: "commissionPayments", group: "receipts", model: "commissionPayment", ageField: "createdAt",
    where: { status: "PENDING_REVIEW", method: "BANK_TRANSFER" } },
  { key: "tenderPayments", group: "receipts", model: "tenderPayment", ageField: "createdAt",
    where: { status: "RECEIPT_SUBMITTED" } },
  { key: "providerSubscriptions", group: "receipts", model: "providerSubscription", ageField: "createdAt",
    where: { status: "RECEIPT_SUBMITTED" } },
  { key: "serviceRequests", group: "receipts", model: "serviceRequest", ageField: "updatedAt",
    where: { OR: [{ status: "RECEIPT_SUBMITTED" }, { status: "ACCEPTED", depositStatus: "RECEIPT_SUBMITTED" }] } },
  { key: "walletTopups", group: "receipts", model: "walletTopup", ageField: "updatedAt",
    where: { status: "RECEIPT_SUBMITTED" } },
  { key: "marketSubscriptions", group: "receipts", model: "marketSubscription", ageField: "updatedAt",
    where: { status: "RECEIPT_SUBMITTED" } },
  // Stage 2 money paths: «المورّد يدفع لمونترا». Featured-placement receipts had no queue until now.
  { key: "marketFeatured", group: "receipts", model: "marketFeaturedPlacement", ageField: "updatedAt",
    where: { status: "RECEIPT_SUBMITTED" } },
  // Chat invoices and instant-job payments have their own review screens (and their own rows below).
  { key: "platformCharges", group: "receipts", model: "platformCharge", ageField: "updatedAt",
    where: { status: "RECEIPT_SUBMITTED", kind: { notIn: ["MARKET_INVOICE", "JOB_PAYMENT"] } } },
  { key: "marketPayments", group: "receipts", model: "marketInvoice", ageField: "updatedAt",
    where: { status: "AWAITING_CONFIRMATION" } },
  { key: "jobPayments", group: "receipts", model: "platformCharge", ageField: "updatedAt",
    where: { status: "RECEIPT_SUBMITTED", kind: "JOB_PAYMENT" } },
  // Money an admin must release by hand (never automated).
  { key: "walletWithdrawals", group: "money", model: "walletWithdrawal", ageField: "createdAt", where: { status: "PENDING" } },
  { key: "walletAdjustments", group: "money", model: "walletAdjustmentRequest", ageField: "createdAt", where: { status: "PENDING" } },
  { key: "financialDispositions", group: "money", model: "financialDisposition", ageField: "openedAt",
    where: { status: "AWAITING_REVIEW" } },
  // Growth programmes: rewards held for a human (docs/REFERRAL.md, docs/DEAL_REWARD.md) and the pilot waitlist.
  { key: "referralReview", group: "growth", model: "referral", ageField: "createdAt", where: { status: { in: ["FLAGGED", "HELD"] } } },
  { key: "dealRewards", group: "growth", model: "dealConfirmReward", ageField: "createdAt", where: { status: { in: ["HELD", "CAPPED"] } } },
  { key: "dealRewardDisputes", group: "growth", model: "dealConfirmReward", ageField: "disputedAt",
    where: { disputedAt: { not: null }, reviewedAt: null } },
  // Requests nobody answered: a find-a-supplier task is open (docs/OPEN_MARKET.md «الطلب اللي ما اتلبّاش»).
  { key: "supplierTasks", group: "growth", model: "supplierTask", ageField: "createdAt", where: { status: "OPEN" } },
  { key: "pilotWaitlist", group: "growth", model: "pilotWaitlistLead", ageField: "createdAt", where: { contactedAt: null } },
  // Verification and joining.
  { key: "customerVerifications", group: "verification", model: "customerVerification", ageField: "createdAt",
    where: { status: "PENDING" } },
  { key: "partnerApplications", group: "verification", model: "partnerApplication", ageField: "createdAt",
    where: { status: { in: ["NEW", "CONTACTED"] } } },
  // Reports across the three markets.
  { key: "marketReports", group: "reports", model: "marketReport", ageField: "createdAt", where: { status: "OPEN" } },
  { key: "serviceReports", group: "reports", model: "serviceReport", ageField: "createdAt", where: { status: "OPEN" } },
  { key: "usedReports", group: "reports", model: "usedReport", ageField: "createdAt", where: { status: "OPEN" } },
  // Content waiting for review.
  { key: "usedListings", group: "content", model: "usedListing", ageField: "createdAt",
    where: { status: "PENDING_REVIEW" } },
  { key: "pendingReview", group: "content", model: "supplierListing", ageField: "updatedAt",
    where: { status: "PENDING_REVIEW" } },
  { key: "itemRequests", group: "content", model: "itemRequest", ageField: "createdAt", where: { status: "PENDING" } },
  // Fulfilment stuck without a human: nobody took the work, or the delivery failed.
  { key: "cabinEscalated", group: "fulfilment", model: "cabinOrder", ageField: "escalatedAt",
    where: { assignmentState: "ESCALATED", status: { notIn: ["CANCELLED", "DELIVERED"] } } },
  { key: "subOrdersNeedSourcing", group: "fulfilment", model: "subOrder", ageField: "createdAt",
    where: { status: "CONFIRMED", traderId: null, order: { status: { in: ["CONFIRMED", "PROCESSING"] } } } },
  { key: "subOrdersDeliveryFailed", group: "fulfilment", model: "subOrder", ageField: "deliveryFailedAt",
    where: { status: "DELIVERY_FAILED" } },
  // Disputes: money held or a visit contested until an admin settles it.
  { key: "cabinDisputes", group: "disputes", model: "cabinOrder", ageField: "disputeOpenedAt",
    where: { disputeOpenedAt: { not: null }, depositStatus: "CONFIRMED" } },
  { key: "instantJobDisputes", group: "disputes", model: "serviceJobAssignment", ageField: "disputedAt",
    where: { state: "DISPUTED" } },
  { key: "contractVisitDisputes", group: "disputes", model: "serviceContractVisit", ageField: "updatedAt",
    where: { status: "DISPUTED" } },
  // Everything else.
  { key: "returns", group: "other", model: "returnRequest", ageField: "requestedAt", where: { status: "REQUESTED" } },
  { key: "supportTickets", group: "other", model: "supportTicket", ageField: "createdAt", where: { status: "OPEN" } },
];

export type FulfilmentQueueKind = "needsSourcing" | "deliveryFailed";

/**
 * Whether `model.field` may be NULL. Prisma 5 refuses `{ field: { not: null } }`
 * on a required column ("Argument `not` must not be null"), which silently
 * dropped every queue aged by createdAt/updatedAt from the inbox (the source is
 * logged and left out). Only a nullable age field needs the filter.
 */
export function ageFieldIsNullable(model: string, field: string): boolean {
  const m = Prisma.dmmf.datamodel.models.find((x) => x.name.charAt(0).toLowerCase() + x.name.slice(1) === model);
  const f = m?.fields.find((x) => x.name === field);
  return f ? !f.isRequired : true;
}

export function ageHours(oldest: Date | null, now: Date): number | null {
  if (!oldest) return null;
  return Math.max(0, Math.floor((now.getTime() - oldest.getTime()) / 3_600_000));
}

@Injectable()
export class OpsInboxService {
  private readonly logger = new Logger(OpsInboxService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** One row per source. A source whose query fails is left out (and logged) so one bad table never blanks the box. */
  async getInbox(now: Date = new Date()): Promise<{ generatedAt: Date; items: OpsInboxItem[] }> {
    const results = await Promise.allSettled(OPS_INBOX_SOURCES.map((s) => this.load(s, now)));
    const items: OpsInboxItem[] = [];
    results.forEach((r, i) => {
      if (r.status === "fulfilled") items.push(r.value);
      else this.logger.warn(`ops-inbox source ${OPS_INBOX_SOURCES[i].key} failed: ${r.reason}`);
    });
    return { generatedAt: now, items };
  }

  /**
   * Rows behind the two sub-order fulfilment counters, for the admin
   * «تنفيذ متعثّر» page: sub-orders waiting for a supplier (needs sourcing) or
   * whose delivery failed. Each row links to its order page, where the admin
   * assigns, reschedules or cancels (SubOrderControls).
   */
  async fulfilmentQueue(kind: FulfilmentQueueKind, limit = 100) {
    const key = kind === "deliveryFailed" ? "subOrdersDeliveryFailed" : "subOrdersNeedSourcing";
    const source = OPS_INBOX_SOURCES.find((s) => s.key === key)!;
    const take = Math.min(Math.max(1, Math.floor(limit) || 100), 200);
    const rows = await (this.prisma as any).subOrder.findMany({
      where: source.where,
      orderBy: { [source.ageField]: "asc" },
      take,
      select: {
        id: true,
        orderId: true,
        status: true,
        total: true,
        createdAt: true,
        deliveryFailedAt: true,
        deliveryFailureReason: true,
        rejectionCount: true,
        rejectionReason: true,
        order: { select: { orderNumber: true, status: true, user: { select: { name: true } } } },
        trader: { select: { id: true, companyName: true } },
        _count: { select: { subOrderItems: true } },
      },
    });
    return {
      kind,
      items: rows.map((r: any) => ({
        id: r.id,
        orderId: r.orderId,
        orderNumber: r.order?.orderNumber ?? null,
        orderStatus: r.order?.status ?? null,
        customerName: r.order?.user?.name ?? null,
        status: r.status,
        total: r.total,
        lines: r._count?.subOrderItems ?? 0,
        trader: r.trader ?? null,
        waitingSince: (kind === "deliveryFailed" ? r.deliveryFailedAt : r.createdAt) ?? r.createdAt,
        deliveryFailureReason: r.deliveryFailureReason ?? null,
        /** How many suppliers turned it down or could not source it. */
        rejectionCount: r.rejectionCount ?? 0,
        lastRejectionReason: r.rejectionReason ?? null,
      })),
    };
  }

  private async load(s: OpsInboxSource, now: Date): Promise<OpsInboxItem> {
    const delegate = (this.prisma as any)[s.model];
    const [count, first] = await Promise.all([
      delegate.count({ where: s.where }),
      delegate.findFirst({
        where: ageFieldIsNullable(s.model, s.ageField) ? { ...s.where, [s.ageField]: { not: null } } : s.where,
        orderBy: { [s.ageField]: "asc" },
        select: { [s.ageField]: true },
      }),
    ]);
    const oldestAt: Date | null = count > 0 && first ? first[s.ageField] ?? null : null;
    return { key: s.key, group: s.group, count, oldestAt, oldestAgeHours: ageHours(oldestAt, now) };
  }
}
