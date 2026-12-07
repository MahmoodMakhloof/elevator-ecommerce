import { CabinAssignmentService } from './cabin-assignment.service';
import { CabinPaymentExpiryService } from './cabin-payment-expiry.service';

describe('cabin customer cancel + unpaid expiry', () => {
  let prisma: any;
  let wallet: any;
  let svc: CabinAssignmentService;
  const row = (extra: object = {}) => ({
    id: 'c1', userId: 'u1', orderNumber: 'CAB-1', status: 'PENDING', depositStatus: 'PENDING', manufacturerId: null,
    assignmentState: 'NOT_STARTED', depositAmount: 40000, walletPaidAmount: 10000, walletRefundedAt: null, walletRefundPending: false, currency: 'EGP',
    ...extra,
  });

  beforeEach(() => {
    let current: any = row();
    prisma = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      cabinOrder: {
        findUnique: jest.fn().mockImplementation(() => Promise.resolve(current)),
        update: jest.fn().mockImplementation(({ data }: any) => { current = { ...current, ...data }; return Promise.resolve(current); }),
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      cabinOrderAssignment: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      notification: { create: jest.fn().mockResolvedValue({ id: 'n1' }) },
      systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
      setRow: (r: any) => { current = r; },
    };
    prisma.$transaction = (fn: any) => fn(prisma);
    wallet = { credit: jest.fn(), creditTx: jest.fn(), logRefund: jest.fn() };
    svc = new CabinAssignmentService(prisma, undefined);
  });

  it('cancels an unpaid order and gives the wallet part back (pending without a ledger)', async () => {
    const out = await svc.cancelBeforeAcceptance('c1', { userId: 'u1', by: 'CUSTOMER', reason: 'غيّرت رأيي' });
    expect(out.status).toBe('CANCELLED');
    expect(out.cancelledBy).toBe('CUSTOMER');
    expect(out.cancellationOutcome).toBe('REFUND');
    // No ledger in this unit: the wallet part is parked for the retry cron, never lost.
    expect(prisma.cabinOrder.update).toHaveBeenCalledWith(expect.objectContaining({ data: { walletRefundPending: true } }));
    expect(prisma.notification.create).not.toHaveBeenCalled();
  });

  it('flags a confirmed transfer deposit for finance', async () => {
    prisma.setRow(row({ depositStatus: 'CONFIRMED', assignmentState: 'OFFERING' }));
    const out = await svc.cancelBeforeAcceptance('c1', { userId: 'u1', by: 'CUSTOMER' });
    expect(out.financeRefundDueAt).toBeInstanceOf(Date);
    expect(prisma.notification.create.mock.calls[0][0].data.metadata.kind).toBe('CABIN_REFUND_DUE');
  });

  it('refuses once a factory accepted, and for someone else\'s order', async () => {
    prisma.setRow(row({ manufacturerId: 'f1', assignmentState: 'ASSIGNED' }));
    await expect(svc.cancelBeforeAcceptance('c1', { userId: 'u1', by: 'CUSTOMER' })).rejects.toMatchObject({ response: expect.objectContaining({ code: 'CABIN_ALREADY_ACCEPTED' }) });
    prisma.setRow(row());
    await expect(svc.cancelBeforeAcceptance('c1', { userId: 'u2', by: 'CUSTOMER' })).rejects.toThrow('Cabin order not found');
  });

  it('expires unpaid orders after the window and reminds before it', async () => {
    const now = new Date('2026-12-07T12:00:00Z');
    const assignment = { cancelBeforeAcceptance: jest.fn().mockResolvedValue({}) };
    const expiry = new CabinPaymentExpiryService(prisma, { withLock: (_n: string, _t: number, fn: any) => fn() } as any, assignment as any);
    prisma.cabinOrder.findMany
      .mockResolvedValueOnce([{ ...row(), createdAt: new Date(now.getTime() - 50 * 3_600_000), paymentReminder24At: null, paymentReminder3At: null }])
      .mockResolvedValueOnce([{ id: 'c2', orderNumber: 'CAB-2', userId: 'u2' }]);

    const res = await expiry.runOnce(now);

    expect(res).toEqual({ reminded: 1, expired: 1 });
    expect(assignment.cancelBeforeAcceptance).toHaveBeenCalledWith('c2', expect.objectContaining({ by: 'SYSTEM', expectDepositStatus: 'PENDING' }));
    const reminder = prisma.notification.create.mock.calls[0][0].data;
    expect(reminder.title).toBe('تذكير: ادفع عربون طلب الكابينة');
    expect(reminder.message).toContain('30,000');
    expect(reminder.metadata.whatsappFallback.template).toBe('montra_payment_due');
    expect(prisma.notification.create.mock.calls[1][0].data.message).toContain('إذا حوّلت المبلغ، ارفع الإيصال من صفحة الطلب أو تواصل مع الدعم');
  });
});
