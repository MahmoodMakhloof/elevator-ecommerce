import { Injectable, Logger, NotFoundException, BadRequestException } from "@nestjs/common";
import { FinancialService } from "./financial.service";

@Injectable()
export class TraderPayoutService {
  private readonly logger = new Logger(TraderPayoutService.name);

  constructor(
    private financialService: FinancialService
  ) {}

  /**
   * Calculate trader balance (payable - receivable)
   */
  async calculateTraderBalance(traderId: string): Promise<{
    payable: number;
    receivable: number;
    netBalance: number;
    breakdown: Array<{
      subOrderId: string;
      orderNumber: string;
      subOrderTotal: number;
      adminMargin: number;
      internalPrice: number;
      status: string;
    }>;
  }> {
    const balance = await this.financialService.getTraderBalance(traderId);
    const breakdown = await this.financialService.getTraderBalanceBreakdown(traderId);

    return {
      payable: balance.payable,
      receivable: balance.receivable,
      netBalance: balance.netBalance,
      breakdown: breakdown.map((item) => ({
        subOrderId: item.subOrderId,
        orderNumber: item.orderNumber,
        subOrderTotal: item.subOrderTotal,
        adminMargin: item.adminMargin,
        internalPrice: item.subOrderTotal - item.adminMargin,
        status: item.status,
      })),
    };
  }

  /**
   * Create payout by admin (with receipt image)
   * DEPRECATED: Financial transfers removed from system
   */
  async createPayoutByAdmin(params: {
    traderId: string;
    amount: number;
    receiptImage?: string;
    notes?: string;
    createdBy: string;
  }): Promise<any> {
    throw new BadRequestException("Financial transfers are no longer supported. Use ledger entries instead.");
  }

  /**
   * Request payout by trader
   * DEPRECATED: Financial transfers removed from system
   */
  async requestPayoutByTrader(params: {
    traderId: string;
    amount: number;
    notes?: string;
    requestedBy: string;
  }): Promise<any> {
    throw new BadRequestException("Financial transfers are no longer supported. Use ledger entries instead.");
  }

  /**
   * Confirm payout by trader
   * DEPRECATED: Financial transfers removed from system
   */
  async confirmPayoutByTrader(params: {
    transferId: string;
    confirmedBy: string;
  }): Promise<any> {
    throw new BadRequestException("Financial transfers are no longer supported. Use ledger entries instead.");
  }

  /**
   * Get trader payout history
   * DEPRECATED: Financial transfers removed from system
   */
  async getTraderPayoutHistory(traderId: string): Promise<any[]> {
    return [];
  }

  /**
   * Get pending payouts (for admins)
   * DEPRECATED: Financial transfers removed from system
   */
  async getPendingPayouts(): Promise<any[]> {
    return [];
  }

  /**
   * Upload receipt image for existing payout
   * DEPRECATED: Financial transfers removed from system
   */
  async uploadReceiptImage(paymentId: string, receiptImageUrl: string): Promise<any> {
    throw new BadRequestException("Financial transfers are no longer supported. Use ledger entries instead.");
  }

  /**
   * Create trader-to-platform payment (commission payment)
   * DEPRECATED: Financial transfers removed from system
   */
  async createTraderToPlatformPayment(params: {
    traderId: string;
    amount: number;
    commissionAmount: number;
    orderId?: string;
    subOrderId?: string;
    receiptImage?: string;
    notes?: string;
    createdBy: string;
  }): Promise<any> {
    throw new BadRequestException("Financial transfers are no longer supported. Use ledger entries instead.");
  }

  /**
   * Process commission payment for SubOrders
   * Calculates commission from SubOrders and creates payment
   */
  async processCommissionPayment(params: {
    traderId: string;
    subOrderIds?: string[]; // If provided, only process these SubOrders
    receiptImage?: string;
    notes?: string;
    createdBy: string;
  }): Promise<any> {
    const { traderId, subOrderIds, receiptImage, notes, createdBy } = params;

    // Get commission owed breakdown
    const commissionOwed = await this.financialService.getTraderCommissionOwed(traderId, subOrderIds);

    if (commissionOwed.totalOwed <= 0) {
      throw new BadRequestException("No commission owed for this trader");
    }

    // Create payment for total commission
    return this.createTraderToPlatformPayment({
      traderId,
      amount: commissionOwed.totalOwed,
      commissionAmount: commissionOwed.totalOwed,
      receiptImage,
      notes: notes || `Commission payment for ${commissionOwed.breakdown.length} SubOrder(s)`,
      createdBy,
    });
  }

  /**
   * Request commission payment by trader (trader initiates payment to platform)
   * DEPRECATED: Financial transfers removed from system
   */
  async requestCommissionPaymentByTrader(params: {
    traderId: string;
    amount: number;
    commissionAmount: number;
    orderId?: string;
    subOrderId?: string;
    receiptImage?: string;
    notes?: string;
    requestedBy: string;
  }): Promise<any> {
    throw new BadRequestException("Financial transfers are no longer supported. Use ledger entries instead.");
  }

  /**
   * SETTLEMENT ORCHESTRATOR
   * DEPRECATED: Financial transfers removed from system
   * Returns balance information only
   */
  async initiateSettlement(params: {
    traderId: string;
    notes?: string;
    initiatedBy: string;
    attachmentUrl?: string;
  }): Promise<{
    settlementNeeded: boolean;
    direction?: "PAYIN" | "PAYOUT";
    transfer?: any;
    balance: {
      payable: number;
      receivable: number;
      netBalance: number;
    };
    message: string;
  }> {
    const { traderId } = params;

    this.logger.log(`[WORKFLOW - SETTLEMENT] Starting settlement for trader ${traderId}`);

    // Calculate trader balance
    const balance = await this.calculateTraderBalance(traderId);

    this.logger.log(
      `[WORKFLOW - SETTLEMENT] Trader ${traderId} balance calculated | Payable (ليه): ${balance.payable} EGP | Receivable (عليه): ${balance.receivable} EGP | Net Balance: ${balance.netBalance} EGP`
    );

    // Return balance info only (no transfer creation)
    return {
      settlementNeeded: Math.abs(balance.netBalance) >= 0.01,
      balance,
      message: `Balance calculated. Financial transfers are no longer supported. Use ledger entries for tracking.`,
    };
  }
}

