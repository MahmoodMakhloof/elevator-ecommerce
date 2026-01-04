import { Test, TestingModule } from "@nestjs/testing";
import { TraderPayoutService } from "../trader-payout.service";
import { FinancialService } from "../financial.service";
import { FinancialTransferService } from "../financial-transfer.service";
import { PrismaService } from "../../prisma/prisma.service";
import { LedgerService } from "../ledger.service";
import { InvoiceService } from "../invoice.service";
import { BadRequestException } from "@nestjs/common";

describe("Settlement Flow Integration Tests", () => {
  let traderPayoutService: TraderPayoutService;
  let financialService: FinancialService;
  let financialTransferService: FinancialTransferService;
  let prisma: PrismaService;

  const mockPrisma = {
    traderProfile: {
      findUnique: jest.fn(),
    },
    subOrder: {
      findMany: jest.fn(),
      aggregate: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    financialTransfer: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    financialAuditLog: {
      create: jest.fn(),
    },
    invoice: {
      create: jest.fn(),
      findFirst: jest.fn(),
    },
    $transaction: jest.fn((callback) => callback(mockPrisma)),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TraderPayoutService,
        FinancialService,
        FinancialTransferService,
        LedgerService,
        InvoiceService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();

    traderPayoutService = module.get<TraderPayoutService>(TraderPayoutService);
    financialService = module.get<FinancialService>(FinancialService);
    financialTransferService = module.get<FinancialTransferService>(FinancialTransferService);
    prisma = module.get<PrismaService>(PrismaService);

    jest.clearAllMocks();
  });

  describe("Settlement Orchestrator - Balance > 0 (Platform owes Trader)", () => {
    it("should create PAYOUT transfer when platform owes trader", async () => {
      const traderId = "trader-123";
      const userId = "admin-456";

      // Mock trader balance: payable (1000) > receivable (200) = net balance 800 (platform owes trader)
      mockPrisma.subOrder.aggregate.mockResolvedValue({
        _sum: { adminMargin: 200 },
      });
      mockPrisma.subOrder.findMany.mockResolvedValue([
        {
          order: { depositPaid: true, depositAmount: 1000 },
          hasDepositAllocated: true,
        },
      ]);

      // Mock trader profile
      mockPrisma.traderProfile.findUnique.mockResolvedValue({
        id: traderId,
        userId: "trader-user-123",
        user: { id: "trader-user-123", name: "Test Trader" },
      });

      // Mock platform user
      mockPrisma.user.findUnique.mockResolvedValue({
        id: "platform-user",
        role: "ADMIN",
      });

      // Mock transfer creation
      mockPrisma.financialTransfer.create.mockResolvedValue({
        id: "transfer-789",
        direction: "PAYOUT",
        amount: 800,
        status: "PENDING_CONFIRMATION",
      });

      const result = await traderPayoutService.initiateSettlement({
        traderId,
        initiatedBy: userId,
      });

      expect(result.settlementNeeded).toBe(true);
      expect(result.direction).toBe("PAYOUT");
      expect(result.balance.netBalance).toBe(800);
      expect(mockPrisma.financialTransfer.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            direction: "PAYOUT",
            amount: 800,
          }),
        })
      );
    });
  });

  describe("Settlement Orchestrator - Balance < 0 (Trader owes Platform)", () => {
    it("should create PAYIN transfer when trader owes platform", async () => {
      const traderId = "trader-123";
      const userId = "trader-user-123";

      // Mock trader balance: payable (500) < receivable (1000) = net balance -500 (trader owes platform)
      mockPrisma.subOrder.aggregate.mockResolvedValue({
        _sum: { adminMargin: 1000 },
      });
      mockPrisma.subOrder.findMany.mockResolvedValue([
        {
          order: { depositPaid: true, depositAmount: 500 },
          hasDepositAllocated: true,
        },
      ]);

      // Mock trader profile
      mockPrisma.traderProfile.findUnique.mockResolvedValue({
        id: traderId,
        userId: "trader-user-123",
        user: { id: "trader-user-123", name: "Test Trader" },
      });

      // Mock platform user
      mockPrisma.user.findUnique.mockResolvedValue({
        id: "platform-user",
        role: "ADMIN",
      });

      // Mock transfer creation
      mockPrisma.financialTransfer.create.mockResolvedValue({
        id: "transfer-789",
        direction: "PAYIN",
        amount: 500,
        status: "PENDING_CONFIRMATION",
      });

      const result = await traderPayoutService.initiateSettlement({
        traderId,
        initiatedBy: userId,
      });

      expect(result.settlementNeeded).toBe(true);
      expect(result.direction).toBe("PAYIN");
      expect(result.balance.netBalance).toBe(-500);
      expect(mockPrisma.financialTransfer.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            direction: "PAYIN",
            amount: 500,
          }),
        })
      );
    });
  });

  describe("Settlement Orchestrator - Balance = 0", () => {
    it("should return no settlement needed when balance is zero", async () => {
      const traderId = "trader-123";
      const userId = "admin-456";

      // Mock trader balance: payable (1000) = receivable (1000) = net balance 0
      mockPrisma.subOrder.aggregate.mockResolvedValue({
        _sum: { adminMargin: 1000 },
      });
      mockPrisma.subOrder.findMany.mockResolvedValue([
        {
          order: { depositPaid: true, depositAmount: 1000 },
          hasDepositAllocated: true,
        },
      ]);

      const result = await traderPayoutService.initiateSettlement({
        traderId,
        initiatedBy: userId,
      });

      expect(result.settlementNeeded).toBe(false);
      expect(result.message).toContain("No settlement needed");
      expect(mockPrisma.financialTransfer.create).not.toHaveBeenCalled();
    });
  });

  describe("Transfer Confirmation Flow", () => {
    it("should auto-create invoice when PAYOUT transfer is confirmed by trader", async () => {
      const transferId = "transfer-123";
      const traderId = "trader-456";
      const traderUserId = "trader-user-789";

      // Mock transfer
      mockPrisma.financialTransfer.findUnique.mockResolvedValue({
        id: transferId,
        direction: "PAYOUT",
        amount: 800,
        status: "PENDING_CONFIRMATION",
        traderId,
        fromUserId: "platform-user",
        toUserId: traderUserId,
        trader: {
          id: traderId,
          userId: traderUserId,
          user: { id: traderUserId, name: "Test Trader" },
        },
        invoiceLinks: [],
      });

      // Mock confirming user
      mockPrisma.user.findUnique.mockResolvedValue({
        id: traderUserId,
        role: "TRADER",
      });

      // Mock transfer update
      mockPrisma.financialTransfer.update.mockResolvedValue({
        id: transferId,
        status: "CONFIRMED",
      });

      // Mock invoice creation
      mockPrisma.invoice.findFirst.mockResolvedValue(null);
      mockPrisma.invoice.create.mockResolvedValue({
        id: "invoice-123",
        invoiceNumber: "PAYOUT-2026-000001",
        invoiceType: "TRADER_PAYOUT",
      });

      // Mock balance breakdown
      mockPrisma.subOrder.findMany.mockResolvedValue([
        {
          id: "suborder-1",
          orderId: "order-1",
          status: "CASH_RECEIVED",
          adminMargin: 200,
          order: { orderNumber: "ORD-001" },
        },
      ]);

      await financialTransferService.confirmTransfer({
        transferId,
        confirmedByUserId: traderUserId,
      });

      expect(mockPrisma.financialTransfer.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: transferId },
          data: expect.objectContaining({
            status: "CONFIRMED",
            confirmedBy: traderUserId,
          }),
        })
      );

      // Invoice should be created automatically
      expect(mockPrisma.invoice.create).toHaveBeenCalled();
    });

    it("should auto-create invoice when PAYIN transfer is confirmed by admin", async () => {
      const transferId = "transfer-123";
      const traderId = "trader-456";
      const adminUserId = "admin-789";

      // Mock transfer
      mockPrisma.financialTransfer.findUnique.mockResolvedValue({
        id: transferId,
        direction: "PAYIN",
        amount: 500,
        status: "PENDING_CONFIRMATION",
        traderId,
        fromUserId: "trader-user",
        toUserId: "platform-user",
        trader: {
          id: traderId,
          userId: "trader-user",
          user: { id: "trader-user", name: "Test Trader" },
        },
        invoiceLinks: [],
      });

      // Mock confirming user (admin)
      mockPrisma.user.findUnique.mockResolvedValue({
        id: adminUserId,
        role: "ADMIN",
      });

      // Mock transfer update
      mockPrisma.financialTransfer.update.mockResolvedValue({
        id: transferId,
        status: "CONFIRMED",
      });

      // Mock invoice creation
      mockPrisma.invoice.findFirst.mockResolvedValue(null);
      mockPrisma.invoice.create.mockResolvedValue({
        id: "invoice-123",
        invoiceNumber: "COMM-2026-000001",
        invoiceType: "TRADER_TO_PLATFORM",
      });

      // Mock balance breakdown
      mockPrisma.subOrder.findMany.mockResolvedValue([
        {
          id: "suborder-1",
          orderId: "order-1",
          status: "CASH_RECEIVED",
          adminMargin: 500,
          order: { orderNumber: "ORD-001" },
        },
      ]);

      await financialTransferService.confirmTransfer({
        transferId,
        confirmedByUserId: adminUserId,
      });

      expect(mockPrisma.financialTransfer.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: transferId },
          data: expect.objectContaining({
            status: "CONFIRMED",
          }),
        })
      );

      // Invoice should be created automatically
      expect(mockPrisma.invoice.create).toHaveBeenCalled();
    });
  });

  describe("Balance Calculation", () => {
    it("should correctly calculate trader balance with multiple SubOrders", async () => {
      const traderId = "trader-123";

      // Mock receivable (commission owed): 300 EGP from CASH_RECEIVED SubOrders
      mockPrisma.subOrder.aggregate.mockResolvedValue({
        _sum: { adminMargin: 300 },
      });

      // Mock payable (deposits): 1500 EGP from allocated deposits
      mockPrisma.subOrder.findMany.mockResolvedValue([
        {
          order: { depositPaid: true, depositAmount: 1000 },
          hasDepositAllocated: true,
        },
        {
          order: { depositPaid: true, depositAmount: 500 },
          hasDepositAllocated: true,
        },
      ]);

      const balance = await financialService.getTraderBalance(traderId);

      expect(balance.payable).toBe(1500); // Total deposits
      expect(balance.receivable).toBe(300); // Total commission
      expect(balance.netBalance).toBe(1200); // 1500 - 300 = 1200 (platform owes trader)
    });
  });
});

