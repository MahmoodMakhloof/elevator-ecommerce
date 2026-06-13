import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { WalletTopupService } from "./wallet-topup.service";
import { WalletService } from "./wallet.service";
import { createMockPrisma } from "../../test/helpers/prisma.mock";

function setup() {
  const prisma: any = createMockPrisma(["customerWallet", "walletTopup", "walletTransaction", "systemSetting"]);
  prisma.$transaction = jest.fn((cb: any) => cb(prisma));
  prisma.$queryRaw = jest.fn().mockResolvedValue([{ balance: 0 }]);
  const wallet = new WalletService(prisma as any);
  const service = new WalletTopupService(prisma as any, wallet);
  prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
  return { prisma, service };
}

describe("WalletTopupService.createTopup", () => {
  it("rejects non-positive amount", async () => {
    const { service } = setup();
    await expect(service.createTopup("u1", { amount: 0, method: "BANK_TRANSFER" })).rejects.toBeInstanceOf(BadRequestException);
  });
  it("creates a PENDING topup with a unique referenceCode + company account", async () => {
    const { prisma, service } = setup();
    prisma.systemSetting.findUnique.mockResolvedValue({ key: "platform_bank_details", value: JSON.stringify({ bank: "X", iban: "EG..." }) });
    prisma.walletTopup.create.mockImplementation(({ data }: any) => ({ id: "tp1", status: "PENDING", ...data }));
    const res = await service.createTopup("u1", { amount: 5000, method: "INSTAPAY" });
    expect(res.topup.status).toBe("PENDING");
    expect(res.topup.referenceCode).toMatch(/^WALLET-/);
    expect(res.companyAccount).toEqual({ bank: "X", iban: "EG..." });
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
  it("moves PENDING -> RECEIPT_SUBMITTED", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", status: "PENDING", wallet: { userId: "u1" } });
    prisma.walletTopup.update.mockImplementation(({ data }: any) => ({ id: "tp1", ...data }));
    const res = await service.submitReceipt("u1", "tp1", { proofImageUrl: "https://img/r.png" });
    expect(res.status).toBe("RECEIPT_SUBMITTED");
    expect(prisma.walletTopup.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "tp1" }, data: expect.objectContaining({ status: "RECEIPT_SUBMITTED", proofImageUrl: "https://img/r.png" }) }));
  });
});
