import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DepositEscrowService } from './deposit-escrow.service';
import { CommissionService } from '../commissions/commission.service';
import { TraderLedgerService } from '../commissions/trader-ledger.service';
import { CabinAssignmentService } from './cabin-assignment.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';
import { toNumber } from '../common/money.util';
import { UploadedAssetService } from '../upload/uploaded-asset.service';

describe('DepositEscrowService', () => {
  let service: DepositEscrowService;
  let prisma: MockPrisma;
  const commission = { checkCreditLimit: jest.fn() };
  const ledger = { updateLedgerForPeriod: jest.fn() };
  // Chain start is fire-and-forget once the deposit is confirmed; stubbed here so
  // these tests stay about the escrow money movements.
  const assignment = { startChain: jest.fn() };

  const userId = 'user-1';
  const adminId = 'admin-1';
  const manufacturerId = 'mfg-1';
  const orderId = 'cab-1';

  // Spec worked example: total 100000, mfgPrice 85000, dues (margin) 17550.
  const baseOrder = {
    id: orderId,
    orderNumber: 'CAB-2026-000001',
    userId,
    manufacturerId,
    status: 'DELIVERED',
    total: 100000,
    manufacturerPrice: 85000,
    currency: 'EGP',
    depositAmount: 40000,
    depositPercent: 0.4,
    depositStatus: 'CONFIRMED',
    depositReceiptUrl: 'http://x/receipt.png',
    depositReference: 'TRX-IN-1',
    cancelledFromStatus: null,
  };

  const accruedRecord = {
    id: 'cr-1',
    cabinOrderId: orderId,
    traderId: manufacturerId,
    margin: 17550,
    status: 'ACCRUED',
  };

  beforeEach(async () => {
    prisma = createMockPrisma([
      'cabinOrder',
      'depositTransaction',
      'commissionRecord',
      'commissionLedgerEntry',
      'traderProfile',
      'notification',
      'systemSetting',
    ]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => ({ asset: { id: 'asset-1' }, url })), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        DepositEscrowService,
        { provide: PrismaService, useValue: prisma },
        { provide: CommissionService, useValue: commission },
        { provide: TraderLedgerService, useValue: ledger },
        { provide: CabinAssignmentService, useValue: assignment },
      ],
    }).compile();
    service = module.get(DepositEscrowService);
    jest.clearAllMocks();
    // default passthroughs
    prisma.cabinOrder.update.mockImplementation(({ data }: any) => ({ ...baseOrder, ...data }));
    prisma.depositTransaction.create.mockImplementation(({ data }: any) => ({ id: 'dt', ...data }));
    prisma.depositTransaction.findFirst.mockResolvedValue({ reference: 'OUT-1' });
    prisma.notification.create.mockResolvedValue({});
    prisma.commissionLedgerEntry.findFirst.mockResolvedValue(null);
    prisma.commissionLedgerEntry.create.mockResolvedValue({});
    prisma.commissionRecord.update.mockResolvedValue({});
    prisma.traderProfile.update.mockResolvedValue({});
  });

  // ───────────────────────── submitReceipt (client) ─────────────────────────
  describe('submitReceipt', () => {
    it('404s when the order belongs to another customer (IDOR)', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, userId: 'other', depositStatus: 'PENDING' });
      await expect(
        service.submitReceipt(userId, orderId, 'http://x/r.png', 'TRX'),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects upload when deposit is already CONFIRMED', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'CONFIRMED' });
      await expect(
        service.submitReceipt(userId, orderId, 'http://x/r.png', 'TRX'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects a receipt on a CANCELLED order', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({
        ...baseOrder,
        status: 'CANCELLED',
        depositStatus: 'PENDING',
      });
      await expect(
        service.submitReceipt(userId, orderId, 'http://x/r.png', 'TRX'),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.cabinOrder.updateMany).not.toHaveBeenCalled();
    });

    it('rejects when the order was cancelled between the read and the write', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, status: 'PENDING', depositStatus: 'PENDING' });
      prisma.cabinOrder.updateMany.mockResolvedValue({ count: 0 });
      await expect(
        service.submitReceipt(userId, orderId, 'http://x/r.png', 'TRX'),
      ).rejects.toThrow(BadRequestException);
    });

    it('moves PENDING → RECEIPT_SUBMITTED and records receipt + reference', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'PENDING' });
      prisma.cabinOrder.updateMany.mockResolvedValue({ count: 1 });
      await service.submitReceipt(userId, orderId, 'http://x/r.png', 'TRX-9');
      const call = prisma.cabinOrder.updateMany.mock.calls[0][0];
      expect(call.where).toMatchObject({ status: { not: 'CANCELLED' } });
      const data = call.data;
      expect(data.depositStatus).toBe('RECEIPT_SUBMITTED');
      expect(data.depositReceiptUrl).toBe('http://x/r.png');
      expect(data.depositReference).toBe('TRX-9');
      expect(data.depositReceiptAt).toBeInstanceOf(Date);
    });

    it('allows re-upload while still RECEIPT_SUBMITTED', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'RECEIPT_SUBMITTED' });
      prisma.cabinOrder.updateMany.mockResolvedValue({ count: 1 });
      await expect(
        service.submitReceipt(userId, orderId, 'http://x/r2.png', 'TRX-10'),
      ).resolves.toBeDefined();
    });
  });

  // ───────────────────────── confirmDeposit (admin) ─────────────────────────
  describe('confirmDeposit', () => {
    it('moves RECEIPT_SUBMITTED → CONFIRMED and writes a RECEIVED transaction', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'RECEIPT_SUBMITTED' });
      await service.confirmDeposit(orderId, adminId);
      const data = prisma.cabinOrder.update.mock.calls[0][0].data;
      expect(data.depositStatus).toBe('CONFIRMED');
      expect(data.depositConfirmedBy).toBe(adminId);
      const tx = prisma.depositTransaction.create.mock.calls[0][0].data;
      expect(tx.type).toBe('RECEIVED');
      expect(toNumber(tx.amount)).toBe(40000);
      expect(tx.reference).toBe('TRX-IN-1');
      expect(tx.performedById).toBe(adminId);
    });

    it('is idempotent when already CONFIRMED (no duplicate RECEIVED tx)', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'CONFIRMED' });
      await service.confirmDeposit(orderId, adminId);
      expect(prisma.depositTransaction.create).not.toHaveBeenCalled();
    });

    it('rejects confirming a SETTLED deposit', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'SETTLED' });
      await expect(service.confirmDeposit(orderId, adminId)).rejects.toThrow(BadRequestException);
    });

    it('rejects confirming the deposit of a CANCELLED order', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({
        ...baseOrder,
        status: 'CANCELLED',
        depositStatus: 'RECEIPT_SUBMITTED',
      });
      await expect(service.confirmDeposit(orderId, adminId)).rejects.toThrow(BadRequestException);
      expect(prisma.depositTransaction.create).not.toHaveBeenCalled();
      expect(assignment.startChain).not.toHaveBeenCalled();
    });

    it('rejects confirming an order with no deposit (NOT_REQUIRED)', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'NOT_REQUIRED' });
      await expect(service.confirmDeposit(orderId, adminId)).rejects.toThrow(BadRequestException);
    });
  });

  // ───────────────────────── rejectReceipt (admin) ─────────────────────────
  describe('rejectReceipt', () => {
    it('moves RECEIPT_SUBMITTED → PENDING and clears receipt fields', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'RECEIPT_SUBMITTED' });
      await service.rejectReceipt(orderId, adminId, 'blurry image');
      const data = prisma.cabinOrder.update.mock.calls[0][0].data;
      expect(data.depositStatus).toBe('PENDING');
      expect(data.depositReceiptUrl).toBeNull();
    });

    it('rejects when not in RECEIPT_SUBMITTED', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'CONFIRMED' });
      await expect(service.rejectReceipt(orderId, adminId, 'x')).rejects.toThrow(BadRequestException);
    });
  });

  // ───────────────────────── waiveDeposit (admin) ─────────────────────────
  describe('waiveDeposit', () => {
    it('waives a PENDING deposit', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'PENDING' });
      await service.waiveDeposit(orderId, adminId);
      expect(prisma.cabinOrder.update.mock.calls[0][0].data.depositStatus).toBe('WAIVED');
    });

    it('refuses to waive a CONFIRMED (already-collected) deposit', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'CONFIRMED' });
      await expect(service.waiveDeposit(orderId, adminId)).rejects.toThrow(BadRequestException);
    });
  });

  // ───────────────────────── settleDeposit (the money) ─────────────────────────
  describe('settleDeposit', () => {
    it('rejects settling an order that is not DELIVERED', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, status: 'SHIPPED' });
      await expect(service.settleDeposit(orderId, adminId, 'OUT-1')).rejects.toThrow(BadRequestException);
    });

    it('rejects settling when the deposit is not CONFIRMED', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'PENDING' });
      await expect(service.settleDeposit(orderId, adminId, 'OUT-1')).rejects.toThrow(BadRequestException);
    });

    it('idempotently returns an already SETTLED order without duplicate transactions', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositStatus: 'SETTLED' });
      const result = await service.settleDeposit(orderId, adminId, 'OUT-1');
      expect(result.depositStatus).toBe('SETTLED');
      expect(prisma.depositTransaction.create).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    // At delivery the deposit is booked as owed to the factory (DEPOSIT_PAYABLE
    // −40000) next to the dues (ACCRUED +17550), leaving the factory at −22450:
    // the platform owes it 22450. Settling is the payout that clears that.
    it('deposit booked as payable at delivery: pays out +(deposit−dues) and clears the balance', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(baseOrder);
      prisma.commissionRecord.findFirst.mockResolvedValue(accruedRecord);
      prisma.commissionLedgerEntry.findFirst.mockImplementation(({ where }: any) =>
        Promise.resolve(
          where?.entryType === 'DEPOSIT_PAYABLE' ? { id: 'le-payable' } : { balanceAfter: -22450 },
        ),
      );

      await service.settleDeposit(orderId, adminId, 'OUT-77');

      // SETTLED transaction: payout = 40000 - 17550 = 22450, dues retained = 17550
      const tx = prisma.depositTransaction.create.mock.calls[0][0].data;
      expect(tx.type).toBe('SETTLED');
      expect(toNumber(tx.amount)).toBe(22450);
      expect(toNumber(tx.duesCollected)).toBe(17550);
      expect(tx.reference).toBe('OUT-77');

      // Dues were netted against the deposit, so the record is PAID
      expect(prisma.commissionRecord.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'cr-1' }, data: expect.objectContaining({ status: 'PAID' }) }),
      );

      // One ledger entry: the PAYOUT, +22450, taking the balance from −22450 to 0
      expect(prisma.commissionLedgerEntry.create).toHaveBeenCalledTimes(1);
      const le = prisma.commissionLedgerEntry.create.mock.calls[0][0].data;
      expect(le.entryType).toBe('PAYOUT');
      expect(toNumber(le.amount)).toBe(22450);
      expect(toNumber(le.balanceBefore)).toBe(-22450);
      expect(toNumber(le.balanceAfter)).toBe(0);
      expect(le.commissionRecordId).toBe('cr-1');

      // Balance moves by increment, never overwritten with an absolute value
      const traderUpdate = prisma.traderProfile.update.mock.calls[0][0];
      expect(traderUpdate.data.commissionBalance).toEqual({ increment: 22450 });

      // Order moved to SETTLED
      expect(prisma.cabinOrder.update.mock.calls[0][0].data.depositStatus).toBe('SETTLED');
      // Post-tx hooks fired
      expect(commission.checkCreditLimit).toHaveBeenCalledWith(manufacturerId);
      expect(ledger.updateLedgerForPeriod).toHaveBeenCalled();
    });

    // Orders delivered before the payable entry existed have only ACCRUED +dues
    // on the ledger. They keep the original behaviour: collect the dues out of
    // the deposit with a −dues PAID entry.
    it('legacy order with no payable booked: collects dues from the deposit as before', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(baseOrder);
      prisma.commissionRecord.findFirst.mockResolvedValue(accruedRecord);
      prisma.commissionLedgerEntry.findFirst.mockImplementation(({ where }: any) =>
        Promise.resolve(where?.entryType === 'DEPOSIT_PAYABLE' ? null : { balanceAfter: 17550 }),
      );

      await service.settleDeposit(orderId, adminId, 'OUT-77');

      const le = prisma.commissionLedgerEntry.create.mock.calls[0][0].data;
      expect(le.entryType).toBe('PAID');
      expect(toNumber(le.amount)).toBe(-17550);
      expect(toNumber(le.balanceBefore)).toBe(17550);
      expect(toNumber(le.balanceAfter)).toBe(0);

      const traderUpdate = prisma.traderProfile.update.mock.calls[0][0];
      expect(traderUpdate.data.commissionBalance).toEqual({ decrement: 17550 });
    });

    it('throws when dues exceed the deposit (ACCRUED) — must settle via invoice instead', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({ ...baseOrder, depositAmount: 10000 });
      prisma.commissionRecord.findFirst.mockResolvedValue(accruedRecord); // margin 17550 > 10000
      await expect(service.settleDeposit(orderId, adminId, 'OUT-1')).rejects.toThrow(BadRequestException);
      expect(prisma.depositTransaction.create).not.toHaveBeenCalled();
    });

    it('throws when the commission was already INVOICED (avoid double-billing)', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(baseOrder);
      prisma.commissionRecord.findFirst.mockResolvedValue({ ...accruedRecord, status: 'INVOICED' });
      await expect(service.settleDeposit(orderId, adminId, 'OUT-1')).rejects.toThrow(BadRequestException);
    });

    it('PAID record: pays out the full deposit with zero dues and NO ledger entry', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(baseOrder);
      prisma.commissionRecord.findFirst.mockResolvedValue({ ...accruedRecord, status: 'PAID' });

      await service.settleDeposit(orderId, adminId, 'OUT-2');

      const tx = prisma.depositTransaction.create.mock.calls[0][0].data;
      expect(toNumber(tx.amount)).toBe(40000);
      expect(toNumber(tx.duesCollected)).toBe(0);
      expect(prisma.commissionLedgerEntry.create).not.toHaveBeenCalled();
      expect(prisma.commissionRecord.update).not.toHaveBeenCalled();
    });

    it('throws when no commission record exists (accrual failed)', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue(baseOrder);
      prisma.commissionRecord.findFirst.mockResolvedValue(null);
      await expect(service.settleDeposit(orderId, adminId, 'OUT-1')).rejects.toThrow(BadRequestException);
    });
  });

  // ───────────────────────── refund / forfeit (cancellation) ─────────────────────────
  describe('refundDeposit', () => {
    it('refunds the full deposit when cancelled before manufacturing (cancelledFromStatus PENDING)', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({
        ...baseOrder, status: 'CANCELLED', cancelledFromStatus: 'PENDING',
      });
      await service.refundDeposit(orderId, adminId, 'OUT-REF');
      const tx = prisma.depositTransaction.create.mock.calls[0][0].data;
      expect(tx.type).toBe('REFUNDED');
      expect(toNumber(tx.amount)).toBe(40000);
      expect(prisma.cabinOrder.update.mock.calls[0][0].data.depositStatus).toBe('REFUNDED');
      // no commission interaction on a never-delivered order
      expect(prisma.commissionLedgerEntry.create).not.toHaveBeenCalled();
    });

    it('words the refund notification in the order\'s own currency, not a hard-wired pound', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({
        ...baseOrder, currency: 'SAR', status: 'CANCELLED', cancelledFromStatus: 'PENDING',
      });
      await service.refundDeposit(orderId, adminId, 'OUT-REF');
      const note = prisma.notification.create.mock.calls[0][0].data;
      expect(note.message).toContain('SAR');
      expect(note.message).not.toContain('EGP');
      expect(JSON.stringify(note.metadata)).toContain('SAR');
      expect(JSON.stringify(note.metadata)).not.toContain('EGP');
    });

    it('refunds when the factory cancelled a job it had accepted (never forfeit to the canceller)', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({
        ...baseOrder, status: 'CANCELLED', cancelledFromStatus: 'CONFIRMED',
        cancelledBy: 'MANUFACTURER', cancellationOutcome: 'REFUND',
      });
      await service.refundDeposit(orderId, adminId, 'OUT-REF');
      expect(prisma.depositTransaction.create.mock.calls[0][0].data.type).toBe('REFUNDED');
    });

    it('refuses to refund when an admin cancelled with the customer at fault (FORFEIT)', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({
        ...baseOrder, status: 'CANCELLED', cancelledFromStatus: 'CONFIRMED',
        cancelledBy: 'ADMIN', cancellationOutcome: 'FORFEIT',
      });
      await expect(service.refundDeposit(orderId, adminId, 'OUT')).rejects.toThrow(BadRequestException);
    });

    it('refuses to refund when no confirmed funds are in escrow', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({
        ...baseOrder, status: 'CANCELLED', cancelledFromStatus: 'PENDING', depositStatus: 'PENDING',
      });
      await expect(service.refundDeposit(orderId, adminId, 'OUT')).rejects.toThrow(BadRequestException);
    });
  });

  describe('forfeitDeposit', () => {
    it('forfeits the full deposit to the manufacturer when an admin cancelled with outcome FORFEIT', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({
        ...baseOrder, status: 'CANCELLED', cancelledFromStatus: 'CONFIRMED',
        cancelledBy: 'ADMIN', cancellationOutcome: 'FORFEIT',
      });
      await service.forfeitDeposit(orderId, adminId, 'OUT-FF');
      const tx = prisma.depositTransaction.create.mock.calls[0][0].data;
      expect(tx.type).toBe('FORFEITED');
      expect(toNumber(tx.amount)).toBe(40000);
      expect(toNumber(tx.duesCollected)).toBe(0);
      expect(prisma.cabinOrder.update.mock.calls[0][0].data.depositStatus).toBe('FORFEITED');
      expect(prisma.commissionLedgerEntry.create).not.toHaveBeenCalled();
    });

    it('refuses to forfeit a factory-initiated cancellation, even after manufacturing started', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({
        ...baseOrder, status: 'CANCELLED', cancelledFromStatus: 'CONFIRMED',
        cancelledBy: 'MANUFACTURER', cancellationOutcome: 'REFUND',
      });
      await expect(service.forfeitDeposit(orderId, adminId, 'OUT')).rejects.toThrow(BadRequestException);
    });

    it('refuses to forfeit when the order was cancelled before manufacturing (PENDING)', async () => {
      prisma.cabinOrder.findUnique.mockResolvedValue({
        ...baseOrder, status: 'CANCELLED', cancelledFromStatus: 'PENDING',
      });
      await expect(service.forfeitDeposit(orderId, adminId, 'OUT')).rejects.toThrow(BadRequestException);
    });
  });

  // ───────────────────────── payment details ─────────────────────────
  describe('getPaymentDetails', () => {
    it('returns the normalised platform bank details from settings', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue({
        value: JSON.stringify({ bankName: 'CIB', accountName: 'Montra', accountNumber: '1', iban: 'EG123' }),
      });
      const out = await service.getPaymentDetails();
      expect(out).toEqual({
        bankName: 'CIB',
        accountName: 'Montra',
        accountNumber: '1',
        iban: 'EG123',
        instapay: '',
        instapayLink: '',
        notes: '',
        isConfigured: true,
      });
    });

    it('flags a half-filled account so the pay screen keeps its empty state', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue({
        value: JSON.stringify({ bankName: 'CIB' }),
      });
      expect((await service.getPaymentDetails())?.isConfigured).toBe(false);
    });

    it('returns null when unset', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue(null);
      expect(await service.getPaymentDetails()).toBeNull();
    });
  });
});
