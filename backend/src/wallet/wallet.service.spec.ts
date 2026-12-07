import { BadRequestException } from "@nestjs/common";
import { WalletService } from "./wallet.service";
import { createMockPrisma } from "../../test/helpers/prisma.mock";

function mockPrisma() {
  const prisma = createMockPrisma(["customerWallet", "walletTransaction", "walletTopup", "systemSetting", "activityLog", "notification", "user", "businessMember", "walletAdjustmentRequest"]);
  (prisma as any).$transaction = jest.fn((cb: any) => cb(prisma));
  (prisma as any).$queryRaw = jest.fn().mockResolvedValue([{ balance: 0 }]);
  return prisma;
}

describe("WalletService.applyEntry", () => {
  let prisma: ReturnType<typeof mockPrisma>;
  let service: WalletService;
  beforeEach(() => {
    prisma = mockPrisma();
    service = new WalletService(prisma as any);
    prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
    prisma.walletTransaction.create.mockImplementation(({ data }: any) => ({ id: "t1", ...data }));
    prisma.customerWallet.update.mockResolvedValue({});
  });
  it("rejects non-positive amounts", async () => {
    await expect(service.applyEntry({ userId: "u1", type: "CREDIT", reason: "TOPUP", amount: 0, createdById: "f1" })).rejects.toBeInstanceOf(BadRequestException);
  });
  it("rejects a reason/type mismatch (penalty must be DEBIT)", async () => {
    await expect(service.applyEntry({ userId: "u1", type: "CREDIT", reason: "PENALTY_FAILED_DELIVERY", amount: 10, createdById: "f1" })).rejects.toBeInstanceOf(BadRequestException);
  });
  it("credits: balanceAfter = before + amount, persists entry + new balance", async () => {
    (prisma as any).$queryRaw.mockResolvedValue([{ balance: 100 }]);
    const res = await service.applyEntry({ userId: "u1", type: "CREDIT", reason: "CASHBACK", amount: 50, createdById: "f1" });
    expect(res.balanceAfter).toBe(150);
    expect(prisma.walletTransaction.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: "CREDIT", amount: 50, balanceBefore: 100, balanceAfter: 150 }) }));
    expect(prisma.customerWallet.update).toHaveBeenCalledWith({ where: { id: "w1" }, data: { balance: 150 } });
  });
  it("debits below zero (negative balance allowed)", async () => {
    (prisma as any).$queryRaw.mockResolvedValue([{ balance: 20 }]);
    const res = await service.applyEntry({ userId: "u1", type: "DEBIT", reason: "PENALTY_FAILED_DELIVERY", amount: 50, createdById: "SYSTEM" });
    expect(res.balanceAfter).toBe(-30);
  });

  it("applyEntryTx defends itself against bad input (callable directly)", async () => {
    await expect(
      service.applyEntryTx(prisma as any, "w1", { type: "CREDIT", reason: "TOPUP", amount: 0, createdById: "f1" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.applyEntryTx(prisma as any, "w1", { type: "CREDIT", reason: "PENALTY_FAILED_DELIVERY", amount: 10, createdById: "f1" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.walletTransaction.create).not.toHaveBeenCalled();
  });
});

describe("WalletService.getBalance", () => {
  it("returns 0 for a brand-new wallet", async () => {
    const prisma = mockPrisma();
    prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
    const service = new WalletService(prisma as any);
    expect(await service.getBalance("u1")).toBe(0);
  });
});

describe("WalletService manual entries", () => {
  let prisma: any;
  let service: WalletService;
  beforeEach(() => {
    prisma = createMockPrisma(["customerWallet", "walletTransaction", "walletTopup", "systemSetting", "activityLog", "notification", "user", "businessMember", "walletAdjustmentRequest"]);
    prisma.$transaction = jest.fn((cb: any) => cb(prisma));
    prisma.$queryRaw = jest.fn().mockResolvedValue([{ balance: 0 }]);
    prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
    prisma.walletTransaction.create.mockImplementation(({ data }: any) => ({ id: "t1", ...data }));
    prisma.customerWallet.update.mockResolvedValue({});
    service = new WalletService(prisma as any);
  });
  it("manualCredit requires a non-empty note", async () => {
    await expect(service.manualCredit("u1", { amount: 10, reason: "COMPENSATION", note: "  " }, "f1")).rejects.toBeInstanceOf(BadRequestException);
  });
  it("manualDebit rejects a credit-only reason", async () => {
    await expect(service.manualDebit("u1", { amount: 10, reason: "CASHBACK" as any, note: "x" }, "f1")).rejects.toBeInstanceOf(BadRequestException);
  });
  it("manualCredit posts a CREDIT entry with the note as description", async () => {
    prisma.$queryRaw.mockResolvedValue([{ balance: 0 }]);
    const res: any = await service.manualCredit("u1", { amount: 25, reason: "CASHBACK", note: "loyalty" }, "f1");
    expect(res.balanceAfter).toBe(25);
    expect(prisma.walletTransaction.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: "CREDIT", reason: "CASHBACK", description: "loyalty", createdById: "f1" }) }));
  });
  it("caps manual entries at the default 50,000 EGP ceiling", async () => {
    await expect(
      service.manualCredit("u1", { amount: 50_001, reason: "CASHBACK", note: "big" }, "f1"),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.manualDebit("u1", { amount: 50_001, reason: "ADJUSTMENT", note: "big" }, "f1"),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.walletTransaction.create).not.toHaveBeenCalled();
  });
  it("honours the wallet_manual_entry_max system setting", async () => {
    prisma.systemSetting.findUnique.mockResolvedValue({ key: "wallet_manual_entry_max", value: "100" });
    await expect(
      service.manualCredit("u1", { amount: 101, reason: "CASHBACK", note: "x" }, "f1"),
    ).rejects.toBeInstanceOf(BadRequestException);
    const res: any = await service.manualCredit("u1", { amount: 99, reason: "CASHBACK", note: "x" }, "f1");
    expect(res.balanceAfter).toBe(99);
  });
});

