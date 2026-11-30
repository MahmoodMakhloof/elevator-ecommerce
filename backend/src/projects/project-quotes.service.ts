import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { ProjectQuote, ProjectQuoteStatus, ProjectStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { toNumber } from "../common/money.util";
import { PublishQuoteDto } from "./dto/publish-quote.dto";
import { assertManagedAwardingAvailable } from "./managed-awarding";
import { emitNotificationCreated } from "../notifications/notification-events";
import { money, notificationI18n, renderI18n } from "../notifications/notification-i18n";

/** What the customer sees: a Montra price and a date. Never supplier identity or cost. */
export interface CustomerQuoteView {
  id: string;
  customerPrice: number;
  deliveryDays: number;
  status: ProjectQuoteStatus;
  publishedAt: Date;
}

/** Minimum margin Montra will publish without an explicit override, in percent. */
export const MIN_MARGIN_SETTING_KEY = "project_quote_min_margin_percent";
const DEFAULT_MIN_MARGIN_PERCENT = 10;

/**
 * Only a live award blocks (re-)publishing. Cancelling the last project
 * order voids the award: ProjectOrdersService reverts the project off
 * ORDERED and supersedes the accepted quote, which is what puts it back in
 * admin's queue. Counting cancelled rows here left that project frozen —
 * admin got a 409 on every re-publish while the customer's card still said
 * the order was in production. Same predicate as acceptOffer's and
 * revertToDraft's in-transaction re-checks.
 */
const LIVE_PROJECT_ORDERS = { status: { not: "CANCELLED" } } as const;

/**
 * Machine-readable codes on the 400s `publish()` throws, so a caller can key
 * behaviour off a stable value instead of matching the Arabic sentence (see
 * INSUFFICIENT_STOCK_CODE in orders/stock-error.util.ts for the same
 * pattern). AllExceptionsFilter passes any extra body fields through
 * unchanged, so `code` (and `floor`/`margin` on the margin-floor case) reach
 * the client's `error.response.data`.
 */
export const QUOTE_MARGIN_BELOW_FLOOR_CODE = "QUOTE_MARGIN_BELOW_FLOOR";
export const QUOTE_OFFER_STALE_CODE = "QUOTE_OFFER_STALE";

@Injectable()
export class ProjectQuotesService {
  private readonly logger = new Logger(ProjectQuotesService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Publish the single Montra-branded quotation for a project. Admin has
   * already reviewed the internal offers; this records which supplier wins
   * and at what price the customer sees it.
   */
  async publish(projectId: string, adminUserId: string, dto: PublishQuoteDto) {
    // Retired 2026-11-30 (managed-awarding.ts): Montra no longer publishes quotations.
    assertManagedAwardingAvailable();
    // Pre-flight reads (not authoritative — re-validated inside the transaction).
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException("Project not found");
    }
    if (!project.bomConfirmedAt) {
      throw new BadRequestException("لا يمكن إصدار عرض سعر قبل تأكيد قائمة المكونات");
    }

    const awarded = await this.prisma.projectOrder.count({
      where: { projectId, ...LIVE_PROJECT_ORDERS },
    });
    if (awarded > 0) {
      throw new ConflictException("المشروع تم ترسيته بالفعل ولا يمكن تعديل عرض السعر");
    }

    const offer = await this.prisma.supplierOffer.findFirst({
      where: { id: dto.offerId, projectId, isCurrent: true },
    });
    if (!offer) {
      // Distinguish "doesn't exist for this project at all" (404) from
      // "exists but was superseded by a newer generateOffers() run" (400)
      // — an admin with a stale tab open would otherwise publish a quote
      // priced against offer lines that may have since changed or vanished
      // entirely (OffersService.clearCurrentOffers).
      const stale = await this.prisma.supplierOffer.findFirst({
        where: { id: dto.offerId, projectId },
        select: { id: true },
      });
      if (stale) {
        throw new BadRequestException({
          statusCode: 400,
          error: "Bad Request",
          code: QUOTE_OFFER_STALE_CODE,
          message: "العرض ده قديم — لازم تعيد توليد العروض قبل نشر عرض السعر",
        });
      }
      throw new NotFoundException("Offer not found for this project");
    }

    // A null supplier cost must never fall back to 0 — that would defeat the
    // below-cost guard and make the margin floor unreachable (fail-open on a
    // money guardrail). Refuse and ask for the offer to be regenerated.
    if (offer.supplierTotalPrice == null) {
      throw new BadRequestException(
        "هذا العرض بدون تكلفة مورد — يجب إعادة توليد العروض قبل نشر عرض السعر",
      );
    }
    const supplierCost = toNumber(offer.supplierTotalPrice);
    if (dto.customerPrice < supplierCost) {
      throw new BadRequestException(
        "سعر العميل أقل من تكلفة المورد — المنصة هتخسر في الأوردر ده",
      );
    }

    const floor = await this.minMarginPercent();
    const marginPercent =
      supplierCost > 0 ? ((dto.customerPrice - supplierCost) / supplierCost) * 100 : 100;
    if (marginPercent < floor && !dto.confirmLowMargin) {
      throw new BadRequestException({
        statusCode: 400,
        error: "Bad Request",
        code: QUOTE_MARGIN_BELOW_FLOOR_CODE,
        message: `الهامش ${marginPercent.toFixed(1)}% أقل من الحد الأدنى ${floor}% — أكّد لو ده مقصود`,
        floor,
        margin: marginPercent,
      });
    }

    const published = await this.prisma.$transaction(async (tx) => {
      // Lock the project row first so concurrent publish() calls on the same
      // project serialize — otherwise two admins publishing at once can both
      // find zero PUBLISHED rows to supersede and both create one, leaving
      // two PUBLISHED quotes. Re-check the award guard after the lock: it
      // can have changed between the pre-flight read above and here.
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;

      const awardedNow = await tx.projectOrder.count({
        where: { projectId, ...LIVE_PROJECT_ORDERS },
      });
      if (awardedNow > 0) {
        throw new ConflictException("المشروع تم ترسيته بالفعل ولا يمكن تعديل عرض السعر");
      }
      // The BOM and the offer are re-checked under the lock as well: a
      // customer edit (revert to draft, BOM unconfirmed, offers superseded)
      // landing after the pre-flight used to be followed by a PUBLISHED quote
      // priced for the old BOM on a DRAFT project — acceptable by the customer.
      const [projectNow, offerNow] = await Promise.all([
        tx.project.findUnique({ where: { id: projectId }, select: { bomConfirmedAt: true } }),
        tx.supplierOffer.findFirst({ where: { id: offer.id, projectId, isCurrent: true }, select: { id: true } }),
      ]);
      if (!projectNow?.bomConfirmedAt) {
        throw new ConflictException("قائمة المكونات اتعدّلت ومبقتش مؤكدة — راجعها قبل نشر عرض السعر");
      }
      if (!offerNow) {
        throw new ConflictException({
          statusCode: 409,
          code: QUOTE_OFFER_STALE_CODE,
          message: "العرض ده اتحدّث أثناء النشر — أعد تحميل العروض",
        });
      }

      await tx.projectQuote.updateMany({
        where: { projectId, status: ProjectQuoteStatus.PUBLISHED },
        data: { status: ProjectQuoteStatus.SUPERSEDED },
      });
      const quote = await tx.projectQuote.create({
        data: {
          projectId,
          offerId: offer.id,
          supplierCost,
          customerPrice: dto.customerPrice,
          deliveryDays: dto.deliveryDays,
          note: dto.note ?? null,
          status: ProjectQuoteStatus.PUBLISHED,
          publishedById: adminUserId,
        },
      });
      await tx.project.update({ where: { id: projectId }, data: { status: ProjectStatus.QUOTED } });
      return quote;
    });

    // Only after the commit: a rolled-back publish must never tell the
    // customer a quote is waiting.
    await this.notifyQuotePublished(project, published);
    return published;
  }

  /**
   * Tells the project's customer their Montra quote is ready (in-app row +
   * app push via the notification listeners → `project-quote` screen).
   * Customer-safe content only: the price and delivery days they will see,
   * never the supplier or cost. Never throws — the quote is already live.
   */
  private async notifyQuotePublished(
    project: { id: string; installerId?: string | null; name?: string | null },
    quote: { id: string; customerPrice: unknown; deliveryDays: number },
  ): Promise<void> {
    if (!project.installerId) return;
    try {
      const i18n = notificationI18n("projectQuote.published.title", "projectQuote.published.body", {
        name: project.name ?? "",
        // Projects are priced in EGP (no per-project currency).
        price: money(toNumber(quote.customerPrice as any), "EGP"),
        days: quote.deliveryDays,
      });
      // Stored in Arabic like every other notification; the push renders
      // metadata.i18n in the recipient's language.
      const text = renderI18n(i18n.i18n, "ar") ?? {
        title: "عرض سعر مشروعك جاهز",
        body: `عرض سعر مشروع "${project.name ?? ""}" جاهز`,
      };
      const notification = await this.prisma.notification.create({
        data: {
          userId: project.installerId,
          type: "QUOTE_REQUEST_ANSWERED",
          title: text.title,
          message: text.body,
          link: `/projects/${project.id}`,
          metadata: { projectId: project.id, quoteId: quote.id, ...i18n } as any,
        },
      });
      emitNotificationCreated(notification);
    } catch (error) {
      this.logger.error(
        `Quote-published notification failed for project ${project.id}: ${(error as Error).message}`,
      );
    }
  }

  /** What the customer sees: a Montra price and a date. Nothing else. */
  async getActiveQuote(projectId: string, installerId: string): Promise<CustomerQuoteView | null> {
    await this.requireOwnedProject(projectId, installerId);
    const quote = await this.prisma.projectQuote.findFirst({
      where: {
        projectId,
        status: { in: [ProjectQuoteStatus.PUBLISHED, ProjectQuoteStatus.ACCEPTED] },
      },
      orderBy: { publishedAt: "desc" },
    });
    if (!quote) return null;
    return this.toCustomerView(quote);
  }

  /**
   * The customer turns down the current quote. Follows the same
   * lock-then-re-check idiom as publish(): the project row is locked inside
   * the transaction first, and only then does the quote's status get read
   * and mutated — so a reject can never race a concurrent publish/supersede
   * (or an accept) and can never flip a quote that is no longer PUBLISHED
   * by the time the lock is held.
   */
  async reject(projectId: string, installerId: string, reason: string): Promise<CustomerQuoteView> {
    assertManagedAwardingAvailable();
    await this.requireOwnedProject(projectId, installerId);

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;

      const quote = await tx.projectQuote.findFirst({
        where: { projectId, status: ProjectQuoteStatus.PUBLISHED },
        orderBy: { publishedAt: "desc" },
      });
      if (!quote) {
        throw new NotFoundException("No published quote to reject");
      }

      const rejected = await tx.projectQuote.update({
        where: { id: quote.id },
        data: { status: ProjectQuoteStatus.REJECTED, rejectionReason: reason },
      });
      await tx.project.update({
        where: { id: projectId },
        data: { status: ProjectStatus.PENDING_QUOTES },
      });
      // Customer-safe projection only — the raw row carries offerId,
      // supplierCost, the admin note and publishedById, none of which a
      // non-admin may ever see (same rule getActiveQuote enforces).
      return this.toCustomerView(rejected);
    });
  }

  /**
   * The one customer-safe projection of a ProjectQuote row: a Montra price
   * and a date, nothing else. Never offerId, supplierCost, note or
   * publishedById — those are admin-only. Shared by every customer-facing
   * read/mutation of a quote (getActiveQuote, reject) so there is exactly
   * one place that decides what a customer may see.
   */
  private toCustomerView(quote: Pick<ProjectQuote, "id" | "customerPrice" | "deliveryDays" | "status" | "publishedAt">): CustomerQuoteView {
    return {
      id: quote.id,
      customerPrice: toNumber(quote.customerPrice),
      deliveryDays: quote.deliveryDays,
      status: quote.status,
      publishedAt: quote.publishedAt,
    };
  }

  /**
   * Same 404 either way: whether the project doesn't exist or simply isn't
   * this installer's, the caller doesn't get to tell the difference.
   */
  private async requireOwnedProject(projectId: string, installerId: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project || project.installerId !== installerId) {
      throw new NotFoundException("Project not found");
    }
    return project;
  }

  /** Margin floor, clamped to [0, 100] so a bad setting cannot block every publish. */
  private async minMarginPercent(): Promise<number> {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { key: MIN_MARGIN_SETTING_KEY },
    });
    const raw = setting ? parseFloat(setting.value) : DEFAULT_MIN_MARGIN_PERCENT;
    if (!Number.isFinite(raw)) return DEFAULT_MIN_MARGIN_PERCENT;
    return Math.min(100, Math.max(0, raw));
  }
}
