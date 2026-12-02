import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Admin operations inbox: every queue an admin has to clear, with how many
 * rows are waiting and how long the oldest one has been waiting. The home
 * page «تحتاج إجراء» box renders this; labels and links live in the admin app
 * (frontend-admin/lib/dashboard/needs-action.ts) and are listed in
 * docs/OPS_INBOX.md.
 */

export type OpsInboxGroup = "receipts" | "verification" | "reports" | "content" | "other";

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
  // Everything else.
  { key: "returns", group: "other", model: "returnRequest", ageField: "requestedAt", where: { status: "REQUESTED" } },
  { key: "supportTickets", group: "other", model: "supportTicket", ageField: "createdAt", where: { status: "OPEN" } },
];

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

  private async load(s: OpsInboxSource, now: Date): Promise<OpsInboxItem> {
    const delegate = (this.prisma as any)[s.model];
    const [count, first] = await Promise.all([
      delegate.count({ where: s.where }),
      delegate.findFirst({
        where: { ...s.where, [s.ageField]: { not: null } },
        orderBy: { [s.ageField]: "asc" },
        select: { [s.ageField]: true },
      }),
    ]);
    const oldestAt: Date | null = count > 0 && first ? first[s.ageField] ?? null : null;
    return { key: s.key, group: s.group, count, oldestAt, oldestAgeHours: ageHours(oldestAt, now) };
  }
}
