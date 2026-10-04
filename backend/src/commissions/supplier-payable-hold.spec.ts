import { BadRequestException } from '@nestjs/common';
import { CommissionService } from './commission.service';

/**
 * A supplier can mark their own sub-order DELIVERED, which books the
 * DEPOSIT_PAYABLE (money the platform holds for a prepaid / deposit order)
 * immediately. That payable must not be paid out until the customer
 * acknowledges the delivery note (CLIENT_ACK), an admin confirms it
 * (ADMIN_OVERRIDE), or SUPPLIER_PAYABLE_HOLD_DAYS pass.
 */
describe('CommissionService supplier payable hold', () => {
  const traderId = 'trader-1';
  let prisma: any;
  let service: CommissionService;

  const heldEntry = (confirmationType: string | null, amount = -1000) => ({
    traderId,
    amount,
    commissionRecordId: 'rec-1',
    commissionRecord: {
      subOrderId: 'so-1',
      subOrder: {
        deliveredAt: new Date('2026-10-01T10:00:00Z'),
        order: { orderNumber: 'ORD-1' },
        deliveryNote: confirmationType ? { confirmationType } : null,
      },
    },
  });

  beforeEach(() => {
    prisma = {
      cabinOrder: { findMany: jest.fn().mockResolvedValue([]) },
      traderProfile: {
        findMany: jest.fn().mockResolvedValue([
          { id: traderId, companyName: 'S', commissionBalance: -1000, user: null },
        ]),
        findUnique: jest.fn().mockResolvedValue({ id: traderId, companyName: 'S' }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ commissionBalance: -1000 }),
      },
      commissionLedgerEntry: {
        findMany: jest.fn(),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };
    service = new CommissionService(prisma);
  });

  it('lists a self-reported delivery payable as held, not payable, with the order to confirm', async () => {
    prisma.commissionLedgerEntry.findMany.mockResolvedValue([heldEntry(null)]);
    const rows = await service.listSupplierPayables();
    // The admin must see the money and why it is not payable yet — a silent
    // omission left a 200k balance with no way to act on it.
    expect(rows).toHaveLength(1);
    expect(rows[0].payableNow).toBe(0);
    expect(rows[0].heldPendingDeliveryAck).toBe(1000);
    expect(rows[0].pendingRelease).toEqual([
      {
        subOrderId: 'so-1',
        orderNumber: 'ORD-1',
        amount: 1000,
        deliveredAt: new Date('2026-10-01T10:00:00Z'),
        releasesAt: new Date('2026-10-08T10:00:00Z'),
      },
    ]);
  });

  it('releases it once the customer acknowledged the delivery note', async () => {
    prisma.commissionLedgerEntry.findMany.mockResolvedValue([heldEntry('CLIENT_ACK')]);
    const rows = await service.listSupplierPayables();
    expect(rows).toHaveLength(1);
    expect(rows[0].payableNow).toBe(1000);
    expect(rows[0].heldPendingDeliveryAck).toBe(0);
  });

  it('only queries payables delivered within the hold window', async () => {
    prisma.commissionLedgerEntry.findMany.mockResolvedValue([]);
    const before = Date.now();
    await service.listSupplierPayables();
    const where = prisma.commissionLedgerEntry.findMany.mock.calls[0][0].where;
    const cutoff: Date = where.commissionRecord.subOrder.OR[1].deliveredAt.gt;
    const days = (before - cutoff.getTime()) / (24 * 60 * 60 * 1000);
    expect(Math.round(days)).toBe(CommissionService.SUPPLIER_PAYABLE_HOLD_DAYS);
  });

  it('nets a return reversal against the held payable', async () => {
    prisma.commissionLedgerEntry.findMany.mockResolvedValue([
      heldEntry(null, -1000),
      heldEntry(null, 400),
    ]);
    const rows = await service.listSupplierPayables();
    expect(rows).toHaveLength(1);
    expect(rows[0].payableNow).toBe(400);
    expect(rows[0].heldPendingDeliveryAck).toBe(600);
  });

  it('refuses a payout of money still on hold', async () => {
    prisma.commissionLedgerEntry.findMany.mockResolvedValue([heldEntry(null)]);
    await expect(
      service.recordSupplierPayout(traderId, { reference: 'TRX-1', method: 'BANK' }, 'admin-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
