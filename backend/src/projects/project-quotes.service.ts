import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ProjectQuoteStatus, ProjectStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { toNumber } from "../common/money.util";
import { PublishQuoteDto } from "./dto/publish-quote.dto";

/** Minimum margin Montra will publish without an explicit override, in percent. */
export const MIN_MARGIN_SETTING_KEY = "project_quote_min_margin_percent";
const DEFAULT_MIN_MARGIN_PERCENT = 10;

@Injectable()
export class ProjectQuotesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Publish the single Montra-branded quotation for a project. Admin has
   * already reviewed the internal offers; this records which supplier wins
   * and at what price the customer sees it.
   */
  async publish(projectId: string, adminUserId: string, dto: PublishQuoteDto) {
    // Pre-flight reads (not authoritative — re-validated inside the transaction).
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException("Project not found");
    }
    if (!project.bomConfirmedAt) {
      throw new BadRequestException("لا يمكن إصدار عرض سعر قبل تأكيد قائمة المكونات");
    }

    const awarded = await this.prisma.projectOrder.count({ where: { projectId } });
    if (awarded > 0) {
      throw new ConflictException("المشروع تم ترسيته بالفعل ولا يمكن تعديل عرض السعر");
    }

    const offer = await this.prisma.supplierOffer.findFirst({
      where: { id: dto.offerId, projectId },
    });
    if (!offer) {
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
      throw new BadRequestException(
        `الهامش ${marginPercent.toFixed(1)}% أقل من الحد الأدنى ${floor}% — أكّد لو ده مقصود`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // Lock the project row first so concurrent publish() calls on the same
      // project serialize — otherwise two admins publishing at once can both
      // find zero PUBLISHED rows to supersede and both create one, leaving
      // two PUBLISHED quotes. Re-check the award guard after the lock: it
      // can have changed between the pre-flight read above and here.
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;

      const awardedNow = await tx.projectOrder.count({ where: { projectId } });
      if (awardedNow > 0) {
        throw new ConflictException("المشروع تم ترسيته بالفعل ولا يمكن تعديل عرض السعر");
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
