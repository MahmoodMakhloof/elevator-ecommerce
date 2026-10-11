import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { WalletTopupService } from "./wallet-topup.service";
import { WalletService } from "./wallet.service";
import { createMockPrisma } from "../../test/helpers/prisma.mock";

function setup() {
  const prisma: any = createMockPrisma(["customerWallet", "walletTopup", "walletTransaction", "systemSetting"]);
  prisma.$transaction = jest.fn((cb: any) => cb(prisma));
  prisma.$queryRaw = jest.fn().mockResolvedValue([{ balance: 0 }]);
  const wallet = new WalletService(prisma as any);
  const assets: any = {
    resolveReceiptForAttach: jest.fn(async () => ({
      asset: { id: "a1" },
      url: "https://api.montralift.com/api/v1/files/receipts/1-abc.png",
    })),
    claimExclusive: jest.fn(async () => undefined),
  };
  const service = new WalletTopupService(prisma as any, wallet, assets);
  prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
  return { prisma, service, assets };
}

describe("WalletTopupService.createTopup", () => {
  it("rejects non-positive amount", async () => {
    const { service } = setup();
    await expect(service.createTopup("u1", { amount: 0, method: "BANK_TRANSFER" })).rejects.toBeInstanceOf(BadRequestException);
  });
  it("creates a PENDING topup with a unique referenceCode + company account", async () => {
    const { prisma, service } = setup();
    prisma.systemSetting.findUnique.mockResolvedValue({
      key: "platform_bank_details",
      value: JSON.stringify({ bankName: "بنك مصر", accountName: "Montra", accountNumber: "123", iban: "EG..." }),
    });
    prisma.walletTopup.create.mockImplementation(({ data }: any) => ({ id: "tp1", status: "PENDING", ...data }));
    const res = await service.createTopup("u1", { amount: 5000, method: "INSTAPAY" });
    expect(res.topup.status).toBe("PENDING");
    expect(res.topup.referenceCode).toMatch(/^WALLET-/);
    expect(res.companyAccount).toMatchObject({
      bankName: "بنك مصر",
      accountName: "Montra",
      accountNumber: "123",
      iban: "EG...",
      isConfigured: true,
    });
  });
  it("hands the top-up screen a null account while the platform has none configured", async () => {
    const { prisma, service } = setup();
    prisma.systemSetting.findUnique.mockResolvedValue(null);
    prisma.walletTopup.create.mockImplementation(({ data }: any) => ({ id: "tp1", status: "PENDING", ...data }));
    const res = await service.createTopup("u1", { amount: 5000, method: "BANK_TRANSFER" });
    expect(res.companyAccount).toBeNull();
  });
});

describe("WalletTopupService.submitReceipt", () => {
  it("404 when topup not found / not owned", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue(null);
    await expect(service.submitReceipt("u1", "tp1", { proofImageUrl: "u" })).rejects.toBeInstanceOf(NotFoundException);
  });
  it("403 when topup belongs to another user", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", status: "PENDING", wallet: { userId: "other" } });
    await expect(service.submitReceipt("u1", "tp1", { proofImageUrl: "u" })).rejects.toBeInstanceOf(ForbiddenException);
  });
  it("moves PENDING -> RECEIPT_SUBMITTED with the server-built URL of the caller's own upload", async () => {
    const { prisma, service, assets } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", status: "PENDING", wallet: { userId: "u1" } });
    prisma.walletTopup.updateMany.mockResolvedValue({ count: 1 });
    prisma.walletTopup.findUniqueOrThrow = jest.fn(async () => ({ id: "tp1", status: "RECEIPT_SUBMITTED" }));
    const res = await service.submitReceipt("u1", "tp1", { proofImageUrl: "/api/v1/files/receipts/1-abc.png" });
    expect(res.status).toBe("RECEIPT_SUBMITTED");
    expect(assets.resolveReceiptForAttach).toHaveBeenCalledWith("u1", "/api/v1/files/receipts/1-abc.png");
    expect(assets.claimExclusive).toHaveBeenCalledWith(prisma, "a1", "WalletTopup:tp1");
    // Conditional on the status: a confirm/cancel/reject landing first wins.
    expect(prisma.walletTopup.updateMany).toHaveBeenCalledWith({
      where: { id: "tp1", status: { in: ["PENDING", "RECEIPT_SUBMITTED"] } },
      data: {
        proofImageUrl: "https://api.montralift.com/api/v1/files/receipts/1-abc.png",
        proofAssetId: "a1",
        status: "RECEIPT_SUBMITTED",
      },
    });
  });
  it("409 when the top-up left PENDING/RECEIPT_SUBMITTED before the write", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", status: "RECEIPT_SUBMITTED", wallet: { userId: "u1" } });
    prisma.walletTopup.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.submitReceipt("u1", "tp1", { proofImageUrl: "/api/v1/files/receipts/1-abc.png" })).rejects.toBeInstanceOf(ConflictException);
  });
  it("409 when the receipt is already claimed by another top-up (replay)", async () => {
    const { prisma, service, assets } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", status: "PENDING", wallet: { userId: "u1" } });
    assets.claimExclusive.mockRejectedValue(new ConflictException("This receipt is already attached to another top-up"));
    await expect(service.submitReceipt("u1", "tp1", { proofImageUrl: "/api/v1/files/receipts/1-abc.png" })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.walletTopup.updateMany).not.toHaveBeenCalled();
  });
  it("409 on a CONFIRMED top-up, before touching the receipt", async () => {
    const { prisma, service, assets } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", status: "CONFIRMED", wallet: { userId: "u1" } });
    await expect(service.submitReceipt("u1", "tp1", { proofImageUrl: "u" })).rejects.toBeInstanceOf(ConflictException);
    expect(assets.resolveReceiptForAttach).not.toHaveBeenCalled();
    expect(prisma.walletTopup.updateMany).not.toHaveBeenCalled();
  });
});

