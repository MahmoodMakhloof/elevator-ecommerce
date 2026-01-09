import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { LedgerService } from "./ledger.service";
import { InvoiceService } from "./invoice.service";
import { PaymentsService } from "./payments.service";

@Injectable()
export class FinancialTransferService {
  private readonly logger = new Logger(FinancialTransferService.name);

  constructor(
    private prisma: PrismaService,
    private ledgerService: LedgerService,
    private invoiceService: InvoiceService,
    private paymentsService: PaymentsService
  ) {}

  /**
   * Create PAYOUT transfer (Platform → Trader)
   * Admin initiates, Trader must confirm
   */
  async createPayoutTransfer(params: {
    traderId: string;
    amount: number;
    currency?: string;
    method?: "BANK_TRANSFER" | "CASH" | "MOBILE_WALLET" | "OTHER";
    referenceNote?: string;
    attachmentUrl?: string;
    invoiceIds?: string[]; // Optional: link to invoices
    initiatedByUserId: string;
  }) {
    const {
      traderId,
      amount,
      currency = "EGP",
      method = "CASH",
      referenceNote,
      attachmentUrl,
      invoiceIds,
      initiatedByUserId,
    } = params;

    // Validate amount
    if (amount <= 0) {
      throw new BadRequestException("Amount must be greater than 0");
    }

    // Get trader and platform user
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      include: { user: true },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    const platformUser = await this.ledgerService.getPlatformUserId();
    
    // Verify platform user exists, if not use first admin user
    let platformUserId = platformUser;
    const platformUserRecord = await this.prisma.user.findUnique({
      where: { id: platformUser },
    });

    if (!platformUserRecord) {
      // Fallback: use first admin user
      const firstAdmin = await this.prisma.user.findFirst({
        where: { role: "ADMIN" },
      });
      
      if (!firstAdmin) {
        throw new NotFoundException("No admin user found. Please create an admin user first.");
      }
      
      platformUserId = firstAdmin.id;
      this.logger.warn(`Platform user ${platformUser} not found, using admin user ${platformUserId} instead`);
    }

    // Validate invoices if provided
    if (invoiceIds && invoiceIds.length > 0) {
      const invoices = await this.prisma.invoice.findMany({
        where: { id: { in: invoiceIds } },
      });

      if (invoices.length !== invoiceIds.length) {
        throw new NotFoundException("One or more invoices not found");
      }

      // Validate invoice totals don't exceed transfer amount
      const totalInvoiceAmount = invoices.reduce((sum, inv) => sum + inv.total, 0);
      if (totalInvoiceAmount > amount) {
        throw new BadRequestException(
          `Invoice total (${totalInvoiceAmount}) exceeds transfer amount (${amount})`
        );
      }
    }

    // Create transfer
    const transfer = await this.prisma.$transaction(async (tx: any) => {
      const newTransfer = await tx.financialTransfer.create({
        data: {
          direction: "PAYOUT",
          amount,
          currency,
          method,
          referenceNote,
          attachmentUrl,
          status: "PENDING_CONFIRMATION",
          initiatedBy: "ADMIN",
          initiatedByUserId,
          fromUserId: platformUserId,
          toUserId: trader.userId,
          traderId,
        },
      });

      // Create invoice links if provided
      if (invoiceIds && invoiceIds.length > 0) {
        const invoiceLinks = invoiceIds.map((invoiceId) => ({
          transferId: newTransfer.id,
          invoiceId,
          amount: 0, // Will be calculated or set explicitly
        }));

        // Get invoice amounts for proper allocation
        const invoices = await tx.invoice.findMany({
          where: { id: { in: invoiceIds } },
        });

        // Allocate amounts proportionally or use invoice total
        for (const link of invoiceLinks) {
          const invoice = invoices.find((inv) => inv.id === link.invoiceId);
          if (invoice) {
            link.amount = invoice.total;
          }
        }

        await tx.financialTransferInvoice.createMany({
          data: invoiceLinks,
        });
      }

      // Create audit log
      await tx.financialAuditLog.create({
        data: {
          transferId: newTransfer.id,
          action: "CREATED",
          performedBy: initiatedByUserId,
          newStatus: "PENDING_CONFIRMATION",
          notes: `PAYOUT transfer created: ${amount} ${currency} to trader ${trader.companyName}`,
        },
      });

      return newTransfer;
    });

    this.logger.log(
      `PAYOUT transfer created: ${transfer.id}, amount: ${amount} ${currency}, trader: ${traderId}`
    );

    // TODO: Send notification to trader

    return this.getTransferById(transfer.id);
  }

