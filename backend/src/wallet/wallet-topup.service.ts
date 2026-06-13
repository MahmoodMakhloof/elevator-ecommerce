import { randomUUID } from "crypto";
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, WalletTopupMethod, WalletTopupStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { WalletService } from "./wallet.service";
import { POLICY_KEYS, getJsonSetting } from "../common/platform-settings.util";

@Injectable()
export class WalletTopupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
  ) {}

  async createTopup(userId: string, dto: { amount: number; method?: WalletTopupMethod }) {
    if (!(dto.amount > 0)) throw new BadRequestException("amount must be greater than 0");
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
    const companyAccount = await getJsonSetting(this.prisma, POLICY_KEYS.PLATFORM_BANK_DETAILS);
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
      throw new BadRequestException(`Cannot attach a receipt to a ${topup.status} top-up`);
    }
    return this.prisma.walletTopup.update({
      where: { id: topupId },
      data: { proofImageUrl: dto.proofImageUrl, status: "RECEIPT_SUBMITTED" },
    });
  }

  async cancelTopup(userId: string, topupId: string) {
    const topup = await this.loadOwnedTopup(userId, topupId);
    if (topup.status === "CONFIRMED") throw new BadRequestException("Confirmed top-ups cannot be cancelled");
    if (topup.status === "REJECTED" || topup.status === "CANCELLED") return topup;
    return this.prisma.walletTopup.update({ where: { id: topupId }, data: { status: "CANCELLED" } });
  }

  async listMyTopups(userId: string, status?: WalletTopupStatus) {
    const walletRecord = await this.wallet.getOrCreateWallet(userId);
    return this.prisma.walletTopup.findMany({
      where: { walletId: walletRecord.id, ...(status ? { status } : {}) },
      orderBy: { createdAt: "desc" },
    });
  }

  async confirmTopup(topupId: string, financeUserId: string) {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      // Lock the top-up row so two concurrent confirms serialize: the second
      // waits, then sees CONFIRMED and fails cleanly instead of racing into a
      // duplicate-credit DB error.
      await (tx as any).$queryRaw(
        Prisma.sql`SELECT id FROM wallet_topups WHERE id = ${topupId} FOR UPDATE`,
      );
      const topup = await (tx as any).walletTopup.findUnique({ where: { id: topupId } });
      if (!topup) throw new NotFoundException("Top-up not found");
      if (topup.status !== "PENDING" && topup.status !== "RECEIPT_SUBMITTED") {
        throw new BadRequestException(`Top-up already ${topup.status}`);
      }
      await this.wallet.applyEntryTx(tx, topup.walletId, {
        type: "CREDIT",
        reason: "TOPUP",
        amount: topup.amount,
        topupId: topup.id,
        reference: topup.id,
        description: `Top-up ${topup.referenceCode}`,
        createdById: financeUserId,
      });
      return (tx as any).walletTopup.update({
        where: { id: topupId },
        data: { status: "CONFIRMED", reviewedById: financeUserId, reviewedAt: new Date() },
      });
    });
  }

  async rejectTopup(topupId: string, financeUserId: string, reason: string) {
    const topup = await this.prisma.walletTopup.findUnique({ where: { id: topupId } });
    if (!topup) throw new NotFoundException("Top-up not found");
    if (topup.status !== "PENDING" && topup.status !== "RECEIPT_SUBMITTED") {
      throw new BadRequestException(`Top-up already ${topup.status}`);
    }
    return this.prisma.walletTopup.update({
      where: { id: topupId },
      data: { status: "REJECTED", reviewedById: financeUserId, reviewedAt: new Date(), rejectionReason: reason },
    });
  }

  async listQueue(status?: WalletTopupStatus) {
    return this.prisma.walletTopup.findMany({
      where: status ? { status } : { status: "RECEIPT_SUBMITTED" },
      orderBy: { createdAt: "asc" },
      include: { wallet: { include: { user: { select: { id: true, name: true, email: true } } } } },
    });
  }
}
