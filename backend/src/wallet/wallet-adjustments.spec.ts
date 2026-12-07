import { ConflictException, ForbiddenException } from "@nestjs/common";
import { createMockPrisma } from "../../test/helpers/prisma.mock";
import { WalletService } from "./wallet.service";

/**
 * Security audit 2026-12-07 (MINOR 1): manual wallet entries are never posted
 * by the wallet owner or a related account, and above the approval threshold
 * (default 1000 EGP) they wait for a second staff approver.
 */
describe("WalletService — manual entry four-eyes", () => {
  let prisma: any;
  let wallet: WalletService;
  const PREV = process.env.WALLET_MANUAL_APPROVAL_THRESHOLD;

  const users: Record<string, any> = {
    fin: { phone: "+201000000001", loginPhone: null, traderProfile: null },
    cust: { phone: "+201000000002", loginPhone: "+201000000002", traderProfile: null },
    twin: { phone: "01000000001", loginPhone: null, traderProfile: null },
    owner: { phone: null, loginPhone: "+201000000009", traderProfile: { id: "biz1" } },
    admin2: { phone: null, loginPhone: null, traderProfile: null },
  };

  beforeEach(() => {
    delete process.env.WALLET_MANUAL_APPROVAL_THRESHOLD;
    prisma = createMockPrisma(["customerWallet", "walletTransaction", "systemSetting", "activityLog", "notification", "user", "businessMember", "walletAdjustmentRequest"]);
    prisma.user.findUnique.mockImplementation(async ({ where }: any) => users[where.id] ?? null);
    prisma.businessMember.count.mockResolvedValue(0);
    prisma.systemSetting.findUnique.mockResolvedValue(null);
    prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "cust", balance: 0 });
    prisma.$queryRaw.mockResolvedValue([{ balance: 0 }]);
    prisma.walletTransaction.findUnique.mockResolvedValue(null);
    prisma.walletTransaction.create.mockImplementation(async ({ data }: any) => ({ id: "tx1", ...data }));
    prisma.customerWallet.update.mockResolvedValue({});
    prisma.walletAdjustmentRequest.create.mockImplementation(async ({ data }: any) => ({ id: "req1", ...data }));
    wallet = new WalletService(prisma);
  });
  afterEach(() => {
    if (PREV === undefined) delete process.env.WALLET_MANUAL_APPROVAL_THRESHOLD;
    else process.env.WALLET_MANUAL_APPROVAL_THRESHOLD = PREV;
  });

  it("refuses an entry on the actor's own wallet", async () => {
    await expect(wallet.manualCredit("fin", { amount: 10, reason: "CASHBACK", note: "x" }, "fin")).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("refuses an entry on an account sharing the actor's phone (any formatting)", async () => {
    await expect(wallet.manualCredit("twin", { amount: 10, reason: "CASHBACK", note: "x" }, "fin")).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("refuses an entry between a business owner and a team member", async () => {
    prisma.businessMember.count.mockResolvedValue(1);
    await expect(wallet.manualCredit("owner", { amount: 10, reason: "CASHBACK", note: "x" }, "fin")).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("posts at or below the threshold at once", async () => {
    const res: any = await wallet.manualCredit("cust", { amount: 1000, reason: "CASHBACK", note: "x" }, "fin");
    expect(res.pending).toBeUndefined();
    expect(prisma.walletTransaction.create).toHaveBeenCalledTimes(1);
    expect(prisma.walletAdjustmentRequest.create).not.toHaveBeenCalled();
  });

  it("parks an entry above the threshold (default 1000) as PENDING; no money moves", async () => {
    const res: any = await wallet.manualDebit("cust", { amount: 1000.01, reason: "ADJUSTMENT", note: "x" }, "fin");
    expect(res).toMatchObject({ pending: true, requestId: "req1", status: "PENDING" });
    expect(prisma.walletTransaction.create).not.toHaveBeenCalled();
  });

  it("the threshold is configurable (setting, then env)", async () => {
    process.env.WALLET_MANUAL_APPROVAL_THRESHOLD = "50";
    expect(await wallet.approvalThreshold()).toBe(50);
    prisma.systemSetting.findUnique.mockImplementation(async ({ where }: any) => (where.key === "wallet_manual_approval_threshold" ? { value: "200" } : null));
    expect(await wallet.approvalThreshold()).toBe(200);
  });

  describe("approval", () => {
    const pending = { id: "req1", targetUserId: "cust", type: "CREDIT", reason: "COMPENSATION", amount: 5000, note: "refund", reference: null, requestedById: "fin", status: "PENDING" };

    it("the requester cannot approve their own request", async () => {
      prisma.walletAdjustmentRequest.findUnique.mockResolvedValue(pending);
      await expect(wallet.approveAdjustment("req1", { id: "fin", role: "ADMIN" })).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("FINANCE cannot approve; an admin or a superadmin can", async () => {
      prisma.walletAdjustmentRequest.findUnique.mockResolvedValue(pending);
      await expect(wallet.approveAdjustment("req1", { id: "admin2", role: "FINANCE" })).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("an independent admin approves: claim and ledger entry in one transaction, keyed adj:<id>", async () => {
      prisma.walletAdjustmentRequest.findUnique.mockResolvedValue(pending);
      prisma.walletAdjustmentRequest.updateMany.mockResolvedValue({ count: 1 });
      prisma.walletAdjustmentRequest.update.mockResolvedValue({});
      const res: any = await wallet.approveAdjustment("req1", { id: "admin2", role: "ADMIN" });
      expect(res.status).toBe("APPROVED");
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.walletTransaction.create.mock.calls[0][0].data.idempotencyKey).toBe("adj:req1");
      expect(prisma.walletAdjustmentRequest.updateMany).toHaveBeenCalledWith({
        where: { id: "req1", status: "PENDING" },
        data: { status: "APPROVED", decidedById: "admin2", decidedAt: expect.any(Date) },
      });
    });

    it("a request decided concurrently posts nothing", async () => {
      prisma.walletAdjustmentRequest.findUnique.mockResolvedValue(pending);
      prisma.walletAdjustmentRequest.updateMany.mockResolvedValue({ count: 0 });
      await expect(wallet.approveAdjustment("req1", { id: "admin2", role: "ADMIN" })).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.walletTransaction.create).not.toHaveBeenCalled();
    });

    it("rejecting needs a pending request", async () => {
      prisma.walletAdjustmentRequest.updateMany.mockResolvedValue({ count: 0 });
      await expect(wallet.rejectAdjustment("req1", { id: "admin2", role: "ADMIN" })).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