  /**
   * Create PAYIN transfer (Trader → Platform)
   * Trader initiates, Admin must confirm
   */
  async createPayinTransfer(params: {
    traderId: string;
    amount: number;
    currency?: string;
    method?: "BANK_TRANSFER" | "CASH" | "MOBILE_WALLET" | "OTHER";
    referenceNote?: string;
    attachmentUrl?: string;
    invoiceIds?: string[]; // Optional: link to invoices (commission invoices)
    initiatedByUserId: string;
  }) {
    const {
      traderId,
      amount,
      currency = "EGP",
      method = "CASH",
      referenceNote,
      attachmentUrl,
      invoiceIds,
      initiatedByUserId,
    } = params;

    // Validate amount
    if (amount <= 0) {
      throw new BadRequestException("Amount must be greater than 0");
    }

    // Get trader
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      include: { user: true },
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    // Verify user is the trader (unless admin)
    const initiatedByUser = await this.prisma.user.findUnique({
      where: { id: initiatedByUserId },
    });

    if (initiatedByUser?.role !== "ADMIN" && trader.userId !== initiatedByUserId) {
      throw new ForbiddenException("You can only create transfers for your own account");
    }

    // Get platform user
    let platformUser = await this.ledgerService.getPlatformUserId();
    
    // Verify platform user exists, if not use first admin user
    const platformUserRecord = await this.prisma.user.findUnique({
      where: { id: platformUser },
    });

    if (!platformUserRecord) {
      // Fallback: use first admin user
      const firstAdmin = await this.prisma.user.findFirst({
        where: { role: "ADMIN" },
      });
      
      if (!firstAdmin) {
        throw new NotFoundException("No admin user found. Please create an admin user first.");
      }
      
      platformUser = firstAdmin.id;
      this.logger.warn(`Platform user not found, using admin user ${platformUser} instead`);
    }

    // Validate invoices if provided
    if (invoiceIds && invoiceIds.length > 0) {
      const invoices = await this.prisma.invoice.findMany({
        where: { id: { in: invoiceIds } },
      });

      if (invoices.length !== invoiceIds.length) {
        throw new NotFoundException("One or more invoices not found");
      }

      // Validate invoice totals don't exceed transfer amount
      const totalInvoiceAmount = invoices.reduce((sum, inv) => sum + inv.total, 0);
      if (totalInvoiceAmount > amount) {
        throw new BadRequestException(
          `Invoice total (${totalInvoiceAmount}) exceeds transfer amount (${amount})`
        );
      }
    }

    // Create transfer
    const transfer = await this.prisma.$transaction(async (tx: any) => {
      const newTransfer = await tx.financialTransfer.create({
        data: {
          direction: "PAYIN",
          amount,
          currency,
          method,
          referenceNote,
          attachmentUrl,
          status: "PENDING_CONFIRMATION",
          initiatedBy: initiatedByUser?.role === "ADMIN" ? "ADMIN" : "TRADER",
          initiatedByUserId,
          fromUserId: trader.userId,
          toUserId: platformUser,
          traderId,
        },
      });

      // Create invoice links if provided
      if (invoiceIds && invoiceIds.length > 0) {
        const invoices = await tx.invoice.findMany({
          where: { id: { in: invoiceIds } },
        });

        const invoiceLinks = invoiceIds.map((invoiceId) => {
          const invoice = invoices.find((inv) => inv.id === invoiceId);
          return {
            transferId: newTransfer.id,
            invoiceId,
            amount: invoice?.total || 0,
          };
        });

        await tx.financialTransferInvoice.createMany({
          data: invoiceLinks,
        });
      }

      // Create audit log
      await tx.financialAuditLog.create({
        data: {
          transferId: newTransfer.id,
          action: "CREATED",
          performedBy: initiatedByUserId,
          newStatus: "PENDING_CONFIRMATION",
          notes: `PAYIN transfer created: ${amount} ${currency} from trader ${trader.companyName}`,
        },
      });

      return newTransfer;
    });

    this.logger.log(
      `PAYIN transfer created: ${transfer.id}, amount: ${amount} ${currency}, trader: ${traderId}`
    );

    // TODO: Send notification to admin

    return this.getTransferById(transfer.id);
  }

