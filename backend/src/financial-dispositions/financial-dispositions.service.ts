import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { FinancialDispositionStatus, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { gt, round2, toDecimal, type DecimalLike } from "../common/money.util";

export type DispositionEntity = "ServiceRequest" | "MaintenanceSubscription";

/** What a reviewer can decide for an AWAITING_REVIEW case. */
export type DispositionDecision = "REFUND_DUE" | "RETAINED" | "NO_FUNDS_RECEIVED";

/**
 * Money left behind by a cancellation.
 *
 * Service requests (inspection fee, job deposit) and maintenance contracts
 * (prepaid months) can be cancelled after the customer paid, or while a
 * transfer receipt is still waiting for review. Cancelling used to change the
 * status and send a notification, and nothing recorded what was owed. There
 * is no written refund rule for these flows (an inspection fee is credited
 * against the quote; nothing says what happens when there is no job), so this
 * does not refund anything by itself: it records what was held, opens a
 * review, and makes finance close it explicitly — refund due (how much, why),
 * retained (why), or no money ever arrived — and then record the refund
 * transfer. Every step names who did it and when.
 */
@Injectable()
export class FinancialDispositionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Opens the review inside the cancelling transaction, so a cancellation can
   * never commit without it. Nothing to review (no money, no pending receipt)
   * opens nothing.
   */
  async openIfNeeded(
    tx: Prisma.TransactionClient,
    args: {
      entityType: DispositionEntity;
      entityId: string;
      customerId: string;
      heldAmount: DecimalLike;
      pendingReceipts: number;
      reason: string;
      openedById: string;
    },
  ) {
    const held = round2(toDecimal(args.heldAmount));
    if (!gt(held, 0) && args.pendingReceipts <= 0) return null;
    return tx.financialDisposition.create({
      data: {
        entityType: args.entityType,
        entityId: args.entityId,
        customerId: args.customerId,
        heldAmount: held,
        pendingReceipts: args.pendingReceipts,
        openedReason: args.reason,
        openedById: args.openedById,
      },
    });
  }

  list(status?: FinancialDispositionStatus) {
    return this.prisma.financialDisposition.findMany({
      where: status ? { status } : { status: { in: ["AWAITING_REVIEW", "REFUND_DUE"] } },
      orderBy: { openedAt: "asc" },
    });
  }

  forEntity(entityType: DispositionEntity, entityId: string) {
    return this.prisma.financialDisposition.findUnique({
      where: { entityType_entityId: { entityType, entityId } },
    });
  }

  async decide(
    id: string,
    reviewerId: string,
    dto: { decision: DispositionDecision; refundAmount?: number; note: string },
  ) {
    const row = await this.require(id);
    if (row.status !== "AWAITING_REVIEW") {
      throw new BadRequestException(`This case was already decided (${row.status})`);
    }
    if (!dto.note?.trim()) throw new BadRequestException("A note explaining the decision is required");
    let refundAmount: Prisma.Decimal | null = null;
    if (dto.decision === "REFUND_DUE") {
      if (dto.refundAmount === undefined || !(dto.refundAmount > 0)) {
        throw new BadRequestException("A refund decision needs the amount to refund");
      }
      refundAmount = round2(toDecimal(dto.refundAmount));
      // With pending receipts the held amount understates what may have
      // arrived (finance checks the bank), so it only caps when there were none.
      if (row.pendingReceipts === 0 && gt(refundAmount, row.heldAmount)) {
        throw new BadRequestException("The refund cannot exceed the amount held for this case");
      }
    } else if (dto.refundAmount !== undefined) {
      throw new BadRequestException("Only a refund decision carries an amount");
    }
    const { count } = await this.prisma.financialDisposition.updateMany({
      where: { id, status: "AWAITING_REVIEW" },
      data: {
        status: dto.decision,
        refundAmount,
        decisionNote: dto.note.trim(),
        decidedById: reviewerId,
        decidedAt: new Date(),
      },
    });
    if (count !== 1) throw new ConflictException("The case changed meanwhile — reload it");
    return this.require(id);
  }

  /** Records the refund transfer for a REFUND_DUE case. */
  async complete(id: string, actorId: string, reference: string) {
    const row = await this.require(id);
    if (row.status !== "REFUND_DUE") {
      throw new BadRequestException(`Only a refund that is due can be completed (status ${row.status})`);
    }
    if (!reference?.trim()) throw new BadRequestException("The transfer reference is required");
    const { count } = await this.prisma.financialDisposition.updateMany({
      where: { id, status: "REFUND_DUE" },
      data: {
        status: "REFUNDED",
        refundReference: reference.trim(),
        completedById: actorId,
        completedAt: new Date(),
      },
    });
    if (count !== 1) throw new ConflictException("The case changed meanwhile — reload it");
    return this.require(id);
  }

  private async require(id: string) {
    const row = await this.prisma.financialDisposition.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Case not found");
    return row;
  }
}
