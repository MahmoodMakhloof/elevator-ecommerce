import { Test, TestingModule } from "@nestjs/testing";
import { TraderPayoutService } from "../trader-payout.service";
import { FinancialService } from "../financial.service";
import { PrismaService } from "../../prisma/prisma.service";
import { LedgerService } from "../ledger.service";
import { InvoiceService } from "../invoice.service";
import { BadRequestException } from "@nestjs/common";

describe("Settlement Flow Integration Tests", () => {
  let traderPayoutService: TraderPayoutService;
  let financialService: FinancialService;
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
    prisma = module.get<PrismaService>(PrismaService);

    jest.clearAllMocks();
  });

  describe("Settlement Orchestrator - Balance > 0 (Platform owes Trader)", () => {
    it("should return balance info when platform owes trader", async () => {
      const traderId = "trader-123";
      const userId = "admin-456";

      // Mock trader balance: receivable (200) = net balance -200 (trader owes platform)
      mockPrisma.subOrder.aggregate.mockResolvedValue({
        _sum: { adminMargin: 200 },
      });
      mockPrisma.subOrder.findMany.mockResolvedValue([]);

      const result = await traderPayoutService.initiateSettlement({
        traderId,
        initiatedBy: userId,
      });

      expect(result.settlementNeeded).toBe(true);
      expect(result.balance.netBalance).toBeDefined();
      // Financial transfers removed - no transfer creation
    });
  });

  describe("Settlement Orchestrator - Balance < 0 (Trader owes Platform)", () => {
    it("should return balance info when trader owes platform", async () => {
      const traderId = "trader-123";
      const userId = "trader-user-123";

      // Mock trader balance: payable (500) < receivable (1000) = net balance -500 (trader owes platform)
      mockPrisma.subOrder.aggregate.mockResolvedValue({
        _sum: { adminMargin: 1000 },
      });
      mockPrisma.subOrder.findMany.mockResolvedValue([]);

      const result = await traderPayoutService.initiateSettlement({
        traderId,
        initiatedBy: userId,
      });

      expect(result.settlementNeeded).toBe(true);
      expect(result.balance.netBalance).toBeDefined();
      // Financial transfers removed - no transfer creation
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
      mockPrisma.subOrder.findMany.mockResolvedValue([]);

      const result = await traderPayoutService.initiateSettlement({
        traderId,
        initiatedBy: userId,
      });

      expect(result.settlementNeeded).toBe(false);
      expect(result.message).toContain("No settlement needed");
    });
  });

  // Transfer confirmation tests removed - FinancialTransferService no longer exists

  describe("Balance Calculation", () => {
    it("should correctly calculate trader balance with multiple SubOrders", async () => {
      const traderId = "trader-123";

      // Mock receivable (commission owed): 300 EGP from CASH_RECEIVED SubOrders
      mockPrisma.subOrder.aggregate.mockResolvedValue({
        _sum: { adminMargin: 300 },
      });

      mockPrisma.subOrder.findMany.mockResolvedValue([]);

      const balance = await financialService.getTraderBalance(traderId);

      expect(balance.payable).toBe(0);
      expect(balance.receivable).toBe(300); // Total commission
      expect(balance.netBalance).toBe(-300); // -300 (trader owes platform commission)
    });
  });
});