describe("WalletTopupService.cancelTopup", () => {
  it("throws when cancelling a CONFIRMED top-up", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", status: "CONFIRMED", wallet: { userId: "u1" } });
    await expect(service.cancelTopup("u1", "tp1")).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.walletTopup.update).not.toHaveBeenCalled();
  });
  it("no-ops on an already-CANCELLED top-up (no DB write)", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", status: "CANCELLED", wallet: { userId: "u1" } });
    const res = await service.cancelTopup("u1", "tp1");
    expect(res.status).toBe("CANCELLED");
    expect(prisma.walletTopup.update).not.toHaveBeenCalled();
  });
  it("cancels a PENDING top-up", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique
      .mockResolvedValueOnce({ id: "tp1", status: "PENDING", wallet: { userId: "u1" } })
      .mockResolvedValueOnce({ id: "tp1", status: "CANCELLED", wallet: { userId: "u1" } });
    prisma.walletTopup.updateMany.mockResolvedValue({ count: 1 });
    const res = await service.cancelTopup("u1", "tp1");
    expect(res.status).toBe("CANCELLED");
  });
});

describe("WalletTopupService.listMyTopups", () => {
  it("queries by the caller's walletId, newest first", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findMany.mockResolvedValue([{ id: "tp1" }]);
    const res = await service.listMyTopups("u1");
    expect(prisma.walletTopup.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { walletId: "w1" }, orderBy: { createdAt: "desc" } }));
    expect(res).toHaveLength(1);
  });
});

describe("WalletTopupService.listQueue", () => {
  it("defaults to RECEIPT_SUBMITTED, oldest first, with the customer included", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findMany.mockResolvedValue([]);
    await service.listQueue();
    expect(prisma.walletTopup.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: "RECEIPT_SUBMITTED" },
        orderBy: { createdAt: "asc" },
        include: { wallet: { include: { user: { select: { id: true, name: true, email: true } } } } },
      }),
    );
  });
});

describe("WalletTopupService.confirmTopup", () => {
  it("credits the wallet and marks CONFIRMED", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", walletId: "w1", amount: 5000, status: "RECEIPT_SUBMITTED", proofImageUrl: "https://img/r.png" });
    prisma.$queryRaw.mockResolvedValue([{ balance: 0 }]);
    prisma.walletTransaction.create.mockImplementation(({ data }: any) => ({ id: "t1", ...data }));
    prisma.customerWallet.update.mockResolvedValue({});
    prisma.walletTopup.update.mockImplementation(({ data }: any) => ({ id: "tp1", ...data }));
    const res = await service.confirmTopup("tp1", "fin1");
    expect(res.status).toBe("CONFIRMED");
    expect(prisma.walletTransaction.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ reason: "TOPUP", type: "CREDIT", amount: 5000, topupId: "tp1", createdById: "fin1" }) }));
  });
  it("rejects confirmation without a submitted receipt", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", walletId: "w1", amount: 5000, status: "PENDING" });
    await expect(service.confirmTopup("tp1", "fin1")).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.walletTransaction.create).not.toHaveBeenCalled();
  });
  it("rejects confirmation without a proof image", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", walletId: "w1", amount: 5000, status: "RECEIPT_SUBMITTED" });
    await expect(service.confirmTopup("tp1", "fin1")).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.walletTransaction.create).not.toHaveBeenCalled();
  });
  it("is idempotent: confirming an already-CONFIRMED top-up throws and posts no credit", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", walletId: "w1", amount: 5000, status: "CONFIRMED" });
    await expect(service.confirmTopup("tp1", "fin1")).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.walletTransaction.create).not.toHaveBeenCalled();
  });
});

describe("WalletTopupService.rejectTopup", () => {
  it("marks REJECTED with a reason, no credit", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique
      .mockResolvedValueOnce({ id: "tp1", walletId: "w1", amount: 5000, status: "RECEIPT_SUBMITTED" })
      .mockResolvedValueOnce({ id: "tp1", walletId: "w1", amount: 5000, status: "REJECTED", rejectionReason: "no funds received" });
    prisma.walletTopup.updateMany.mockResolvedValue({ count: 1 });
    const res = await service.rejectTopup("tp1", "fin1", "no funds received");
    expect(res.status).toBe("REJECTED");
    expect(res.rejectionReason).toBe("no funds received");
    expect(prisma.walletTransaction.create).not.toHaveBeenCalled();
  });
});