describe("WalletService.getWalletSummary / getTransactions", () => {
  let prisma: any;
  let service: WalletService;
  beforeEach(() => {
    prisma = createMockPrisma(["customerWallet", "walletTransaction", "walletTopup", "systemSetting", "activityLog", "notification", "user", "businessMember", "walletAdjustmentRequest"]);
    prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: -30, currency: "EGP" });
    service = new WalletService(prisma as any);
  });
  it("summary exposes balance + isInDebt", async () => {
    const s = await service.getWalletSummary("u1");
    expect(s.balance).toBe(-30);
    expect(s.isInDebt).toBe(true);
    expect(s.currency).toBe("EGP");
  });
  it("getTransactions paginates by walletId", async () => {
    prisma.walletTransaction.findMany.mockResolvedValue([{ id: "t1" }]);
    prisma.walletTransaction.count.mockResolvedValue(1);
    const res = await service.getTransactions("u1", 1, 20);
    expect(prisma.walletTransaction.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { walletId: "w1" }, orderBy: { createdAt: "desc" }, skip: 0, take: 20 }));
    expect(res.total).toBe(1);
    expect(res.data).toHaveLength(1);
  });
});

describe("WalletService.reconcile", () => {
  let prisma: any;
  let service: WalletService;
  beforeEach(() => {
    prisma = createMockPrisma(["customerWallet", "walletTransaction", "walletTopup", "systemSetting", "activityLog", "notification", "user", "businessMember", "walletAdjustmentRequest"]);
    service = new WalletService(prisma as any);
  });
  it("reports consistent when cached balance equals sum(CREDIT) - sum(DEBIT)", async () => {
    prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 70 });
    prisma.walletTransaction.findMany.mockResolvedValue([
      { type: "CREDIT", amount: 100 },
      { type: "DEBIT", amount: 30 },
    ]);
    const res = await service.reconcile("u1");
    expect(res.cached).toBe(70);
    expect(res.computed).toBe(70);
    expect(res.consistent).toBe(true);
  });
  it("reports inconsistent when the cached balance drifts from the ledger sum", async () => {
    prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 999 });
    prisma.walletTransaction.findMany.mockResolvedValue([{ type: "CREDIT", amount: 100 }]);
    const res = await service.reconcile("u1");
    expect(res.computed).toBe(100);
    expect(res.consistent).toBe(false);
  });
});
