import { BadRequestException } from "@nestjs/common";
import { WalletService } from "./wallet.service";
import { createMockPrisma } from "../../test/helpers/prisma.mock";

function mockPrisma() {
  const prisma = createMockPrisma(["customerWallet", "walletTransaction", "walletTopup"]);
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
});

describe("WalletService.getBalance", () => {
  it("returns 0 for a brand-new wallet", async () => {
    const prisma = mockPrisma();
    prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
    const service = new WalletService(prisma as any);
    expect(await service.getBalance("u1")).toBe(0);
  });
});
