import { randomUUID } from "crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, WalletTopupMethod, WalletTopupStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { WalletService } from "./wallet.service";
import { getPlatformBankDetails } from "../common/platform-settings.util";
import { toNumber } from "../common/money.util";
import { MAX_TOPUP_AMOUNT } from "./dto/wallet.dto";
import { UploadedAssetService } from "../upload/uploaded-asset.service";

@Injectable()
export class WalletTopupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly assets: UploadedAssetService,
  ) {}

  async createTopup(userId: string, dto: { amount: number; method?: WalletTopupMethod }) {
    if (!(dto.amount > 0)) throw new BadRequestException("amount must be greater than 0");
    if (dto.amount > MAX_TOPUP_AMOUNT) {
      throw new BadRequestException(`amount must not exceed ${MAX_TOPUP_AMOUNT}`);
    }
    const walletRecord = await this.wallet.getOrCreateWallet(userId);
    const referenceCode = `WALLET-${randomUUID().slice(0, 8).toUpperCase()}`;
    const topup = await this.prisma.walletTopup.create({
      data: {
        walletId: walletRecord.id,
        amount: dto.amount,
        method: dto.method ?? "BANK_TRANSFER",
        referenceCode,
        status: "PENDING",
      },
    });
    const companyAccount = await getPlatformBankDetails(this.prisma);
    return { topup, companyAccount };
  }

  private async loadOwnedTopup(userId: string, topupId: string) {
    const topup = await this.prisma.walletTopup.findUnique({
      where: { id: topupId },
      include: { wallet: true },
    });
    if (!topup) throw new NotFoundException("Top-up not found");
    if (topup.wallet.userId !== userId) throw new ForbiddenException("Not your top-up");
    return topup;
  }

  async submitReceipt(userId: string, topupId: string, dto: { proofImageUrl: string }) {
    const topup = await this.loadOwnedTopup(userId, topupId);
    if (topup.status !== "PENDING" && topup.status !== "RECEIPT_SUBMITTED") {
      throw new ConflictException(`Cannot attach a receipt to a ${topup.status} top-up`);
    }
    // The file must be one this customer uploaded; the stored URL is rebuilt
    // from it rather than taken from the request.
    const { asset, url } = await this.assets.resolveReceiptForAttach(userId, dto.proofImageUrl);

    try {
      return await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        // One transfer, one top-up: the receipt is claimed for this top-up for
        // good, so it cannot be replayed on another one to get the same money
        // credited twice. proofAssetId is also unique in the database, which
        // is what holds when two submissions race.
        await this.assets.claimExclusive(tx, asset.id, `WalletTopup:${topupId}`);
        // Conditional write: finance confirming, rejecting or the customer
        // cancelling between the read above and here must not be overwritten
        // back to RECEIPT_SUBMITTED. confirmTopup holds the row lock while it
        // credits, so this waits for it and then matches nothing.
        const { count } = await tx.walletTopup.updateMany({
          where: { id: topupId, status: { in: ["PENDING", "RECEIPT_SUBMITTED"] } },
          data: { proofImageUrl: url, proofAssetId: asset.id, status: "RECEIPT_SUBMITTED" },
        });
        if (count !== 1) {
          throw new ConflictException("The top-up changed meanwhile — reload it and try again");
        }
        return tx.walletTopup.findUniqueOrThrow({ where: { id: topupId } });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new ConflictException("This receipt is already attached to another top-up");
      }
      throw err;
    }
  }

  async cancelTopup(userId: string, topupId: string) {
    const topup = await this.loadOwnedTopup(userId, topupId);
    if (topup.status === "CONFIRMED") throw new BadRequestException("Confirmed top-ups cannot be cancelled");
    if (topup.status === "REJECTED" || topup.status === "CANCELLED") return topup;
    // Use a conditional update so a concurrent confirm/reject cannot be
    // overwritten back to CANCELLED.
    const { count } = await this.prisma.walletTopup.updateMany({
      where: { id: topupId, status: { in: ["PENDING", "RECEIPT_SUBMITTED"] } },
      data: { status: "CANCELLED" },
    });
    if (count === 0) {
      throw new BadRequestException("Top-up is no longer cancellable");
    }
    return this.prisma.walletTopup.findUnique({ where: { id: topupId } });
  }

  async listMyTopups(userId: string, status?: WalletTopupStatus) {
    const walletRecord = await this.wallet.getOrCreateWallet(userId);
    return this.prisma.walletTopup.findMany({
      where: { walletId: walletRecord.id, ...(status ? { status } : {}) },
      orderBy: { createdAt: "desc" },
    });
  }

  async confirmTopup(topupId: string, financeUserId: string) {
    const { confirmed, entry, walletUserId } = await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      // Lock the top-up row so two concurrent confirms serialize: the second
      // waits, then sees CONFIRMED and fails cleanly instead of racing into a
      // duplicate-credit DB error.
      await (tx as any).$queryRaw(
        Prisma.sql`SELECT id FROM wallet_topups WHERE id = ${topupId} FOR UPDATE`,
      );
      const topup = await (tx as any).walletTopup.findUnique({ where: { id: topupId } });
      if (!topup) throw new NotFoundException("Top-up not found");
      if (topup.status !== "RECEIPT_SUBMITTED") {
        throw new BadRequestException(`Top-up must have a submitted receipt (status: ${topup.status})`);
      }
      if (!topup.proofImageUrl || topup.proofImageUrl.trim().length === 0) {
        throw new BadRequestException("Top-up must include proof of payment before confirmation");
      }
      const entry = await this.wallet.applyEntryTx(tx, topup.walletId, {
        type: "CREDIT",
        reason: "TOPUP",
        amount: toNumber(topup.amount),
        topupId: topup.id,
        reference: topup.id,
        description: `Top-up ${topup.referenceCode}`,
        createdById: financeUserId,
      });
      const confirmed = await (tx as any).walletTopup.update({
        where: { id: topupId },
        data: { status: "CONFIRMED", reviewedById: financeUserId, reviewedAt: new Date() },
      });
      const walletRow = await (tx as any).customerWallet.findUnique({
        where: { id: topup.walletId },
        select: { userId: true },
      });
      return { confirmed, entry, walletUserId: walletRow?.userId as string | undefined };
    });

    // Audit trail + customer notification, outside the balance transaction.
    if (walletUserId) {
      await this.wallet.recordWalletAudit({
        userId: walletUserId,
        actorId: financeUserId,
        type: "CREDIT",
        reason: "TOPUP",
        amount: toNumber(confirmed.amount),
        transactionId: entry.transactionId,
        balanceAfter: entry.balanceAfter,
        description: `Top-up ${confirmed.referenceCode}`,
      });
    }
    return confirmed;
  }

  async rejectTopup(topupId: string, financeUserId: string, reason: string) {
    const topup = await this.prisma.walletTopup.findUnique({ where: { id: topupId } });
    if (!topup) throw new NotFoundException("Top-up not found");
    // Conditional update prevents a concurrent confirm from being overwritten.
    const { count } = await this.prisma.walletTopup.updateMany({
      where: { id: topupId, status: { in: ["PENDING", "RECEIPT_SUBMITTED"] } },
      data: { status: "REJECTED", reviewedById: financeUserId, reviewedAt: new Date(), rejectionReason: reason },
    });
    if (count === 0) {
      throw new BadRequestException("Top-up is no longer rejectable");
    }
    return this.prisma.walletTopup.findUnique({ where: { id: topupId } });
  }

  async listQueue(status?: WalletTopupStatus) {
    return this.prisma.walletTopup.findMany({
      where: status ? { status } : { status: "RECEIPT_SUBMITTED" },
      orderBy: { createdAt: "asc" },
      include: { wallet: { include: { user: { select: { id: true, name: true, email: true } } } } },
    });
  }
}