  /**
   * Confirm transfer (by receiver)
   * This is where financial impact happens
   */
  async confirmTransfer(params: {
    transferId: string;
    confirmedByUserId: string;
    notes?: string;
  }) {
    const { transferId, confirmedByUserId, notes } = params;

    const transfer = await (this.prisma as any).financialTransfer.findUnique({
      where: { id: transferId },
      include: {
        fromUser: true,
        toUser: true,
        trader: { include: { user: true } },
        invoiceLinks: { include: { invoice: true } },
      },
    });

    if (!transfer) {
      throw new NotFoundException("Transfer not found");
    }

    // Validate status
    if (transfer.status !== "PENDING_CONFIRMATION") {
      throw new BadRequestException(
        `Transfer cannot be confirmed. Current status: ${transfer.status}`
      );
    }

    const confirmedByUser = await this.prisma.user.findUnique({
      where: { id: confirmedByUserId },
    });

    // Validate user is the receiver (admins can override)
    if (transfer.toUserId !== confirmedByUserId && confirmedByUser?.role !== "ADMIN") {
      throw new ForbiddenException("Only the receiver can confirm this transfer");
    }

    // Prevent self-confirmation (unless admin override)
    if (
      transfer.initiatedByUserId === confirmedByUserId &&
      confirmedByUser?.role !== "ADMIN"
    ) {
      throw new ForbiddenException("You cannot confirm your own transfer");
    }

    // Confirm transfer and create ledger entry
    // Step 1: Update transfer status
    const updated = await (this.prisma as any).financialTransfer.update({
      where: { id: transferId },
      data: {
        status: "CONFIRMED",
        confirmedBy: confirmedByUserId,
        confirmedAt: new Date(),
      },
    });

    // Note: Financial transfers don't create Payment records as they are not order-related
    // They have their own FinancialTransfer tracking and create ledger entries directly
    
    // Step 2: Create ledger entries based on direction
    if (transfer.direction === "PAYOUT") {
      // Platform → Trader: OUT from platform
      await this.ledgerService.logTraderPayout({
        platformUserId: transfer.fromUserId,
        traderUserId: transfer.toUserId,
        traderId: transfer.traderId || undefined,
        paymentId: undefined, // Financial transfers don't have payment records
        amount: transfer.amount,
        payoutMethod: `TRANSFER_${transfer.method}`,
        financialTransferId: transferId, // Link to transfer
      });
    } else {
      // Trader → Platform: IN to platform, OUT from trader
      await this.ledgerService.logTraderToPlatformPayment({
        platformUserId: transfer.toUserId,
        traderUserId: transfer.fromUserId,
        traderId: transfer.traderId || undefined,
        paymentId: undefined, // Financial transfers don't have payment records
        amount: transfer.amount,
        description: `PAYIN transfer confirmed: ${transfer.referenceNote || ""}`,
        financialTransferId: transferId, // Link both entries to transfer
      });
    }

    // Step 2.5: Create payment record linked to this transfer (payout/payin)
    try {
      const invoiceLink = transfer.invoiceLinks?.find((link: any) => link.invoice);
      const linkedInvoice = invoiceLink?.invoice;
      const derivedSubOrderId = linkedInvoice?.subOrderId || null;
      const derivedOrderId = linkedInvoice?.orderId || null;

      await this.paymentsService.createPaymentFromTransfer({
        transfer,
        orderId: derivedOrderId,
        subOrderId: derivedSubOrderId,
      });
    } catch (paymentError) {
      this.logger.error(
        `[WORKFLOW ERROR] Failed to create payment for transfer ${transferId}:`,
        paymentError
      );
      // Do not fail confirmation on payment record error
    }

    // Step 3: Create settlement invoice automatically
    let settlementInvoice: any = null;
    try {
      this.logger.log(
        `[WORKFLOW - SETTLEMENT] Transfer ${transferId} confirmed → Creating settlement invoice`
      );
      
      settlementInvoice = await this.invoiceService.createSettlementInvoice({
        transferId,
        traderId: transfer.traderId!,
      });

      this.logger.log(
        `[WORKFLOW - SETTLEMENT] Settlement invoice created: ${settlementInvoice.invoiceNumber} | Transfer: ${transferId}`
      );
    } catch (invoiceError) {
      this.logger.error(
        `[WORKFLOW ERROR] Failed to create settlement invoice for transfer ${transferId}:`,
        invoiceError
      );
      // Don't fail confirmation if invoice creation fails - can be created manually later
    }

    // Step 4: Update invoices and create audit log
    await this.prisma.$transaction(async (tx: any) => {

      // Update invoice statuses if linked
      if (transfer.invoiceLinks.length > 0) {
        for (const link of transfer.invoiceLinks) {
          const invoice = link.invoice;
          const amountPaid = link.amount;

          // Check if invoice is fully paid
          const remainingAmount = invoice.total - amountPaid;
          if (remainingAmount <= 0.01) {
            // Fully paid
            await tx.invoice.update({
              where: { id: invoice.id },
              data: {
                status: "PAID",
                paidAt: new Date(),
              },
            });
          } else {
            // Partially paid - update status to ISSUED if not already
            if (invoice.status === "DRAFT") {
              await tx.invoice.update({
                where: { id: invoice.id },
                data: { status: "ISSUED" },
              });
            }
          }
        }
      }

      // Create audit log
      await tx.financialAuditLog.create({
        data: {
          transferId: transferId,
          action: "CONFIRMED",
          performedBy: confirmedByUserId,
          oldStatus: "PENDING_CONFIRMATION",
          newStatus: "CONFIRMED",
          notes: notes || `Transfer confirmed by receiver${settlementInvoice ? ` | Invoice: ${settlementInvoice.invoiceNumber}` : ""}`,
        },
      });

      return updated;
    });

    this.logger.log(
      `[WORKFLOW - SETTLEMENT] Transfer confirmed: ${transferId} | Direction: ${transfer.direction} | Amount: ${transfer.amount} ${transfer.currency} | Invoice: ${settlementInvoice?.invoiceNumber || "Not created"}`
    );

    // TODO: Send notification to initiator

    return this.getTransferById(transferId);
  }

