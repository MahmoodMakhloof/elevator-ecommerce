import { CabinCommerceService } from './cabin-commerce.service';
import { WalletService } from '../wallet/wallet.service';

function setup(order: Record<string, any>, balance = 0) {
  const state: any = {
    balance,
    order: { id: 'c1', userId: 'u1', orderNumber: 'CAB-1', status: 'PENDING', depositStatus: 'PENDING', depositAmount: 6000, walletPaidAmount: 0, currency: 'EGP', depositReceiptUrl: null, customerConfirmedAt: null, disputeOpenedAt: null, ...order },
    entries: [] as any[],
    movements: [] as any[],
  };
  const tx: any = {
    $queryRaw: jest.fn(async (q: any) => (q && q.values ? [{ balance: state.balance }] : [])),
    cabinOrder: {
      findUnique: jest.fn(async () => ({ ...state.order })),
      update: jest.fn(async ({ data }: any) => {
        if (data.walletPaidAmount?.increment) state.order.walletPaidAmount += data.walletPaidAmount.increment;
        const { walletPaidAmount, ...rest } = data;
        Object.assign(state.order, rest);
        return state.order;
      }),
      updateMany: jest.fn(async ({ data }: any) => { Object.assign(state.order, data); return { count: 1 }; }),
    },
    depositTransaction: { create: jest.fn(async ({ data }: any) => state.movements.push(data)) },
    customerWallet: {
      upsert: jest.fn(async () => ({ id: 'w1', currency: 'EGP' })),
      update: jest.fn(async ({ data }: any) => { state.balance = data.balance; }),
    },
    walletTransaction: {
      findUnique: jest.fn(async ({ where }: any) => state.entries.find((e: any) => e.idempotencyKey === where.idempotencyKey) ?? null),
      create: jest.fn(async ({ data }: any) => { const e = { id: `t${state.entries.length + 1}`, ...data }; state.entries.push(e); return e; }),
    },
  };
  const prisma: any = {
    ...tx,
    $transaction: jest.fn(async (fn: any) => fn(tx)),
    systemSetting: { findUnique: jest.fn(async () => null) },
    activityLog: { create: jest.fn(async () => ({})) },
    notification: { create: jest.fn(async (a: any) => ({ id: 'n', ...a.data })) },
  };
  const wallet = new WalletService(prisma);
  const escrow: any = { startChainAfterFunding: jest.fn(async () => undefined), releaseToPayables: jest.fn(async () => ({ payout: 1, dues: 0 })) };
  const commission: any = { accrueCabinOrderCommission: jest.fn(async () => undefined) };
  const service = new CabinCommerceService(prisma, wallet, escrow, {} as any, commission);
  return { service, state, escrow, commission };
}

describe('CabinCommerceService wallet deposit', () => {
  it('partial wallet payment keeps the deposit pending for the transfer', async () => {
    const { service, state, escrow } = setup({}, 2000);
    const r = await service.payDepositFromWallet('u1', 'c1');
    expect(r).toMatchObject({ walletDebited: 2000, walletPaid: 2000, transferDue: 4000, depositConfirmed: false });
    expect(state.order.depositStatus).toBe('PENDING');
    expect(state.entries[0]).toMatchObject({ type: 'DEBIT', reference: 'cabin:CAB-1', idempotencyKey: 'cabin-wallet-pay:c1:0.00' });
    expect(escrow.startChainAfterFunding).not.toHaveBeenCalled();
  });

  it('full cover confirms the escrow (RECEIVED movement) and starts the factory chain', async () => {
    const { service, state, escrow } = setup({ walletPaidAmount: 2000 }, 9000);
    const r = await service.payDepositFromWallet('u1', 'c1');
    expect(r.depositConfirmed).toBe(true);
    expect(state.order).toMatchObject({ depositStatus: 'CONFIRMED', depositConfirmedBy: 'WALLET', walletPaidAmount: 6000 });
    expect(state.movements[0]).toMatchObject({ type: 'RECEIVED', amount: 6000 });
    expect(escrow.startChainAfterFunding).toHaveBeenCalledWith('c1');
  });

  it('wallet part refunds: on an unconfirmed cancel yes, before the admin decides on a confirmed one no', async () => {
    const pending = setup({ status: 'CANCELLED', walletPaidAmount: 2000 }, 0);
    expect(await pending.service.refundWalletPart('c1', 'admin')).toBe(2000);
    expect(await pending.service.refundWalletPart('c1', 'admin')).toBe(0); // idempotent
    expect(pending.state.balance).toBe(2000);
    const confirmed = setup({ status: 'CANCELLED', depositStatus: 'CONFIRMED', walletPaidAmount: 2000 }, 0);
    expect(await confirmed.service.refundWalletPart('c1', 'admin')).toBe(0);
    const forfeited = setup({ status: 'CANCELLED', depositStatus: 'FORFEITED', walletPaidAmount: 2000 }, 0);
    expect(await forfeited.service.refundWalletPart('c1', 'admin')).toBe(0);
  });

  it('refuses a wallet payment while a transfer receipt waits for review (no double collection)', async () => {
    const { service, state } = setup({ depositStatus: 'RECEIPT_SUBMITTED' }, 9000);
    await expect(service.payDepositFromWallet('u1', 'c1')).rejects.toThrow();
    expect(state.balance).toBe(9000);
  });
});

describe('CabinCommerceService delivery confirmation', () => {
  it('a shipped cabin becomes DELIVERED on «استلمت الكابينة» and accrues commission', async () => {
    const { service, state, commission } = setup({ status: 'SHIPPED', depositStatus: 'CONFIRMED' });
    const r = await service.confirmReceived('u1', 'c1');
    expect(state.order.status).toBe('DELIVERED');
    expect(state.order.customerConfirmedAt).toBeInstanceOf(Date);
    expect(commission.accrueCabinOrderCommission).toHaveBeenCalledWith('c1');
    expect(r.disputeWindowDays).toBe(3);
  });

  it('cannot confirm before shipping; a dispute needs a reason', async () => {
    await expect(setup({ status: 'CONFIRMED' }).service.confirmReceived('u1', 'c1')).rejects.toThrow();
    await expect(setup({ status: 'DELIVERED' }).service.openDispute('u1', 'c1', 'no')).rejects.toThrow();
  });

  it('tells the factory when the customer confirms receipt', async () => {
    const { service } = setup({ status: 'SHIPPED', depositStatus: 'CONFIRMED', manufacturerId: 'f1' });
    await service.confirmReceived('u1', 'c1');
    const prisma: any = (service as any).prisma;
    const factoryNotice = prisma.notification.create.mock.calls.find((c: any[]) => c[0].data.traderId === 'f1');
    expect(factoryNotice).toBeTruthy();
  });

  it('KEEP leaves the dispute open (no auto-release); RELEASE clears it and releases', async () => {
    const kept = setup({ status: 'DELIVERED', depositStatus: 'CONFIRMED', customerConfirmedAt: new Date(), disputeOpenedAt: new Date() });
    await kept.service.resolveDispute('c1', 'admin', 'KEEP');
    expect(kept.state.order.disputeOpenedAt).toBeInstanceOf(Date);
    expect(kept.escrow.releaseToPayables).not.toHaveBeenCalled();

    const released = setup({ status: 'DELIVERED', depositStatus: 'CONFIRMED', customerConfirmedAt: new Date(), disputeOpenedAt: new Date() });
    await released.service.resolveDispute('c1', 'admin', 'RELEASE');
    expect(released.state.order.disputeOpenedAt).toBeNull();
    expect(released.escrow.releaseToPayables).toHaveBeenCalledWith('c1', 'admin');
  });
});
