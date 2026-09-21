import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { emitNotificationCreated } from '../notifications/notification-events';
import { Prisma, CommissionStatus, CommissionInvoiceStatus, SubOrderStatus } from '@prisma/client';
import {
  POLICY_KEYS,
  getNumericSetting,
  effectiveCreditLimit,
} from '../common/platform-settings.util';
import {
  calculateBandedCommission,
  getActiveCommissionBands,
} from '../pricing-engine/commission-bands';
import { computePlatformDues } from './platform-dues';
import {
  Decimal,
  toDecimal,
  toNumber,
  round2,
  sum,
  eq,
  gt,
  gte,
  lt,
  lte,
  min,
} from '../common/money.util';

@Injectable()
export class CommissionService {
  private readonly logger = new Logger(CommissionService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * The banded commission for a given supplier price — the amount the pricing
   * engine adds to the customer price. Used only to quote that figure; it is
   * NOT charged to the supplier at accrual (see computePlatformDues).
   */
  private async calculateSupplierCommission(supplierPrice: Decimal): Promise<Decimal> {
    const bands = await getActiveCommissionBands(this.prisma);
    const price = toNumber(supplierPrice);
    const commission = calculateBandedCommission(price, bands);
    return round2(commission);
  }

  /**
   * Accrue commission for a delivered SubOrder
   * Called when SubOrder status → DELIVERED
   * Idempotent: Can be called multiple times safely
   */
  async accrueCommission(subOrderId: string) {
    this.logger.log(`Accruing commission for SubOrder ${subOrderId}`);

    // 1. Get SubOrder with trader info
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        trader: true,
        order: true,
      },
    });

    if (!subOrder) {
      throw new NotFoundException(`SubOrder ${subOrderId} not found`);
    }

    if (!subOrder.trader) {
      throw new BadRequestException(`SubOrder ${subOrderId} has no trader assigned`);
    }

    // Check if SubOrder is delivered
    if (subOrder.status !== SubOrderStatus.DELIVERED) {
      throw new BadRequestException(
        `Cannot accrue commission for SubOrder ${subOrderId} with status ${subOrder.status}. Must be DELIVERED.`
      );
    }

    // 2. Get prices from SubOrder
    const supplierPrice = toDecimal(subOrder.internalPrice ?? 0);
    const sellingPrice = toDecimal(subOrder.total);

    // adminMargin may legitimately be 0 (sold at supplier price — dues are commission-only)
    if (!subOrder.internalPrice || subOrder.adminMargin == null) {
      throw new BadRequestException(
        `SubOrder ${subOrderId} is missing required pricing information (internalPrice or adminMargin)`
      );
    }

    // Single margin: the platform's cut is the spread it added to the customer
    // price. See computePlatformDues for why nothing is charged on top.
    const { priceMargin, supplierCommission, margin } = computePlatformDues(
      subOrder.adminMargin
    );

    // Validate price margin is not negative (matches project/cabin order guard)
    if (lt(priceMargin, 0)) {
      throw new BadRequestException(
        `Cannot accrue commission for SubOrder ${subOrderId}. Negative margin detected: ${toNumber(priceMargin)} EGP. Selling price (${toNumber(sellingPrice)}) is less than supplier price (${toNumber(supplierPrice)}).`
      );
    }

    this.logger.log(
      `Creating commission record: supplierPrice=${toNumber(supplierPrice)} EGP, sellingPrice=${toNumber(sellingPrice)} EGP, priceMargin=${toNumber(priceMargin)} + supplierCommission=${toNumber(supplierCommission)} → dues=${toNumber(margin)} EGP`
    );

    // 3-5. Create CommissionRecord, update SubOrder, update TraderProfile, and create LedgerEntry in a transaction.
    // Lock the SubOrder row so concurrent deliveries cannot double-accrue.
    const result = await this.prisma.$transaction(async (tx) => {
      // Lock row and re-read commissionAccrued inside the transaction.
      await tx.$queryRaw`SELECT id FROM sub_orders WHERE id = ${subOrderId} FOR UPDATE`;
      const freshSubOrder = await tx.subOrder.findUnique({
        where: { id: subOrderId },
        select: { commissionAccrued: true },
      });
      if (freshSubOrder?.commissionAccrued) {
        this.logger.warn(`Commission already accrued for SubOrder ${subOrderId} (concurrent accrual)`);
        return tx.commissionRecord.findFirst({
          where: { subOrderId },
        });
      }

      // Get current balance from previous ledger entries (if any)
      const previousEntry = await tx.commissionLedgerEntry.findFirst({
        where: { traderId: subOrder.traderId },
        orderBy: { createdAt: 'desc' },
      });

      const balanceBefore = toDecimal(previousEntry?.balanceAfter ?? 0);

      // Create CommissionRecord
      const commissionRecord = await tx.commissionRecord.create({
        data: {
          subOrderId,
          traderId: subOrder.traderId,
          orderId: subOrder.orderId,
          supplierPrice: toNumber(supplierPrice),
          sellingPrice: toNumber(sellingPrice),
          margin: toNumber(margin),
          priceMargin: toNumber(priceMargin),
          supplierCommission: toNumber(supplierCommission),
          status: CommissionStatus.ACCRUED,
          accruedAt: new Date(),
        },
      });

      // Use margin from CommissionRecord to ensure consistency
      const commissionMargin = toDecimal(commissionRecord.margin);
      const balanceAfter = round2(balanceBefore.plus(commissionMargin));

      // Update SubOrder
      await tx.subOrder.update({
        where: { id: subOrderId },
        data: {
          commissionAccrued: true,
        },
      });

      // Update TraderProfile balance
      await tx.traderProfile.update({
        where: { id: subOrder.traderId },
        data: {
          commissionBalance: {
            increment: commissionMargin,
          },
        },
      });

      // Create Ledger Entry for ACCRUED commission - use margin from CommissionRecord
      await tx.commissionLedgerEntry.create({
        data: {
          traderId: subOrder.traderId,
          entryType: 'ACCRUED',
          amount: toNumber(commissionMargin),
          balanceBefore: toNumber(balanceBefore),
          balanceAfter: toNumber(balanceAfter),
          commissionRecordId: commissionRecord.id,
          description: `Commission accrued for SubOrder ${subOrderId.slice(0, 8)}...`,
        },
      });

      return commissionRecord;
    });

    this.logger.log(
      `Commission accrued: ${toNumber(result.margin)} EGP for SubOrder ${subOrderId} (Trader: ${subOrder.trader.companyName})`
    );

    await this.checkCreditLimit(subOrder.traderId);

    return result;
  }

  /**
   * Accrue commission for a delivered ProjectOrder
   * Called when ProjectOrder status → DELIVERED
   * Idempotent: Can be called multiple times safely
   */
  async accrueProjectOrderCommission(projectOrderId: string) {
    this.logger.log(`Accruing commission for ProjectOrder ${projectOrderId}`);

    // 1. Get ProjectOrder with trader info
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id: projectOrderId },
      include: {
        trader: true,
        items: true,
      },
    });

    if (!projectOrder) {
      throw new NotFoundException(`ProjectOrder ${projectOrderId} not found`);
    }

    if (!projectOrder.trader) {
      throw new BadRequestException(`ProjectOrder ${projectOrderId} has no trader assigned`);
    }

    // Check if ProjectOrder is delivered
    if (projectOrder.status !== 'DELIVERED') {
      throw new BadRequestException(
        `Cannot accrue commission for ProjectOrder ${projectOrderId} with status ${projectOrder.status}. Must be DELIVERED.`
      );
    }

    // 2. Single margin: dues = total - sum(item.unitPrice * item.quantity).
    // See computePlatformDues for why nothing is charged on top.
    const supplierPrice = round2(
      projectOrder.items.reduce(
        (acc, item) => acc.plus(toDecimal(item.unitPrice).mul(item.quantity)),
        toDecimal(0)
      )
    );
    const sellingPrice = toDecimal(projectOrder.total);
    const { priceMargin, supplierCommission, margin } = computePlatformDues(
      sellingPrice.minus(supplierPrice)
    );

    // Validate price margin is not negative
    if (lt(priceMargin, 0)) {
      throw new BadRequestException(
        `Cannot accrue commission for ProjectOrder ${projectOrderId}. Negative margin detected: ${toNumber(priceMargin)} EGP. Selling price (${toNumber(sellingPrice)}) is less than supplier price (${toNumber(supplierPrice)}).`
      );
    }

    this.logger.log(
      `Creating commission record: supplierPrice=${toNumber(supplierPrice)} EGP, sellingPrice=${toNumber(sellingPrice)} EGP, priceMargin=${toNumber(priceMargin)} + supplierCommission=${toNumber(supplierCommission)} → dues=${toNumber(margin)} EGP`
    );

    // 3-5. Create CommissionRecord, update ProjectOrder, update TraderProfile, and create LedgerEntry in a transaction.
    // Lock the ProjectOrder row so concurrent deliveries cannot double-accrue.
    const result = await this.prisma.$transaction(async (tx) => {
      // Lock row and re-read commissionAccrued inside the transaction.
      await tx.$queryRaw`SELECT id FROM project_orders WHERE id = ${projectOrderId} FOR UPDATE`;
      const freshProjectOrder = await tx.projectOrder.findUnique({
        where: { id: projectOrderId },
        select: { commissionAccrued: true },
      });
      if (freshProjectOrder?.commissionAccrued) {
        this.logger.warn(`Commission already accrued for ProjectOrder ${projectOrderId} (concurrent accrual)`);
        return tx.commissionRecord.findFirst({
          where: { projectOrderId },
        });
      }

      // Get current balance from previous ledger entries (if any)
      const previousEntry = await tx.commissionLedgerEntry.findFirst({
        where: { traderId: projectOrder.traderId },
        orderBy: { createdAt: 'desc' },
      });

      const balanceBefore = toDecimal(previousEntry?.balanceAfter ?? 0);

      // Create CommissionRecord
      const commissionRecord = await tx.commissionRecord.create({
        data: {
          projectOrderId,
          traderId: projectOrder.traderId,
          supplierPrice: toNumber(supplierPrice),
          sellingPrice: toNumber(sellingPrice),
          margin: toNumber(margin),
          priceMargin: toNumber(priceMargin),
          supplierCommission: toNumber(supplierCommission),
          status: CommissionStatus.ACCRUED,
          accruedAt: new Date(),
        },
      });

      // Use margin from CommissionRecord to ensure consistency
      const commissionMargin = toDecimal(commissionRecord.margin);
      const balanceAfter = round2(balanceBefore.plus(commissionMargin));

      // Update ProjectOrder
      await tx.projectOrder.update({
        where: { id: projectOrderId },
        data: {
          commissionAccrued: true,
          commissionAmount: toNumber(commissionMargin),
        },
      });

      // Update TraderProfile balance
      await tx.traderProfile.update({
        where: { id: projectOrder.traderId },
        data: {
          commissionBalance: {
            increment: toNumber(commissionMargin),
          },
        },
      });

      // Create Ledger Entry for ACCRUED commission
      await tx.commissionLedgerEntry.create({
        data: {
          traderId: projectOrder.traderId,
          entryType: 'ACCRUED',
          amount: toNumber(commissionMargin),
          balanceBefore: toNumber(balanceBefore),
          balanceAfter: toNumber(balanceAfter),
          commissionRecordId: commissionRecord.id,
          description: `Commission accrued for ProjectOrder ${projectOrder.orderNumber}`,
        },
      });

      // Link commission to delivery note if exists
      const deliveryNote = await tx.deliveryNote.findFirst({
        where: { projectOrderId },
      });

      if (deliveryNote) {
        await tx.deliveryNote.update({
          where: { id: deliveryNote.id },
          data: { commissionRecordId: commissionRecord.id },
        });
      }

      return commissionRecord;
    });

    this.logger.log(
      `Commission accrued: ${toNumber(result.margin)} EGP for ProjectOrder ${projectOrderId} (Trader: ${projectOrder.trader.companyName})`
    );

    await this.checkCreditLimit(projectOrder.traderId);

    return result;
  }

  /**
   * Accrue commission for a delivered CabinOrder (Design-Your-Cabin).
   * Called when CabinOrder status → DELIVERED.
   * Mirrors accrueProjectOrderCommission: margin = sellingPrice - supplierPrice,
   * where supplierPrice = manufacturerPrice and sellingPrice = total.
   * Idempotent: safe to call multiple times.
   */
  async accrueCabinOrderCommission(cabinOrderId: string) {
    this.logger.log(`Accruing commission for CabinOrder ${cabinOrderId}`);

    const cabinOrder = await this.prisma.cabinOrder.findUnique({
      where: { id: cabinOrderId },
      include: { manufacturer: true },
    });

    if (!cabinOrder) {
      throw new NotFoundException(`CabinOrder ${cabinOrderId} not found`);
    }
    if (!cabinOrder.manufacturer) {
      throw new BadRequestException(`CabinOrder ${cabinOrderId} has no manufacturer assigned`);
    }

    if (cabinOrder.status !== 'DELIVERED') {
      throw new BadRequestException(
        `Cannot accrue commission for CabinOrder ${cabinOrderId} with status ${cabinOrder.status}. Must be DELIVERED.`
      );
    }

    const supplierPrice = toDecimal(cabinOrder.manufacturerPrice);
    const sellingPrice = toDecimal(cabinOrder.total);
    // Single margin: the platform keeps its markup over the factory's frozen
    // cost and charges the factory nothing on top (computePlatformDues).
    const { priceMargin, supplierCommission, margin } = computePlatformDues(
      sellingPrice.minus(supplierPrice)
    );

    if (lt(priceMargin, 0)) {
      throw new BadRequestException(
        `Cannot accrue commission for CabinOrder ${cabinOrderId}. Negative margin: ${toNumber(priceMargin)} EGP.`
      );
    }

    const traderId = cabinOrder.manufacturerId;

    // Lock the CabinOrder row so concurrent deliveries cannot double-accrue.
    const result = await this.prisma.$transaction(async (tx) => {
      // Lock row and re-read commissionAccrued inside the transaction.
      await tx.$queryRaw`SELECT id FROM cabin_orders WHERE id = ${cabinOrderId} FOR UPDATE`;
      const freshCabinOrder = await tx.cabinOrder.findUnique({
        where: { id: cabinOrderId },
        select: { commissionAccrued: true, depositStatus: true, depositAmount: true },
      });
      if (freshCabinOrder?.commissionAccrued) {
        this.logger.warn(`Commission already accrued for CabinOrder ${cabinOrderId} (concurrent accrual)`);
        return tx.commissionRecord.findFirst({ where: { cabinOrderId } });
      }

      const previousEntry = await tx.commissionLedgerEntry.findFirst({
        where: { traderId },
        orderBy: { createdAt: 'desc' },
      });
      const balanceBefore = toDecimal(previousEntry?.balanceAfter ?? 0);

      const commissionRecord = await tx.commissionRecord.create({
        data: {
          cabinOrderId,
          traderId,
          supplierPrice: toNumber(supplierPrice),
          sellingPrice: toNumber(sellingPrice),
          margin: toNumber(margin),
          priceMargin: toNumber(priceMargin),
          supplierCommission: toNumber(supplierCommission),
          status: CommissionStatus.ACCRUED,
          accruedAt: new Date(),
        },
      });

      const commissionMargin = toDecimal(commissionRecord.margin);
      const balanceAfter = round2(balanceBefore.plus(commissionMargin));

      await tx.cabinOrder.update({
        where: { id: cabinOrderId },
        data: { commissionAccrued: true, commissionAmount: toNumber(commissionMargin) },
      });

      // Explicit timestamps: the ledger chains entries by createdAt, and two
      // rows written in the same millisecond would have no defined order.
      const accruedAt = new Date();

      await tx.commissionLedgerEntry.create({
        data: {
          traderId,
          entryType: 'ACCRUED',
          amount: toNumber(commissionMargin),
          balanceBefore: toNumber(balanceBefore),
          balanceAfter: toNumber(balanceAfter),
          commissionRecordId: commissionRecord.id,
          description: `Commission accrued for CabinOrder ${cabinOrder.orderNumber}`,
          createdAt: accruedAt,
        },
      });

      // The platform is holding the customer's deposit for this factory. Now
      // that it has delivered, book that deposit as owed to it, so the ledger
      // shows what the platform owes: deposit − dues (a negative balance). The
      // admin payout at settlement clears it. Previously only the dues were
      // booked, and the money held for the factory never appeared at all.
      const heldDeposit =
        freshCabinOrder?.depositStatus === 'CONFIRMED'
          ? toDecimal(freshCabinOrder.depositAmount ?? 0)
          : toDecimal(0);
      if (gt(heldDeposit, 0)) {
        await tx.commissionLedgerEntry.create({
          data: {
            traderId,
            entryType: 'DEPOSIT_PAYABLE',
            amount: toNumber(heldDeposit.neg()),
            balanceBefore: toNumber(balanceAfter),
            balanceAfter: toNumber(round2(balanceAfter.minus(heldDeposit))),
            commissionRecordId: commissionRecord.id,
            description: `Deposit held for CabinOrder ${cabinOrder.orderNumber} — owed to the factory`,
            createdAt: new Date(accruedAt.getTime() + 1),
          },
        });
      }

      await tx.traderProfile.update({
        where: { id: traderId },
        data: {
          commissionBalance: {
            increment: toNumber(round2(commissionMargin.minus(heldDeposit))),
          },
        },
      });

      return commissionRecord;
    });

    this.logger.log(
      `Commission accrued: ${toNumber(result.margin)} EGP for CabinOrder ${cabinOrderId} (Manufacturer: ${cabinOrder.manufacturer.companyName})`
    );

    await this.checkCreditLimit(traderId);

    return result;
  }

  /**
   * Quote the supplier-side banded commission for a given supplier price.
   * Used by the trader UI to show "your price / platform commission / your net"
   * live while the supplier types a listing price.
   */
  async quoteSupplierCommission(supplierPrice: number): Promise<{
    supplierPrice: number;
    commission: number;
    netAmount: number;
    effectiveRate: number;
  }> {
    const price = Number.isFinite(supplierPrice) && supplierPrice > 0 ? supplierPrice : 0;
    const commission = await this.calculateSupplierCommission(toDecimal(price));
    return {
      supplierPrice: price,
      commission: toNumber(commission),
      netAmount: toNumber(round2(toDecimal(price).minus(commission))),
      effectiveRate: price > 0 ? toNumber(commission) / price : 0,
    };
  }

  /**
   * Calculate commission rate for a trader and suborder
   * Priority: customCommissionRate > defaultCommissionRate > 2.5%
   */
  async calculateCommissionRate(traderId: string, subOrder?: any): Promise<number> {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: {
        customCommissionRate: true,
        defaultCommissionRate: true,
      },
    });

    if (!trader) {
      throw new NotFoundException(`Trader ${traderId} not found`);
    }

    // Priority order
    if (trader.customCommissionRate !== null) {
      return trader.customCommissionRate;
    }

    if (trader.defaultCommissionRate !== null) {
      return trader.defaultCommissionRate;
    }

    // Fallback to 2.5%
    return 2.5;
  }

  /**
   * Commission rate (percent points) by order type.
   * Tiered structure: big-ticket flows (cabins) get their own configurable rate
   * instead of inheriting the spare-parts default.
   * Priority: trader customCommissionRate > type-specific SystemSetting > trader default.
   */
  async calculateCommissionRateForType(
    traderId: string,
    orderType: 'CABIN' | 'PROJECT' | 'STANDARD'
  ): Promise<number> {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: { customCommissionRate: true, defaultCommissionRate: true },
    });
    if (!trader) {
      throw new NotFoundException(`Trader ${traderId} not found`);
    }

    if (trader.customCommissionRate !== null) {
      return trader.customCommissionRate;
    }

    if (orderType === 'CABIN') {
      const cabinRate = await getNumericSetting(this.prisma, POLICY_KEYS.CABIN_COMMISSION_RATE);
      if (cabinRate > 0) return cabinRate;
    } else if (orderType === 'PROJECT') {
      const projectRate = await getNumericSetting(this.prisma, POLICY_KEYS.PROJECT_COMMISSION_RATE);
      // project rate is stored as a fraction (0.03); convert to percent points
      if (projectRate > 0) return projectRate * 100;
    }

    return trader.defaultCommissionRate ?? 2.5;
  }

  /**
   * Credit control: when a trader's outstanding balance reaches their effective
   * credit limit, flag them as creditBlocked (assignment excludes them live) and
   * notify the trader + admins. Unblocks happen in markInvoicePaid.
   * Never throws — accruals must not fail because of notification plumbing.
   */
  async checkCreditLimit(traderId: string): Promise<void> {
    try {
      const [trader, globalDefault] = await Promise.all([
        this.prisma.traderProfile.findUnique({
          where: { id: traderId },
          select: { id: true, companyName: true, commissionBalance: true, creditLimit: true, creditBlocked: true },
        }),
        getNumericSetting(this.prisma, POLICY_KEYS.CREDIT_LIMIT_DEFAULT),
      ]);
      if (!trader) return;

      const limit = effectiveCreditLimit(toNumber(trader.creditLimit ?? 0), globalDefault);
      const balance = toNumber(trader.commissionBalance ?? 0);
      const shouldBlock = gte(balance, limit);

      if (shouldBlock === trader.creditBlocked) return;

      await this.prisma.traderProfile.update({
        where: { id: traderId },
        data: { creditBlocked: shouldBlock },
      });

      if (shouldBlock) {
        this.logger.warn(
          `Trader ${trader.companyName} credit-blocked: balance ${balance} >= limit ${limit}`
        );
        // Announced so an opted-in trader also gets it on WhatsApp.
        emitNotificationCreated(await this.prisma.notification.create({
          data: {
            traderId,
            type: 'SYSTEM_ALERT',
            title: 'تم إيقاف استقبال طلبات جديدة مؤقتاً',
            message: `رصيد العمولات المستحق عليك (${Math.round(balance)} ج) وصل للحد الائتماني المسموح (${Math.round(limit)} ج). سدّد فاتورة العمولة لاستئناف استقبال الطلبات.`,
            link: '/dashboard/balance',
            metadata: { balance, limit },
          },
        }));
        await this.notifyAdmins(
          'مورّد تجاوز الحد الائتماني',
          `المورّد «${trader.companyName}» وصل رصيده المستحق ${Math.round(balance)} ج (الحد: ${Math.round(limit)} ج) وتم إيقاف إسناد طلبات جديدة له تلقائياً.`,
          { traderId, balance, limit }
        );
      } else {
        this.logger.log(`Trader ${trader.companyName} credit-unblocked (balance ${balance} < ${limit})`);
        emitNotificationCreated(await this.prisma.notification.create({
          data: {
            traderId,
            type: 'SYSTEM_ALERT',
            title: 'تم استئناف استقبال الطلبات',
            message: 'انخفض رصيدك المستحق تحت الحد الائتماني وتم تفعيل استقبال الطلبات الجديدة تلقائياً.',
            link: '/dashboard/balance',
          },
        }));
      }
    } catch (error) {
      this.logger.error(`checkCreditLimit failed for trader ${traderId}: ${(error as Error).message}`);
    }
  }

  /** Notify all active admin users with a SYSTEM_ALERT. */
  private async notifyAdmins(title: string, message: string, metadata?: any): Promise<void> {
    try {
      const admins = await this.prisma.user.findMany({
        where: { role: 'ADMIN', isActive: true },
        select: { id: true },
      });
      if (!admins.length) return;
      await this.prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          type: 'SYSTEM_ALERT' as any,
          title,
          message,
          metadata,
        })),
      });
    } catch (error) {
      this.logger.error(`notifyAdmins failed: ${(error as Error).message}`);
    }
  }

  /**
   * Reverse the platform commission for a completed refund return.
   * Reversal amount is proportional to the refunded value relative to the
   * original selling price, capped at what hasn't been reversed yet.
   * Idempotency is the caller's responsibility (ReturnRequest.commissionReversedAt).
   * Works for ACCRUED, INVOICED and PAID records: the trader balance and the
   * immutable ledger always carry the correction; a fully-reversed ACCRUED
   * record flips to REVERSED so it never gets invoiced.
   */
  async reverseCommissionForReturn(
    params: {
      returnRequestId: string;
      returnNumber: string;
      orderId: string;
      traderId: string;
      refundedValue: number; // EGP value of refunded items at customer prices
    },
    tx?: Prisma.TransactionClient,
  ): Promise<{ reversed: number } | null> {
    const { returnRequestId, returnNumber, orderId, traderId, refundedValue } = params;

    if (refundedValue <= 0) return null;

    // When called without a transaction, wrap the entire operation. When called
    // from another transaction (e.g. return completion), participate in it so
    // the return status and commission ledger stay atomically consistent.
    if (!tx) {
      return this.prisma.$transaction((txClient) =>
        this.reverseCommissionForReturn(params, txClient),
      );
    }

    // Find commission records for this order + trader (regular orders accrue per SubOrder)
    const records = await tx.commissionRecord.findMany({
      where: {
        traderId,
        orderId,
        status: { in: [CommissionStatus.ACCRUED, CommissionStatus.INVOICED, CommissionStatus.PAID] },
      },
    });

    if (!records.length) {
      this.logger.warn(`No commission records to reverse for return ${returnNumber} (order ${orderId})`);
      return null;
    }

    let totalReversed = toDecimal(0);

    for (const record of records) {
      const remaining = toDecimal(record.margin).minus(record.reversedAmount);
      if (lte(remaining, 0)) continue;

      // Proportional share of this record's margin
      const proportional = gt(record.sellingPrice, 0)
        ? toDecimal(record.margin).mul(toDecimal(refundedValue).div(toDecimal(record.sellingPrice)))
        : remaining;
      const reversal = round2(min(remaining, proportional));
      if (lte(reversal, 0)) continue;

      const previousEntry = await tx.commissionLedgerEntry.findFirst({
        where: { traderId },
        orderBy: { createdAt: 'desc' },
      });
      const balanceBefore = toDecimal(previousEntry?.balanceAfter ?? 0);
      const balanceAfter = round2(balanceBefore.minus(reversal));

      const fullyReversed = gte(
        toDecimal(record.reversedAmount).plus(reversal),
        toDecimal(record.margin).minus(toDecimal(0.01))
      );

      await tx.commissionRecord.update({
        where: { id: record.id },
        data: {
          reversedAmount: { increment: reversal },
          reversedAt: new Date(),
          // Only un-invoiced records can flip status; invoiced/paid keep their
          // status and the ledger adjustment carries the correction.
          ...(fullyReversed && record.status === CommissionStatus.ACCRUED
            ? { status: CommissionStatus.REVERSED }
            : {}),
        },
      });

      await tx.traderProfile.update({
        where: { id: traderId },
        data: { commissionBalance: { decrement: reversal } },
      });

      // If the record is linked to an invoice that has not been paid yet, reduce
      // the invoice total so the trader is never charged for reversed commission.
      if (record.invoiceId) {
        const invoice = await tx.commissionInvoice.findUnique({
          where: { id: record.invoiceId },
          select: { status: true, totalCommission: true },
        });
        if (invoice && invoice.status !== CommissionInvoiceStatus.PAID && invoice.status !== CommissionInvoiceStatus.CANCELLED) {
          const newTotal = round2(toDecimal(invoice.totalCommission).minus(reversal));
          await tx.commissionInvoice.update({
            where: { id: record.invoiceId },
            data: { totalCommission: newTotal },
          });
        }
      }

      await tx.commissionLedgerEntry.create({
        data: {
          traderId,
          entryType: 'REVERSED',
          amount: toDecimal(reversal).negated(),
          balanceBefore: balanceBefore,
          balanceAfter: balanceAfter,
          commissionRecordId: record.id,
          description: `Commission reversed for return ${returnNumber} (refund)`,
        },
      });

      totalReversed = totalReversed.plus(reversal);
    }

    if (gt(totalReversed, 0)) {
      this.logger.log(
        `Reversed ${toNumber(totalReversed)} EGP commission for return ${returnNumber} (trader ${traderId})`
      );
      // Balance may have dropped below the credit limit — re-evaluate the block.
      // Only run when we own the transaction; when participating in a caller's
      // transaction the caller must re-evaluate after commit.
      if (!tx) {
        await this.checkCreditLimit(traderId);
      }
    }

    return { reversed: toNumber(totalReversed) };
  }

  /**
   * Get trader's commission summary
   */
  async getTraderCommissionSummary(
    traderId: string,
    startDate?: Date,
    endDate?: Date
  ) {
    const whereClause: any = {
      traderId,
    };

    if (startDate || endDate) {
      whereClause.accruedAt = {};
      if (startDate) {
        whereClause.accruedAt.gte = startDate;
      }
      if (endDate) {
        whereClause.accruedAt.lte = endDate;
      }
    }

    const [records, totals] = await Promise.all([
      this.prisma.commissionRecord.findMany({
        where: whereClause,
        include: {
          subOrder: {
            select: {
              id: true,
              orderId: true,
              total: true,
              deliveredAt: true,
            },
          },
          projectOrder: {
            select: {
              id: true,
              orderNumber: true,
              total: true,
              deliveredAt: true,
            },
          },
          cabinOrder: {
            select: {
              id: true,
              orderNumber: true,
              total: true,
              deliveredAt: true,
            },
          },
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              status: true,
            },
          },
        },
        orderBy: { accruedAt: 'desc' },
      }),
      this.prisma.commissionRecord.groupBy({
        by: ['status'],
        where: whereClause,
        _sum: {
          margin: true,
        },
        _count: true,
      }),
    ]);

    // Calculate summary by status
    const summary = {
      totalAccrued: 0,
      totalInvoiced: 0,
      totalPaid: 0,
      totalWaived: 0,
      totalReversed: 0,
      countAccrued: 0,
      countInvoiced: 0,
      countPaid: 0,
      countWaived: 0,
      countReversed: 0,
      records,
    };

    totals.forEach((item) => {
      const amount = toNumber(item._sum.margin ?? 0);
      const count = item._count;

      switch (item.status) {
        case CommissionStatus.ACCRUED:
          summary.totalAccrued = amount;
          summary.countAccrued = count;
          break;
        case CommissionStatus.INVOICED:
          summary.totalInvoiced = amount;
          summary.countInvoiced = count;
          break;
        case CommissionStatus.PAID:
          summary.totalPaid = amount;
          summary.countPaid = count;
          break;
        case CommissionStatus.WAIVED:
          summary.totalWaived = amount;
          summary.countWaived = count;
          break;
        case CommissionStatus.REVERSED:
          summary.totalReversed = amount;
          summary.countReversed = count;
          break;
      }
    });

    return summary;
  }

  /**
   * Count accrued commissions for a trader
   */
  async countAccruedCommissions(traderId: string): Promise<number> {
    return this.prisma.commissionRecord.count({
      where: {
        traderId,
        status: CommissionStatus.ACCRUED,
      },
    });
  }

  /**
   * Waive commission (admin override)
   */
  async waiveCommission(commissionRecordId: string, reason: string, adminUserId: string) {
    this.logger.log(`Waiving commission record ${commissionRecordId}. Reason: ${reason}`);

    const record = await this.prisma.commissionRecord.findUnique({
      where: { id: commissionRecordId },
      include: { trader: true },
    });

    if (!record) {
      throw new NotFoundException(`Commission record ${commissionRecordId} not found`);
    }

    if (record.status === CommissionStatus.PAID) {
      throw new BadRequestException('Cannot waive a commission that has already been paid');
    }

    // Update record, adjust trader balance, and create a WAIVED ledger entry in transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Update commission record
      const updated = await tx.commissionRecord.update({
        where: { id: commissionRecordId },
        data: {
          status: CommissionStatus.WAIVED,
          notes: `Waived by admin. Reason: ${reason}`,
        },
      });

      // Decrease trader's commission balance (only if not already invoiced/paid)
      if (record.status === CommissionStatus.ACCRUED) {
        const previousEntry = await tx.commissionLedgerEntry.findFirst({
          where: { traderId: record.traderId },
          orderBy: { createdAt: 'desc' },
        });
        const balanceBefore = toDecimal(previousEntry?.balanceAfter ?? 0);
        const balanceAfter = round2(balanceBefore.minus(record.margin));

        await tx.traderProfile.update({
          where: { id: record.traderId },
          data: {
            commissionBalance: {
              decrement: record.margin,
            },
          },
        });

        await tx.commissionLedgerEntry.create({
          data: {
            traderId: record.traderId,
            entryType: 'WAIVED',
            amount: toDecimal(record.margin).negated(),
            balanceBefore: balanceBefore,
            balanceAfter: balanceAfter,
            commissionRecordId: record.id,
            description: `Commission waived by admin ${adminUserId}. Reason: ${reason}`,
          },
        });
      }

      return updated;
    });

    this.logger.log(
      `Commission waived: ${record.margin} EGP for SubOrder ${record.subOrderId} (Trader: ${record.trader.companyName})`
    );

    return result;
  }

  /**
   * Get commission record by ID
   */
  async getCommissionRecord(id: string) {
    const record = await this.prisma.commissionRecord.findUnique({
      where: { id },
      include: {
        trader: {
          select: {
            id: true,
            companyName: true,
            companySlug: true,
          },
        },
        subOrder: {
          select: {
            id: true,
            orderId: true,
            total: true,
            status: true,
            deliveredAt: true,
          },
        },
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
          },
        },
      },
    });

    if (!record) {
      throw new NotFoundException(`Commission record ${id} not found`);
    }

    return record;
  }

  /**
   * Get all commission records (admin)
   */
  async getAllCommissionRecords(filters?: {
    traderId?: string;
    status?: CommissionStatus;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    limit?: number;
  }) {
    const { traderId, status, startDate, endDate, page = 1, limit = 50 } = filters || {};

    const whereClause: any = {};

    if (traderId) {
      whereClause.traderId = traderId;
    }

    if (status) {
      whereClause.status = status;
    }

    if (startDate || endDate) {
      whereClause.accruedAt = {};
      if (startDate) {
        whereClause.accruedAt.gte = startDate;
      }
      if (endDate) {
        whereClause.accruedAt.lte = endDate;
      }
    }

    const [records, total] = await Promise.all([
      this.prisma.commissionRecord.findMany({
        where: whereClause,
        include: {
          trader: {
            select: {
              id: true,
              companyName: true,
              companySlug: true,
            },
          },
          subOrder: {
            select: {
              id: true,
              orderId: true,
              total: true,
              deliveredAt: true,
            },
          },
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              status: true,
            },
          },
        },
        orderBy: { accruedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.commissionRecord.count({ where: whereClause }),
    ]);

    return {
      records,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Get current trader balance (outstanding commissions)
   */
  async getTraderBalance(traderId: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: {
        id: true,
        companyName: true,
        commissionBalance: true,
      },
    });

    if (!trader) {
      throw new NotFoundException(`Trader ${traderId} not found`);
    }

    // Get breakdown by status
    const breakdown = await this.prisma.commissionRecord.groupBy({
      by: ['status'],
      where: { traderId },
        _sum: {
          margin: true,
        },
      _count: true,
    });

    return {
      trader,
      balance: trader.commissionBalance,
      breakdown: breakdown.map((item) => ({
        status: item.status,
        amount: toNumber(item._sum.margin ?? 0),
        count: item._count,
      })),
    };
  }
}
