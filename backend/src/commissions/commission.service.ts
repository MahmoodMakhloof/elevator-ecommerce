import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { emitNotificationCreated } from '../notifications/notification-events';
import { Prisma, CommissionStatus, CommissionInvoiceStatus, SubOrderStatus } from '@prisma/client';
import {
  POLICY_KEYS,
  getNumericSetting,
} from '../common/platform-settings.util';
import { computePlatformDues } from './platform-dues';
import { lockTraderLedger, latestLedgerBalance, nextLedgerTimestamp } from './ledger-lock.util';
import { recheckCreditLimit } from './credit-limit.util';
import { computeSupplierView } from '../sub-orders/supplier-view.util';
import {
  Decimal,
  toDecimal,
  toNumber,
  round2,
  eq,
  gt,
  gte,
  lt,
  lte,
  min,
} from '../common/money.util';

/** A delivered sub-order whose held money waits for a delivery confirmation. */
export interface PendingReleaseItem {
  subOrderId: string;
  orderNumber: string | null;
  amount: number;
  deliveredAt: Date | null;
  /** When the hold lapses on its own; null if the delivery date is unknown. */
  releasesAt: Date | null;
}

@Injectable()
export class CommissionService {
  private readonly logger = new Logger(CommissionService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Accrue commission for a delivered SubOrder
   * Called when SubOrder status → DELIVERED
   * Idempotent: Can be called multiple times safely
   */
  async accrueCommission(subOrderId: string) {
    this.logger.log(`Accruing commission for SubOrder ${subOrderId}`);

    const outcome = await this.prisma.$transaction((tx) => this.accrueSubOrderInTx(tx, subOrderId));
    const result = outcome.record;

    if (outcome.created && result) {
      this.logger.log(
        `Commission accrued: ${toNumber(result.margin)} EGP for SubOrder ${subOrderId} (Trader: ${result.traderId})`
      );
      await this.checkCreditLimit(result.traderId);
    }

    return result;
  }

  /**
   * The one sub-order accrual, shared by the DELIVERED status change and the
   * delivery-note confirmation so the two can never drift apart. Runs inside
   * the caller's transaction.
   *
   * Books, exactly once (sub-order row lock + commissionAccrued flag):
   *  - ACCRUED +dues (single margin, computePlatformDues).
   *  - DEPOSIT_PAYABLE −held when the platform holds money for this sub-order
   *    (a confirmed deposit share, or a full prepayment). That money belongs to
   *    the supplier, so the ledger shows the net position: dues − held. When the
   *    held money covers the dues the record is PAID on the spot — the platform
   *    already has its cut — so it is never invoiced; the remainder is paid out
   *    via recordSupplierPayout.
   *
   * Every ledger read-then-append runs under the trader row lock.
   */
  async accrueSubOrderInTx(
    tx: Prisma.TransactionClient,
    subOrderId: string,
  ): Promise<{ record: any; created: boolean; heldCredited: number }> {
    // Locking read of the flag: a plain read could come from a snapshot taken
    // before this transaction waited for the row (REPEATABLE READ).
    const locked = await tx.$queryRaw<Array<{ commissionAccrued: unknown }>>`
      SELECT commissionAccrued FROM sub_orders WHERE id = ${subOrderId} FOR UPDATE`;
    const lockedAccrued = Array.isArray(locked) && locked[0] ? Boolean(Number(locked[0].commissionAccrued)) : false;
    const subOrder = await tx.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          select: {
            orderNumber: true,
            total: true,
            paymentMethod: true,
            paymentStatus: true,
            depositStatus: true,
            depositAmount: true,
            depositPercent: true,
            walletPaidAmount: true,
          },
        },
      },
    });

    if (!subOrder) {
      throw new NotFoundException(`SubOrder ${subOrderId} not found`);
    }

    if (lockedAccrued || subOrder.commissionAccrued) {
      this.logger.warn(`Commission already accrued for SubOrder ${subOrderId}`);
      const existing = await tx.commissionRecord.findFirst({ where: { subOrderId } });
      return { record: existing, created: false, heldCredited: 0 };
    }

    if (!subOrder.traderId) {
      throw new BadRequestException(`SubOrder ${subOrderId} has no trader assigned`);
    }

    // Check if SubOrder is delivered
    if (subOrder.status !== SubOrderStatus.DELIVERED) {
      throw new BadRequestException(
        `Cannot accrue commission for SubOrder ${subOrderId} with status ${subOrder.status}. Must be DELIVERED.`
      );
    }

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
    const { priceMargin, supplierCommission, margin } = computePlatformDues(subOrder.adminMargin);

    // Validate price margin is not negative (matches project/cabin order guard)
    if (lt(priceMargin, 0)) {
      throw new BadRequestException(
        `Cannot accrue commission for SubOrder ${subOrderId}. Negative margin detected: ${toNumber(priceMargin)} EGP. Selling price (${toNumber(sellingPrice)}) is less than supplier price (${toNumber(supplierPrice)}).`
      );
    }

    const traderId = subOrder.traderId;
    const orderRef = subOrder.order?.orderNumber ?? `SubOrder ${subOrderId.slice(0, 8)}...`;

    // Money the platform holds for this sub-order (deposit share or prepayment).
    const held = subOrder.order
      ? toDecimal(computeSupplierView({ subOrder, order: subOrder.order }).depositHeldByPlatform)
      : toDecimal(0);
    const heldCoversDues = gt(held, 0) && gte(held, margin);
    const now = new Date();

    await lockTraderLedger(tx, traderId);
    const balanceBefore = await latestLedgerBalance(tx, traderId);

    const commissionRecord = await tx.commissionRecord.create({
      data: {
        subOrderId,
        traderId,
        orderId: subOrder.orderId,
        supplierPrice: toNumber(supplierPrice),
        sellingPrice: toNumber(sellingPrice),
        margin: toNumber(margin),
        priceMargin: toNumber(priceMargin),
        supplierCommission: toNumber(supplierCommission),
        status: heldCoversDues ? CommissionStatus.PAID : CommissionStatus.ACCRUED,
        accruedAt: now,
        ...(heldCoversDues
          ? { paidAt: now, notes: 'Dues collected from money held by the platform' }
          : {}),
      },
    });

    const commissionMargin = toDecimal(commissionRecord.margin);

    await tx.subOrder.update({
      where: { id: subOrderId },
      data: { commissionAccrued: true },
    });

    // Held money is booked BEFORE the dues. The platform collected the order,
    // so the supplier's running balance must go «owed held» → «owed held − dues»;
    // the other order showed a «you owe the platform» step that never existed.
    let entryAt = await nextLedgerTimestamp(tx, traderId);
    let running = balanceBefore;
    if (gt(held, 0)) {
      const afterHeld = round2(running.minus(held));
      await tx.commissionLedgerEntry.create({
        data: {
          traderId,
          entryType: 'DEPOSIT_PAYABLE',
          amount: toNumber(held.neg()),
          balanceBefore: toNumber(running),
          balanceAfter: toNumber(afterHeld),
          commissionRecordId: commissionRecord.id,
          description: `Money held by the platform for order ${orderRef} — owed to the supplier`,
          metadata: { source: 'SUB_ORDER', subOrderId, orderNumber: subOrder.order?.orderNumber ?? null },
          createdAt: entryAt,
        },
      });
      running = afterHeld;
      entryAt = new Date(entryAt.getTime() + 1);
    }

    await tx.commissionLedgerEntry.create({
      data: {
        traderId,
        entryType: 'ACCRUED',
        amount: toNumber(commissionMargin),
        balanceBefore: toNumber(running),
        balanceAfter: toNumber(round2(running.plus(commissionMargin))),
        commissionRecordId: commissionRecord.id,
        description: heldCoversDues
          ? `Commission for order ${orderRef} — taken from money held by the platform`
          : `Commission accrued for order ${orderRef}`,
        metadata: heldCoversDues ? { takenFromHeld: true } : undefined,
        createdAt: entryAt,
      },
    });

    await tx.traderProfile.update({
      where: { id: traderId },
      data: { commissionBalance: { increment: toNumber(round2(commissionMargin.minus(held))) } },
    });

    return { record: commissionRecord, created: true, heldCredited: toNumber(held) };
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

      // Serialize ledger writers for this trader before chaining off the last entry.
      await lockTraderLedger(tx, projectOrder.traderId);
      const balanceBefore = await latestLedgerBalance(tx, projectOrder.traderId);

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
          createdAt: await nextLedgerTimestamp(tx, projectOrder.traderId),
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

      await lockTraderLedger(tx, traderId);
      const balanceBefore = await latestLedgerBalance(tx, traderId);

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

      await tx.cabinOrder.update({
        where: { id: cabinOrderId },
        data: { commissionAccrued: true, commissionAmount: toNumber(commissionMargin) },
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
      const depositCoversDues = gt(heldDeposit, 0) && gte(heldDeposit, commissionMargin);

      // Explicit timestamps: the ledger chains entries by createdAt, and two
      // rows written in the same millisecond would have no defined order.
      // The deposit goes first so the running balance never shows the factory
      // owing dues on an order whose money the platform is holding.
      let entryAt = await nextLedgerTimestamp(tx, traderId);
      let running = balanceBefore;
      if (gt(heldDeposit, 0)) {
        const afterHeld = round2(running.minus(heldDeposit));
        await tx.commissionLedgerEntry.create({
          data: {
            traderId,
            entryType: 'DEPOSIT_PAYABLE',
            amount: toNumber(heldDeposit.neg()),
            balanceBefore: toNumber(running),
            balanceAfter: toNumber(afterHeld),
            commissionRecordId: commissionRecord.id,
            description: `Deposit held for CabinOrder ${cabinOrder.orderNumber} — owed to the factory`,
            createdAt: entryAt,
          },
        });
        running = afterHeld;
        entryAt = new Date(entryAt.getTime() + 1);
      }

      await tx.commissionLedgerEntry.create({
        data: {
          traderId,
          entryType: 'ACCRUED',
          amount: toNumber(commissionMargin),
          balanceBefore: toNumber(running),
          balanceAfter: toNumber(round2(running.plus(commissionMargin))),
          commissionRecordId: commissionRecord.id,
          description: depositCoversDues
            ? `Commission for CabinOrder ${cabinOrder.orderNumber} — taken from the held deposit`
            : `Commission accrued for CabinOrder ${cabinOrder.orderNumber}`,
          metadata: depositCoversDues ? { takenFromHeld: true } : undefined,
          createdAt: entryAt,
        },
      });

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
   * notify the trader + admins; lift the block when it drops back below.
   * Never throws — accruals must not fail because of notification plumbing.
   */
  async checkCreditLimit(traderId: string): Promise<void> {
    await recheckCreditLimit(this.prisma, traderId);
  }

  /**
   * A money notification for a supplier/factory portal (read by traderId, links
   * to the balance page). Never throws. Wording never mentions the platform's
   * margin or rates — only what the supplier owes, is owed, or was paid.
   */
  async notifyTrader(
    traderId: string,
    title: string,
    message: string,
    metadata?: Record<string, any>,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<void> {
    try {
      const n = await client.notification.create({
        data: {
          traderId,
          type: 'PAYMENT_RECEIVED',
          title,
          message,
          link: '/dashboard/balance',
          metadata,
        },
      });
      // Side channels (app push, WhatsApp) only for rows written outside a
      // transaction: a row inside one could still be rolled back.
      if (client === this.prisma) emitNotificationCreated(n);
    } catch (error) {
      this.logger.error(`notifyTrader failed for ${traderId}: ${(error as Error).message}`);
    }
  }

  /**
   * Reverse the platform commission for a completed refund return.
   *
   * The reversal is the exact platform dues on the returned lines:
   *   Σ (customer unit price − supplier unit price) × returned qty
   * per sub-order record (computePlatformDues semantics), never more than what
   * is still unreversed on that record (margin − reversedAmount). Records for
   * sub-orders the return does not touch are left alone. Only when the return
   * lines cannot be priced (no lines, or no supplier price on a line — legacy
   * rows, project/cabin records) does it fall back to a share of the record's
   * margin proportional to the refunded value.
   *
   * Idempotency is the caller's responsibility (ReturnRequest.commissionReversedAt).
   * Works for ACCRUED, INVOICED and PAID records: the trader balance and the
   * immutable ledger always carry the correction; a fully-reversed ACCRUED
   * record flips to REVERSED so it never gets invoiced.
   *
   * When the caller passes its transaction it must re-run checkCreditLimit
   * after commit; without one this method does so itself.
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

    // When called without a transaction, wrap the entire operation and re-check
    // the credit block once it has committed. When called from another
    // transaction (e.g. return completion), participate in it so the return
    // status and commission ledger stay atomically consistent.
    if (!tx) {
      const result = await this.prisma.$transaction((txClient) =>
        this.reverseCommissionForReturn(params, txClient),
      );
      if (result && result.reversed > 0) {
        await this.checkCreditLimit(traderId);
      }
      return result;
    }

    // Trader row first (ledger chain), then the records (so a concurrent
    // invoice run cannot re-price them under us).
    await lockTraderLedger(tx, traderId);
    // Locking read of the records themselves: the caller's transaction may have
    // taken its REPEATABLE READ snapshot long before it queued behind the trader
    // lock, so a plain read could return a stale status or reversedAmount (and
    // over-reverse, or miss that an invoice run picked the record up).
    const lockedRecords = await tx.$queryRaw<any[]>`
      SELECT id, subOrderId, status, margin, reversedAmount, sellingPrice, invoiceId
      FROM commission_records
      WHERE traderId = ${traderId} AND orderId = ${orderId}
        AND status IN ('ACCRUED', 'INVOICED', 'PAID')
      FOR UPDATE`;
    const records: Array<{
      id: string;
      subOrderId: string | null;
      status: CommissionStatus;
      margin: any;
      reversedAmount: any;
      sellingPrice: any;
      invoiceId: string | null;
    }> = Array.isArray(lockedRecords)
      ? lockedRecords
      : await tx.commissionRecord.findMany({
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

    const returnLines = await tx.returnRequestItem.findMany({
      where: { returnRequestId },
      select: {
        quantity: true,
        orderItem: {
          select: {
            price: true,
            internalSupplierPrice: true,
            subOrderItem: { select: { subOrderId: true } },
          },
        },
      },
    });

    let totalReversed = toDecimal(0);

    for (const record of records) {
      const remaining = toDecimal(record.margin).minus(record.reversedAmount);
      if (lte(remaining, 0)) continue;

      const reversal = round2(
        min(remaining, this.returnedDues(record, returnLines, refundedValue)),
      );
      if (lte(reversal, 0)) continue;

      const balanceBefore = await latestLedgerBalance(tx, traderId);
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
        const lockedInvoice = await tx.$queryRaw<Array<{ status: string; totalCommission: any }>>`
          SELECT status, totalCommission FROM commission_invoices WHERE id = ${record.invoiceId} FOR UPDATE`;
        const invoice = Array.isArray(lockedInvoice)
          ? lockedInvoice[0]
          : await tx.commissionInvoice.findUnique({
              where: { id: record.invoiceId },
              select: { status: true, totalCommission: true },
            });
        if (invoice && invoice.status !== CommissionInvoiceStatus.PAID && invoice.status !== CommissionInvoiceStatus.CANCELLED) {
          const newTotal = Decimal.max(round2(toDecimal(invoice.totalCommission).minus(reversal)), 0);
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
          metadata: { returnRequestId, returnNumber },
          createdAt: await nextLedgerTimestamp(tx, traderId),
        },
      });

      totalReversed = totalReversed.plus(reversal);
    }

    if (gt(totalReversed, 0)) {
      this.logger.log(
        `Reversed ${toNumber(totalReversed)} EGP commission for return ${returnNumber} (trader ${traderId})`
      );
      await this.notifyTrader(
        traderId,
        'تم تخفيض المستحق عليك بسبب مرتجع',
        `بسبب المرتجع ${returnNumber} تم تخفيض المستحق عليك للمنصة بمبلغ ${toNumber(round2(totalReversed))} ج.`,
        { returnRequestId, returnNumber, amount: toNumber(round2(totalReversed)) },
        tx,
      );
    }

    return { reversed: toNumber(totalReversed) };
  }

  /**
   * Platform dues carried by the returned lines of one commission record.
   * Exact when every line on the record's sub-order has a supplier price;
   * otherwise a proportional share of the record's margin.
   */
  private returnedDues(
    record: { subOrderId: string | null; margin: any; sellingPrice: any },
    returnLines: Array<{
      quantity: number;
      orderItem: { price: any; internalSupplierPrice: any; subOrderItem: { subOrderId: string } | null } | null;
    }>,
    refundedValue: number,
  ): Decimal {
    const proportional = (value: Decimal) =>
      gt(record.sellingPrice, 0)
        ? toDecimal(record.margin).mul(value.div(toDecimal(record.sellingPrice)))
        : toDecimal(record.margin);

    if (!record.subOrderId || returnLines.length === 0) {
      return proportional(toDecimal(refundedValue));
    }

    const lines = returnLines.filter(
      (l) => l.orderItem?.subOrderItem?.subOrderId === record.subOrderId,
    );
    // The return does not touch this sub-order — nothing of its dues to reverse.
    if (lines.length === 0) return toDecimal(0);

    if (lines.every((l) => l.orderItem?.internalSupplierPrice != null)) {
      const spread = lines.reduce(
        (acc, l) =>
          acc.plus(
            Decimal.max(
              toDecimal(l.orderItem!.price).minus(toDecimal(l.orderItem!.internalSupplierPrice)),
              0,
            ).mul(l.quantity),
          ),
        toDecimal(0),
      );
      return computePlatformDues(spread).margin;
    }

    const linesValue = lines.reduce(
      (acc, l) => acc.plus(toDecimal(l.orderItem?.price ?? 0).mul(l.quantity)),
      toDecimal(0),
    );
    return proportional(linesValue);
  }

  /**
   * Undo the held-money credit (DEPOSIT_PAYABLE) of the returned lines when a
   * money-back return is completed. The platform refunds the customer out of
   * the money it held for that sub-order, so that part is no longer owed to
   * the supplier.
   *
   *   reversal = held × returnedLinesValue / subOrderCustomerTotal
   *
   * clamped so a record's held credit never goes below zero. Idempotent per
   * (return, commission record). Must run inside the completion transaction;
   * takes the trader ledger lock itself. Cabin and project records are never
   * touched (they have no sub-order).
   */
  async reverseHeldCreditForReturn(
    params: { returnRequestId: string; returnNumber: string; orderId: string; traderId: string },
    tx: Prisma.TransactionClient,
  ): Promise<{ reversed: number }> {
    const { returnRequestId, returnNumber, orderId, traderId } = params;

    await lockTraderLedger(tx, traderId);

    const records = await tx.commissionRecord.findMany({
      where: {
        traderId,
        orderId,
        subOrderId: { not: null },
        ledgerEntries: { some: { entryType: 'DEPOSIT_PAYABLE' } },
      },
      select: {
        id: true,
        subOrderId: true,
        subOrder: { select: { total: true, shippingCost: true, order: { select: { orderNumber: true } } } },
        ledgerEntries: {
          where: { entryType: { in: ['DEPOSIT_PAYABLE', 'DEPOSIT_PAYABLE_REVERSED'] } },
          select: { entryType: true, amount: true, metadata: true },
        },
      },
    });
    if (!records.length) return { reversed: 0 };

    const returnLines = await tx.returnRequestItem.findMany({
      where: { returnRequestId },
      select: {
        quantity: true,
        orderItem: { select: { price: true, subOrderItem: { select: { subOrderId: true } } } },
      },
    });

    let total = toDecimal(0);
    for (const record of records) {
      const alreadyForThisReturn = record.ledgerEntries.some(
        (e) =>
          e.entryType === 'DEPOSIT_PAYABLE_REVERSED' &&
          (e.metadata as Record<string, unknown> | null)?.returnRequestId === returnRequestId,
      );
      if (alreadyForThisReturn) continue;

      const held = record.ledgerEntries
        .filter((e) => e.entryType === 'DEPOSIT_PAYABLE')
        .reduce((acc, e) => acc.plus(toDecimal(e.amount).negated()), toDecimal(0));
      const reversedBefore = record.ledgerEntries
        .filter((e) => e.entryType === 'DEPOSIT_PAYABLE_REVERSED')
        .reduce((acc, e) => acc.plus(toDecimal(e.amount)), toDecimal(0));
      const remaining = held.minus(reversedBefore);
      if (lte(remaining, 0)) continue;

      let lines = returnLines.filter((l) => l.orderItem?.subOrderItem?.subOrderId === record.subOrderId);
      // Legacy lines without a sub-order link belong to the only held record.
      if (!lines.length && records.length === 1 && returnLines.every((l) => !l.orderItem?.subOrderItem)) {
        lines = returnLines;
      }
      if (!lines.length) continue;

      const linesValue = lines.reduce(
        (acc, l) => acc.plus(toDecimal(l.orderItem?.price ?? 0).mul(l.quantity)),
        toDecimal(0),
      );
      const customerTotal = toDecimal(record.subOrder?.total ?? 0).plus(
        toDecimal(record.subOrder?.shippingCost ?? 0),
      );
      if (lte(linesValue, 0) || lte(customerTotal, 0)) continue;

      const reversal = round2(min(remaining, held.mul(linesValue).div(customerTotal)));
      if (lte(reversal, 0)) continue;

      const balanceBefore = await latestLedgerBalance(tx, traderId);
      const balanceAfter = round2(balanceBefore.plus(reversal));
      await tx.traderProfile.update({
        where: { id: traderId },
        data: { commissionBalance: { increment: toNumber(reversal) } },
      });
      await tx.commissionLedgerEntry.create({
        data: {
          traderId,
          entryType: 'DEPOSIT_PAYABLE_REVERSED',
          amount: toNumber(reversal),
          balanceBefore,
          balanceAfter,
          commissionRecordId: record.id,
          description: `Held money refunded to the customer for return ${returnNumber}`,
          metadata: {
            returnRequestId,
            returnNumber,
            subOrderId: record.subOrderId,
            orderNumber: record.subOrder?.order?.orderNumber ?? null,
          },
          createdAt: await nextLedgerTimestamp(tx, traderId),
        },
      });
      total = total.plus(reversal);
    }

    return { reversed: toNumber(round2(total)) };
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
   *
   * Removes what is still owed on the record (margin − reversedAmount) from the
   * trader's balance with a WAIVED ledger entry, whatever stage it is at:
   *  - ACCRUED: just the balance/ledger correction.
   *  - INVOICED on an unpaid invoice: the invoice total drops by the same amount
   *    (an invoice left with nothing on it is cancelled), so the trader is never
   *    billed for a waived order. Refused if that invoice is already paid.
   *  - PAID / REVERSED: refused — there is nothing left to waive.
   * The credit block is re-evaluated after commit.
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

    const result = await this.prisma.$transaction(async (tx) => {
      await lockTraderLedger(tx, record.traderId);
      await tx.$queryRaw`SELECT id FROM commission_records WHERE id = ${commissionRecordId} FOR UPDATE`;
      const fresh = await tx.commissionRecord.findUnique({ where: { id: commissionRecordId } });
      if (!fresh) {
        throw new NotFoundException(`Commission record ${commissionRecordId} not found`);
      }
      if (fresh.status === CommissionStatus.WAIVED) {
        return fresh; // idempotent
      }
      if (fresh.status === CommissionStatus.PAID) {
        throw new BadRequestException('Cannot waive a commission that has already been paid');
      }
      if (fresh.status === CommissionStatus.REVERSED) {
        throw new BadRequestException('Cannot waive a commission that was fully reversed by a refund');
      }

      const amount = Decimal.max(round2(toDecimal(fresh.margin).minus(fresh.reversedAmount)), 0);

      if (fresh.status === CommissionStatus.INVOICED && fresh.invoiceId) {
        const invoice = await tx.commissionInvoice.findUnique({ where: { id: fresh.invoiceId } });
        if (invoice?.status === CommissionInvoiceStatus.PAID) {
          throw new BadRequestException(
            `Cannot waive: this commission is on invoice ${invoice.invoiceNumber}, which is already paid`
          );
        }
        if (invoice && invoice.status !== CommissionInvoiceStatus.CANCELLED) {
          const newTotal = Decimal.max(round2(toDecimal(invoice.totalCommission).minus(amount)), 0);
          const stillBilled = await tx.commissionRecord.count({
            where: {
              invoiceId: invoice.id,
              status: CommissionStatus.INVOICED,
              id: { not: fresh.id },
            },
          });
          await tx.commissionInvoice.update({
            where: { id: invoice.id },
            data:
              stillBilled === 0 && lte(newTotal, 0)
                ? {
                    totalCommission: newTotal,
                    status: CommissionInvoiceStatus.CANCELLED,
                    notes: `Cancelled: every commission on it was waived (last by admin ${adminUserId})`,
                  }
                : { totalCommission: newTotal },
          });
        }
      }

      const updated = await tx.commissionRecord.update({
        where: { id: commissionRecordId },
        data: {
          status: CommissionStatus.WAIVED,
          notes: `Waived by admin. Reason: ${reason}`,
        },
      });

      if (gt(amount, 0)) {
        const balanceBefore = await latestLedgerBalance(tx, record.traderId);
        const balanceAfter = round2(balanceBefore.minus(amount));

        await tx.traderProfile.update({
          where: { id: record.traderId },
          data: { commissionBalance: { decrement: toNumber(amount) } },
        });

        await tx.commissionLedgerEntry.create({
          data: {
            traderId: record.traderId,
            entryType: 'WAIVED',
            amount: amount.negated(),
            balanceBefore: balanceBefore,
            balanceAfter: balanceAfter,
            commissionRecordId: record.id,
            description: `Commission waived by admin ${adminUserId}. Reason: ${reason}`,
            createdAt: await nextLedgerTimestamp(tx, record.traderId),
          },
        });
      }

      return updated;
    });

    this.logger.log(
      `Commission waived: ${record.margin} EGP for SubOrder ${record.subOrderId} (Trader: ${record.trader.companyName})`
    );

    await this.checkCreditLimit(record.traderId);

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

  // ─────────────────────────── Supplier payouts ───────────────────────────

  /**
   * What each trader's pending cabin escrow currently contributes to their
   * balance. Cabin deposits are settled order-by-order through
   * DepositEscrowService.settleDeposit, which brings that contribution back to
   * zero, so the supplier-payout flow must leave it alone or the same deposit
   * would be paid out twice.
   *   payable booked (DEPOSIT_PAYABLE): +open dues − deposit
   *   legacy (no payable booked):       +open dues
   * where open dues = margin − reversedAmount while ACCRUED/INVOICED, else 0.
   */
  private async cabinEscrowContribution(
    client: Prisma.TransactionClient | PrismaService,
    traderIds?: string[],
  ): Promise<Map<string, Decimal>> {
    const orders = await client.cabinOrder.findMany({
      where: {
        depositStatus: 'CONFIRMED',
        commissionAccrued: true,
        manufacturerId: traderIds ? { in: traderIds } : { not: null },
      },
      select: {
        manufacturerId: true,
        depositAmount: true,
        commissionRecords: {
          select: {
            status: true,
            margin: true,
            reversedAmount: true,
            ledgerEntries: { where: { entryType: 'DEPOSIT_PAYABLE' }, select: { id: true } },
          },
        },
      },
    });
    const byTrader = new Map<string, Decimal>();
    for (const order of orders) {
      const record = order.commissionRecords[0];
      if (!order.manufacturerId || !record) continue;
      const openDues =
        record.status === CommissionStatus.ACCRUED || record.status === CommissionStatus.INVOICED
          ? toDecimal(record.margin).minus(record.reversedAmount)
          : toDecimal(0);
      const contribution = record.ledgerEntries.length
        ? openDues.minus(order.depositAmount)
        : openDues;
      byTrader.set(
        order.manufacturerId,
        (byTrader.get(order.manufacturerId) ?? toDecimal(0)).plus(contribution),
      );
    }
    return byTrader;
  }

  /** Days a sub-order's held-money payable waits for the customer's acknowledgement. */
  static readonly SUPPLIER_PAYABLE_HOLD_DAYS = 7;

  /**
   * Held-money payables (DEPOSIT_PAYABLE) of marketplace sub-orders that are
   * not yet releasable to the supplier, per trader (a positive amount).
   *
   * accrueSubOrderInTx books the payable the moment a sub-order reads
   * DELIVERED — and a supplier can mark their own sub-order DELIVERED. On a
   * prepaid order (deposit or full bank transfer) that would let a supplier
   * self-report a delivery and be paid out the customer's money straight away.
   * The ledger entry is still booked (the balance stays the single source of
   * truth); only payout eligibility waits until either
   *   - the customer acknowledged the delivery note (CLIENT_ACK), or an admin
   *     confirmed it (ADMIN_OVERRIDE), or
   *   - SUPPLIER_PAYABLE_HOLD_DAYS passed since deliveredAt.
   * Net of any DEPOSIT_PAYABLE_REVERSED already booked by a return. COD cash
   * the supplier collected at the door never produces a payable, so it is
   * unaffected.
   */
  private async unreleasedSubOrderPayables(
    client: Prisma.TransactionClient | PrismaService,
    traderIds?: string[],
    now: Date = new Date(),
  ): Promise<Map<string, { total: Decimal; items: PendingReleaseItem[] }>> {
    const holdMs = CommissionService.SUPPLIER_PAYABLE_HOLD_DAYS * 24 * 60 * 60 * 1000;
    const cutoff = new Date(now.getTime() - holdMs);
    const entries = await client.commissionLedgerEntry.findMany({
      where: {
        entryType: { in: ['DEPOSIT_PAYABLE', 'DEPOSIT_PAYABLE_REVERSED'] },
        ...(traderIds ? { traderId: { in: traderIds } } : {}),
        commissionRecord: {
          subOrderId: { not: null },
          subOrder: { OR: [{ deliveredAt: null }, { deliveredAt: { gt: cutoff } }] },
        },
      },
      select: {
        traderId: true,
        amount: true,
        commissionRecordId: true,
        commissionRecord: {
          select: {
            subOrderId: true,
            subOrder: {
              select: {
                deliveredAt: true,
                order: { select: { orderNumber: true } },
                deliveryNote: { select: { confirmationType: true } },
              },
            },
          },
        },
      },
    });

    const netByRecord = new Map<
      string,
      { traderId: string; net: Decimal; subOrderId: string | null; orderNumber: string | null; deliveredAt: Date | null }
    >();
    for (const entry of entries) {
      const subOrder = entry.commissionRecord?.subOrder;
      const type = subOrder?.deliveryNote?.confirmationType;
      if (type === 'CLIENT_ACK' || type === 'ADMIN_OVERRIDE') continue;
      const key = entry.commissionRecordId as string;
      const current = netByRecord.get(key) ?? {
        traderId: entry.traderId,
        net: toDecimal(0),
        subOrderId: entry.commissionRecord?.subOrderId ?? null,
        orderNumber: subOrder?.order?.orderNumber ?? null,
        deliveredAt: subOrder?.deliveredAt ?? null,
      };
      current.net = current.net.plus(toDecimal(entry.amount));
      netByRecord.set(key, current);
    }

    const byTrader = new Map<string, { total: Decimal; items: PendingReleaseItem[] }>();
    for (const rec of netByRecord.values()) {
      // Payables are booked negative; a fully reversed one nets to ≥ 0.
      const held = Decimal.max(rec.net.negated(), 0);
      if (lte(held, 0)) continue;
      const bucket = byTrader.get(rec.traderId) ?? { total: toDecimal(0), items: [] };
      bucket.total = bucket.total.plus(held);
      bucket.items.push({
        subOrderId: rec.subOrderId as string,
        orderNumber: rec.orderNumber,
        amount: toNumber(round2(held)),
        deliveredAt: rec.deliveredAt,
        releasesAt: rec.deliveredAt ? new Date(new Date(rec.deliveredAt).getTime() + holdMs) : null,
      });
      byTrader.set(rec.traderId, bucket);
    }
    return byTrader;
  }

  /**
   * The platform-owes-the-supplier amount that can be paid out now (≥ 0):
   * the balance without cabin escrow (settled per order) and with the
   * not-yet-released sub-order payables added back.
   */
  private payableNow(
    balance: any,
    cabinContribution: Decimal | undefined,
    unreleasedHeld?: Decimal,
  ): Decimal {
    const nonCabin = toDecimal(balance ?? 0)
      .minus(cabinContribution ?? 0)
      .plus(unreleasedHeld ?? 0);
    return round2(Decimal.max(nonCabin.negated(), 0));
  }

  /**
   * Admin: suppliers/factories the platform currently owes money to (held
   * deposits/prepayments net of their dues), excluding cabin escrow that is
   * settled per order.
   */
  async listSupplierPayables() {
    const cabin = await this.cabinEscrowContribution(this.prisma);
    const traders = await this.prisma.traderProfile.findMany({
      where: {
        OR: [
          { commissionBalance: { lt: 0 } },
          ...(cabin.size ? [{ id: { in: [...cabin.keys()] } }] : []),
        ],
      },
      select: {
        id: true,
        companyName: true,
        phone: true,
        isCabinManufacturer: true,
        commissionBalance: true,
        user: { select: { name: true, email: true, phone: true } },
      },
    });

    const onHold = await this.unreleasedSubOrderPayables(
      this.prisma,
      traders.map((t) => t.id),
    );

    const rows = [];
    for (const trader of traders) {
      const held = onHold.get(trader.id);
      const payable = this.payableNow(trader.commissionBalance, cabin.get(trader.id), held?.total);
      // Money still waiting for a delivery confirmation is listed too (with the
      // orders holding it), so the admin can see it and confirm the delivery
      // instead of facing a balance with no action.
      if (lte(payable, 0) && !(held && gt(held.total, 0))) continue;
      const lastPayout = await this.prisma.commissionLedgerEntry.findFirst({
        where: { traderId: trader.id, entryType: 'PAYOUT' },
        orderBy: { createdAt: 'desc' },
        select: { amount: true, createdAt: true, metadata: true },
      });
      rows.push({
        traderId: trader.id,
        companyName: trader.companyName,
        phone: trader.phone ?? trader.user?.phone ?? null,
        email: trader.user?.email ?? null,
        isCabinManufacturer: trader.isCabinManufacturer,
        balance: toNumber(round2(toDecimal(trader.commissionBalance))),
        cabinEscrowPending: toNumber(round2((cabin.get(trader.id) ?? toDecimal(0)).negated())),
        heldPendingDeliveryAck: toNumber(round2(held?.total ?? toDecimal(0))),
        pendingRelease: held?.items ?? [],
        payableNow: toNumber(payable),
        lastPayout: lastPayout
          ? {
              amount: toNumber(lastPayout.amount),
              date: lastPayout.createdAt,
              reference: (lastPayout.metadata as any)?.reference ?? null,
            }
          : null,
      });
    }
    return rows.sort((a, b) => b.payableNow - a.payableNow);
  }

  /**
   * Admin: record a transfer to a supplier of money the platform holds for them.
   * Mirrors DepositEscrowService.settleDeposit:
   *  - atomic under the trader ledger lock;
   *  - dues netting: a negative balance means held money already covers every
   *    open due, so open ACCRUED records and unpaid invoices are closed as PAID
   *    out of it in the same transaction (no ledger entry — the balance already
   *    nets them) and are never billed again;
   *  - a PAYOUT +amount entry brings the balance back toward zero;
   *  - idempotent on the transfer reference: repeating the same reference (and
   *    amount) returns the recorded payout, a different amount is refused.
   */
  async recordSupplierPayout(
    traderId: string,
    dto: { amount?: number; reference: string; method: string; notes?: string },
    adminUserId: string,
  ) {
    const reference = (dto.reference ?? '').trim();
    if (!reference) {
      throw new BadRequestException('A transfer reference is required');
    }
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: { id: true, companyName: true },
    });
    if (!trader) {
      throw new NotFoundException(`Trader ${traderId} not found`);
    }

    const outcome = await this.prisma.$transaction(async (tx) => {
      await lockTraderLedger(tx, traderId);

      const existing = await tx.commissionLedgerEntry.findFirst({
        where: {
          traderId,
          entryType: 'PAYOUT',
          metadata: { path: '$.reference', equals: reference },
        },
      });
      if (existing) {
        if (dto.amount != null && !eq(round2(toDecimal(existing.amount)), round2(toDecimal(dto.amount)))) {
          throw new BadRequestException(
            `Transfer reference ${reference} was already recorded for ${toNumber(existing.amount)} EGP`
          );
        }
        return { entry: existing, alreadyRecorded: true, nettedRecords: 0, nettedInvoices: [] as string[] };
      }

      const fresh = await tx.traderProfile.findUniqueOrThrow({
        where: { id: traderId },
        select: { commissionBalance: true },
      });
      const cabin = await this.cabinEscrowContribution(tx, [traderId]);
      const onHold = await this.unreleasedSubOrderPayables(tx, [traderId]);
      const payable = this.payableNow(
        fresh.commissionBalance,
        cabin.get(traderId),
        onHold.get(traderId)?.total,
      );
      if (lte(payable, 0)) {
        throw new BadRequestException('The platform owes this supplier nothing right now');
      }
      const amount = dto.amount != null ? round2(toDecimal(dto.amount)) : payable;
      if (lte(amount, 0)) {
        throw new BadRequestException('Payout amount must be greater than zero');
      }
      if (gt(amount, payable.plus(0.01))) {
        throw new BadRequestException(
          `Payout ${toNumber(amount)} exceeds what the platform owes this supplier (${toNumber(payable)})`
        );
      }

      const paidAt = new Date();
      const nettedNote = `Netted against supplier payout ${reference}`;

      // Open dues, excluding cabin dues still held against their own escrow.
      const netted = await tx.commissionRecord.updateMany({
        where: {
          traderId,
          status: CommissionStatus.ACCRUED,
          OR: [{ cabinOrderId: null }, { cabinOrder: { depositStatus: { not: 'CONFIRMED' } } }],
        },
        data: { status: CommissionStatus.PAID, paidAt, notes: nettedNote },
      });

      const openInvoices = await tx.commissionInvoice.findMany({
        where: {
          traderId,
          status: { in: [CommissionInvoiceStatus.ISSUED, CommissionInvoiceStatus.OVERDUE] },
        },
        select: { id: true, invoiceNumber: true },
      });
      for (const invoice of openInvoices) {
        await tx.commissionInvoice.update({
          where: { id: invoice.id },
          data: { status: CommissionInvoiceStatus.PAID, paidAt, notes: nettedNote },
        });
        await tx.commissionRecord.updateMany({
          where: { invoiceId: invoice.id, status: CommissionStatus.INVOICED },
          data: { status: CommissionStatus.PAID, paidAt },
        });
      }

      const balanceBefore = await latestLedgerBalance(tx, traderId);
      const balanceAfter = round2(balanceBefore.plus(amount));
      await tx.traderProfile.update({
        where: { id: traderId },
        data: { commissionBalance: { increment: toNumber(amount) } },
      });
      const entry = await tx.commissionLedgerEntry.create({
        data: {
          traderId,
          entryType: 'PAYOUT',
          amount: toNumber(amount),
          balanceBefore,
          balanceAfter,
          description: `Payout to supplier (ref ${reference})`,
          metadata: {
            kind: 'SUPPLIER_PAYOUT',
            reference,
            method: dto.method,
            notes: dto.notes ?? null,
            performedById: adminUserId,
            nettedRecords: netted.count,
            nettedInvoices: openInvoices.map((i) => i.invoiceNumber),
          },
          createdAt: await nextLedgerTimestamp(tx, traderId),
        },
      });

      return {
        entry,
        alreadyRecorded: false,
        nettedRecords: netted.count,
        nettedInvoices: openInvoices.map((i) => i.invoiceNumber),
      };
    });

    if (!outcome.alreadyRecorded) {
      await this.notifyTrader(
        traderId,
        'تم تحويل مستحقاتك',
        `حوّلت المنصة إليك ${toNumber(outcome.entry.amount)} ج من المبالغ المحتفظ بها لصالحك (مرجع التحويل: ${reference}).`,
        { amount: toNumber(outcome.entry.amount), reference, method: dto.method },
      );
      await this.checkCreditLimit(traderId);
      this.logger.log(
        `Supplier payout ${toNumber(outcome.entry.amount)} EGP to ${trader.companyName} (ref ${reference}) by ${adminUserId}`
      );
    }

    return {
      traderId,
      amount: toNumber(outcome.entry.amount),
      reference,
      method: (outcome.entry.metadata as any)?.method ?? dto.method,
      balanceAfter: toNumber(outcome.entry.balanceAfter),
      alreadyRecorded: outcome.alreadyRecorded,
      nettedRecords: outcome.nettedRecords,
      nettedInvoices: outcome.nettedInvoices,
      recordedAt: outcome.entry.createdAt,
    };
  }
}
