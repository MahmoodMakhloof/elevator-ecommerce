import { withdrawalAmount, withdrawalKeys } from './wallet-withdrawal';
import { WalletWithdrawalService } from './wallet-withdrawal.service';

describe('withdrawalAmount', () => {
  const details = 'بنك مصر — IBAN EG38';
  it('defaults to the whole balance and never more than it', () => {
    expect(withdrawalAmount({ accountDetails: details }, 1250.5, 0)).toEqual({ ok: true, amount: 1250.5 });
    expect(withdrawalAmount({ accountDetails: details, amount: 300 }, 1250.5, 0)).toEqual({ ok: true, amount: 300 });
    expect(withdrawalAmount({ accountDetails: details, amount: 2000 }, 1250.5, 0)).toEqual({ ok: false, code: 'BALANCE' });
    expect(withdrawalAmount({ accountDetails: details }, 0, 0)).toEqual({ ok: false, code: 'BALANCE' });
  });
  it('one pending request at a time, and account details are required', () => {
    expect(withdrawalAmount({ accountDetails: details }, 100, 1)).toEqual({ ok: false, code: 'PENDING' });
    expect(withdrawalAmount({ accountDetails: ' ' }, 100, 0)).toEqual({ ok: false, code: 'DETAILS' });
  });
  it('keys the reserve and the release once per withdrawal', () => {
    expect(withdrawalKeys.reserve('w1')).toBe('withdrawal:w1:reserve');
    expect(withdrawalKeys.release('w1')).toBe('withdrawal:w1:release');
  });
});

describe('WalletWithdrawalService', () => {
  let prisma: any;
  let wallet: any;
  let svc: WalletWithdrawalService;
  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn().mockResolvedValue({ name: 'أحمد', locale: 'ar' }), findMany: jest.fn().mockResolvedValue([{ id: 'fin1' }]) },
      customerWallet: { findUnique: jest.fn().mockResolvedValue({ id: 'wal1', currency: 'EGP' }) },
      $queryRaw: jest.fn().mockResolvedValue([{ balance: 1000 }]),
      walletWithdrawal: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'wd1', ...data })),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      notification: { create: jest.fn().mockResolvedValue({ id: 'n1' }) },
      // Reward credits (invite, deal confirmation) are held back from cash-outs; none in these cases.
      walletTransaction: { aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null } }) },
      systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
    };
    prisma.$transaction = (fn: any) => fn(prisma);
    wallet = { applyEntryTx: jest.fn().mockResolvedValue({ transactionId: 't1', balanceAfter: 0, replayed: false }) };
    svc = new WalletWithdrawalService(prisma, wallet);
  });

  it('keeps invite and deal-confirmation rewards out of a withdrawal by default', async () => {
    prisma.walletTransaction.aggregate.mockResolvedValue({ _sum: { amount: 300 } });
    await svc.request('u1', { method: 'BANK', accountDetails: 'بنك مصر — IBAN EG38' });
    expect(prisma.walletTransaction.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ reason: { in: ['REFERRAL_REWARD', 'DEAL_CONFIRM_REWARD'] } }) }),
    );
    expect(prisma.walletWithdrawal.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ amount: 700 }) }));
  });

  it('reserves the amount under the wallet lock with a keyed debit and alerts finance', async () => {
    const w = await svc.request('u1', { method: 'INSTAPAY', accountDetails: '01012345678 أحمد' });
    expect(w.amount).toBe(1000);
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(wallet.applyEntryTx).toHaveBeenCalledWith(prisma, 'wal1', expect.objectContaining({ type: 'DEBIT', amount: 1000, idempotencyKey: 'withdrawal:wd1:reserve' }));
    expect(prisma.notification.create.mock.calls[0][0].data.userId).toBe('fin1');
  });

  it('holds invite credit back from a cash-out while referral.withdrawable is off', async () => {
    prisma.walletTransaction.aggregate.mockResolvedValue({ _sum: { amount: 300 } });
    const w = await svc.request('u1', { method: 'INSTAPAY', accountDetails: '01012345678 أحمد' });
    expect(w.amount).toBe(700);
  });

  it('refuses a second request while one is pending (409)', async () => {
    prisma.walletWithdrawal.count.mockResolvedValue(1);
    await expect(svc.request('u1', { method: 'INSTAPAY', accountDetails: '01012345678' })).rejects.toMatchObject({ response: expect.objectContaining({ code: 'WITHDRAWAL_PENDING' }) });
    expect(wallet.applyEntryTx).not.toHaveBeenCalled();
  });

  it('approve records the reference; a retry is idempotent', async () => {
    prisma.walletWithdrawal.findUnique.mockResolvedValue({ id: 'wd1', userId: 'u1', amount: 1000, currency: 'EGP', status: 'PAID' });
    await svc.approve('wd1', 'fin1', 'FT123');
    expect(prisma.walletWithdrawal.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'wd1', status: 'PENDING' }, data: expect.objectContaining({ status: 'PAID', reference: 'FT123' }) }));
    prisma.walletWithdrawal.updateMany.mockResolvedValue({ count: 0 });
    await expect(svc.approve('wd1', 'fin1', 'FT123')).resolves.toMatchObject({ status: 'PAID' });
    expect(wallet.applyEntryTx).not.toHaveBeenCalled();
  });

  it('reject credits the reserve back exactly once', async () => {
    prisma.walletWithdrawal.findUnique.mockResolvedValue({ id: 'wd1', walletId: 'wal1', userId: 'u1', amount: 1000, currency: 'EGP', status: 'REJECTED' });
    await svc.reject('wd1', 'fin1', 'بيانات ناقصة');
    expect(wallet.applyEntryTx).toHaveBeenCalledWith(prisma, 'wal1', expect.objectContaining({ type: 'CREDIT', amount: 1000, idempotencyKey: 'withdrawal:wd1:release' }));
    prisma.walletWithdrawal.updateMany.mockResolvedValue({ count: 0 });
    await svc.reject('wd1', 'fin1', 'بيانات ناقصة');
    expect(wallet.applyEntryTx).toHaveBeenCalledTimes(1);
  });
});