  /**
   * Reject transfer (by receiver)
   * No financial impact
   */
  async rejectTransfer(params: {
    transferId: string;
    rejectedByUserId: string;
    rejectionReason: string;
  }) {
    const { transferId, rejectedByUserId, rejectionReason } = params;

    const transfer = await (this.prisma as any).financialTransfer.findUnique({
      where: { id: transferId },
    });

    if (!transfer) {
      throw new NotFoundException("Transfer not found");
    }

    // Validate status
    if (transfer.status !== "PENDING_CONFIRMATION") {
      throw new BadRequestException(
        `Transfer cannot be rejected. Current status: ${transfer.status}`
      );
    }

    // Validate user is the receiver
    if (transfer.toUserId !== rejectedByUserId) {
      throw new ForbiddenException("Only the receiver can reject this transfer");
    }

    // Reject transfer
    const rejectedTransfer = await this.prisma.$transaction(async (tx: any) => {
      const updated = await tx.financialTransfer.update({
        where: { id: transferId },
        data: {
          status: "REJECTED",
          rejectedBy: rejectedByUserId,
          rejectedAt: new Date(),
          rejectionReason,
        },
      });

      // Create audit log
      await tx.financialAuditLog.create({
        data: {
          transferId: transferId,
          action: "REJECTED",
          performedBy: rejectedByUserId,
          oldStatus: "PENDING_CONFIRMATION",
          newStatus: "REJECTED",
          notes: rejectionReason,
        },
      });

      return updated;
    });

    this.logger.log(
      `Transfer rejected: ${transferId}, reason: ${rejectionReason}`
    );

    // TODO: Send notification to initiator

    return this.getTransferById(transferId);
  }

  /**
   * Update attachment (receipt/invoice) for an existing transfer
   */
  async updateTransferAttachment(transferId: string, attachmentUrl: string) {
    const transfer = await (this.prisma as any).financialTransfer.findUnique({
      where: { id: transferId },
    });

    if (!transfer) {
      throw new NotFoundException("Transfer not found");
    }

    const updated = await (this.prisma as any).financialTransfer.update({
      where: { id: transferId },
      data: { attachmentUrl },
    });

    await (this.prisma as any).financialAuditLog.create({
      data: {
        transferId,
        action: "UPDATED",
        performedBy: transfer.initiatedByUserId,
        notes: "Attachment updated",
      },
    });

    return updated;
  }

  /**
   * Get transfer by ID
   */
  async getTransferById(transferId: string) {
    const transfer = await (this.prisma as any).financialTransfer.findUnique({
      where: { id: transferId },
      include: {
        fromUser: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
        toUser: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        invoiceLinks: {
          include: {
            invoice: {
              select: {
                id: true,
                invoiceNumber: true,
                total: true,
                status: true,
              },
            },
          },
        },
        ledgerEntries: true,
        auditLogs: {
          include: {
            performedByUser: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!transfer) {
      throw new NotFoundException("Transfer not found");
    }

    return transfer;
  }

  /**
   * Get transfers for a trader
   */
  async getTraderTransfers(traderId: string, filters?: {
    direction?: "PAYOUT" | "PAYIN";
    status?: "PENDING_CONFIRMATION" | "CONFIRMED" | "REJECTED";
  }) {
    const where: any = { traderId };

    if (filters?.direction) {
      where.direction = filters.direction;
    }

    if (filters?.status) {
      where.status = filters.status;
    }

    return (this.prisma as any).financialTransfer.findMany({
      where,
      include: {
        fromUser: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        toUser: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        invoiceLinks: {
          include: {
            invoice: {
              select: {
                id: true,
                invoiceNumber: true,
                total: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Get pending transfers (for admins)
   */
  async getPendingTransfers(filters?: {
    direction?: "PAYOUT" | "PAYIN";
  }) {
    const where: any = {
      status: "PENDING_CONFIRMATION",
    };

    if (filters?.direction) {
      where.direction = filters.direction;
    }

    return (this.prisma as any).financialTransfer.findMany({
      where,
      include: {
        fromUser: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        toUser: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        invoiceLinks: {
          include: {
            invoice: {
              select: {
                id: true,
                invoiceNumber: true,
                total: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }
}

