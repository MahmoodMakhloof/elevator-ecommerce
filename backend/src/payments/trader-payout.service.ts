import { Injectable, Logger, NotFoundException, BadRequestException } from "@nestjs/common";
import { FinancialService } from "./financial.service";
import { FinancialTransferService } from "./financial-transfer.service";

@Injectable()
export class TraderPayoutService {
  private readonly logger = new Logger(TraderPayoutService.name);

  constructor(
    private financialService: FinancialService,
    private financialTransferService: FinancialTransferService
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
   */
  async createPayoutByAdmin(params: {
    traderId: string;
    amount: number;
    receiptImage?: string;
    notes?: string;
    createdBy: string;
  }): Promise<any> {
    const { traderId, amount, receiptImage, notes, createdBy } = params;

    // Validate trader balance before initiating payout
    const balance = await this.calculateTraderBalance(traderId);
    if (amount > balance.netBalance) {
      throw new BadRequestException(
        `Amount ${amount} exceeds available balance ${balance.netBalance}`
      );
    }

    const transfer = await this.financialTransferService.createPayoutTransfer({
      traderId,
      amount,
      currency: "EGP",
      method: "CASH",
      referenceNote: notes,
      attachmentUrl: receiptImage,
      initiatedByUserId: createdBy,
    });

    this.logger.log(
      `Payout transfer created by admin ${createdBy} for trader ${traderId}: ${amount} EGP`
    );

    return transfer;
  }

  /**
   * Request payout by trader
   */
  async requestPayoutByTrader(params: {
    traderId: string;
    amount: number;
    notes?: string;
    requestedBy: string;
  }): Promise<any> {
    const { traderId, amount, notes, requestedBy } = params;

    // Validate trader balance before initiating payout request
    const balance = await this.calculateTraderBalance(traderId);
    if (amount > balance.netBalance) {
      throw new BadRequestException(
        `Amount ${amount} exceeds available balance ${balance.netBalance}`
      );
    }

    const transfer = await this.financialTransferService.createPayoutTransfer({
      traderId,
      amount,
      currency: "EGP",
      method: "CASH",
      referenceNote: notes || `Payout request from trader`,
      initiatedByUserId: requestedBy,
    });

    this.logger.log(`Payout requested by trader ${traderId}: ${amount} EGP`);

    return transfer;
  }

  /**
   * Confirm payout by trader
   */
  async confirmPayoutByTrader(params: {
    transferId: string;
    confirmedBy: string;
  }): Promise<any> {
    const { transferId, confirmedBy } = params;

    const transfer = await this.financialTransferService.getTransferById(transferId);

    if (!transfer) {
      throw new NotFoundException("Transfer not found");
    }

    if (transfer.direction !== "PAYOUT") {
      throw new BadRequestException("Transfer is not a payout");
    }

    if (!transfer.traderId) {
      throw new BadRequestException("Transfer is not linked to a trader");
    }

    if (transfer.trader.user?.id && transfer.trader.user.id !== confirmedBy) {
      throw new BadRequestException("You can only confirm payouts for your own account");
    }

    // Receiver must confirm (toUserId is trader)
    if (transfer.toUserId !== confirmedBy) {
      throw new BadRequestException("User mismatch for payout confirmation");
    }

    const updatedTransfer = await this.financialTransferService.confirmTransfer({
      transferId,
      confirmedByUserId: confirmedBy,
    });

    this.logger.log(
      `Payout confirmed by trader ${transfer.traderId}: ${transferId}, amount: ${transfer.amount} ${transfer.currency}`
    );

    return updatedTransfer;
  }

  /**
   * Get trader payout history
   */
  async getTraderPayoutHistory(traderId: string): Promise<any[]> {
    return this.financialTransferService.getTraderTransfers(traderId, {
      direction: "PAYOUT",
    });
  }

  /**
   * Get pending payouts (for admins)
   */
  async getPendingPayouts(): Promise<any[]> {
    return this.financialTransferService.getPendingTransfers({ direction: "PAYOUT" });
  }

  /**
   * Upload receipt image for existing payout
   */
  async uploadReceiptImage(paymentId: string, receiptImageUrl: string): Promise<any> {
    return this.financialTransferService.updateTransferAttachment(paymentId, receiptImageUrl);
  }

  /**
   * Create trader-to-platform payment (commission payment)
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
    const { traderId, amount, commissionAmount, receiptImage, notes, createdBy } = params;

    // Validate commission amount matches
    if (Math.abs(amount - commissionAmount) > 0.01) {
      throw new BadRequestException(
        `Payment amount ${amount} must match commission amount ${commissionAmount}`
      );
    }

    // Get trader commission owed
    const commissionOwed = await this.financialService.getTraderCommissionOwed(traderId);

    // Validate amount doesn't exceed commission owed
    if (amount > commissionOwed.totalOwed) {
      throw new BadRequestException(
        `Amount ${amount} exceeds commission owed ${commissionOwed.totalOwed}`
      );
    }

    const transfer = await this.financialTransferService.createPayinTransfer({
      traderId,
      amount,
      currency: "EGP",
      method: "CASH",
      referenceNote: notes || `Commission payment from trader`,
      attachmentUrl: receiptImage,
      initiatedByUserId: createdBy,
    });

    this.logger.log(
      `Commission payment transfer created by admin ${createdBy} from trader ${traderId}: ${amount} EGP`
    );

    return transfer;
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
    const { traderId, amount, commissionAmount, receiptImage, notes, requestedBy } = params;

    // Validate commission amount matches
    if (Math.abs(amount - commissionAmount) > 0.01) {
      throw new BadRequestException(
        `Payment amount ${amount} must match commission amount ${commissionAmount}`
      );
    }

    // Validate amount doesn't exceed commission owed
    const commissionOwed = await this.financialService.getTraderCommissionOwed(traderId);
    if (amount > commissionOwed.totalOwed) {
      throw new BadRequestException(
        `Amount ${amount} exceeds commission owed ${commissionOwed.totalOwed}`
      );
    }

    const transfer = await this.financialTransferService.createPayinTransfer({
      traderId,
      amount,
      currency: "EGP",
      method: "CASH",
      referenceNote: notes || `Commission payment request from trader`,
      attachmentUrl: receiptImage,
      initiatedByUserId: requestedBy,
    });

    this.logger.log(`Commission payment requested by trader ${traderId}: ${amount} EGP`);

    return transfer;
  }

  /**
   * SETTLEMENT ORCHESTRATOR
   * Initiates settlement based on trader balance (following workflow diagram)
   * - If balance > 0: Trader owes platform → Create PAYIN transfer (admin confirms)
   * - If balance < 0: Platform owes trader → Create PAYOUT transfer (trader confirms)
   * - If balance === 0: No settlement needed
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
    const { traderId, notes, initiatedBy, attachmentUrl } = params;

    this.logger.log(`[WORKFLOW - SETTLEMENT] Starting settlement for trader ${traderId}`);

    // Step 1: Calculate trader balance from last settlement
    const balance = await this.calculateTraderBalance(traderId);

    this.logger.log(
      `[WORKFLOW - SETTLEMENT] Trader ${traderId} balance calculated | Payable (ليه): ${balance.payable} EGP | Receivable (عليه): ${balance.receivable} EGP | Net Balance: ${balance.netBalance} EGP`
    );

    // Step 2: Decision tree based on balance
    if (Math.abs(balance.netBalance) < 0.01) {
      // Balance is essentially zero (within 1 cent)
      this.logger.log(`[WORKFLOW - SETTLEMENT] No settlement needed for trader ${traderId} (balance ≈ 0)`);
      return {
        settlementNeeded: false,
        balance,
        message: "No settlement needed - balance is zero",
      };
    }

    let transfer: any;
    let direction: "PAYIN" | "PAYOUT";

    if (balance.netBalance > 0) {
      // Trader balance > 0: Platform owes trader → Create PAYOUT transfer
      direction = "PAYOUT";
      this.logger.log(
        `[WORKFLOW - SETTLEMENT] Platform owes trader ${traderId}: ${balance.netBalance} EGP → Creating PAYOUT transfer (trader must confirm)`
      );

      transfer = await this.financialTransferService.createPayoutTransfer({
        traderId,
        amount: balance.netBalance,
        currency: "EGP",
        method: "CASH",
        referenceNote: notes || `Settlement payout for trader (Balance: ${balance.netBalance} EGP)`,
        attachmentUrl,
        initiatedByUserId: initiatedBy,
      });

      this.logger.log(
        `[WORKFLOW - SETTLEMENT] PAYOUT transfer created: ${transfer.id} | Amount: ${balance.netBalance} EGP | Status: PENDING_CONFIRMATION (awaiting trader confirmation)`
      );
    } else {
      // Trader balance < 0: Trader owes platform → Create PAYIN transfer
      direction = "PAYIN";
      const amountOwed = Math.abs(balance.netBalance);

      this.logger.log(
        `[WORKFLOW - SETTLEMENT] Trader ${traderId} owes platform: ${amountOwed} EGP → Creating PAYIN transfer (admin must confirm)`
      );

      transfer = await this.financialTransferService.createPayinTransfer({
        traderId,
        amount: amountOwed,
        currency: "EGP",
        method: "CASH",
        referenceNote: notes || `Settlement payment from trader (Balance: ${amountOwed} EGP)`,
        attachmentUrl,
        initiatedByUserId: initiatedBy,
      });

      this.logger.log(
        `[WORKFLOW - SETTLEMENT] PAYIN transfer created: ${transfer.id} | Amount: ${amountOwed} EGP | Status: PENDING_CONFIRMATION (awaiting admin confirmation)`
      );
    }

    return {
      settlementNeeded: true,
      direction,
      transfer,
      balance,
      message: `Settlement initiated: ${direction} transfer created for ${Math.abs(balance.netBalance)} EGP`,
    };
  }
}

