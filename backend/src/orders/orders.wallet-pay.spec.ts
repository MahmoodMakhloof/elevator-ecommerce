import { OrdersService } from './orders.service';
import { WalletService } from '../wallet/wallet.service';
import { DepositStatus } from '@prisma/client';

// No-op with the real client; fills the enum in lightweight test stubs.
for (const k of ['PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'REFUNDED', 'WAIVED']) (DepositStatus as any)[k] ??= k;

/**
 * Wallet pays orders (order-wallet.ts): partial + full cover after checkout,
 * idempotent ledger entries, release on full cover, refund on cancel.
 */
function setup(opts: { balance: number; order: Record<string, any>; flag?: string }) {
  const state = {
    balance: opts.balance,
    order: { id: 'o1', userId: 'u1', orderNumber: 'ORD-1', status: 'PENDING', depositStatus: 'PENDING', depositAmount: 1000, depositPercent: 1, walletPaidAmount: 0, ...opts.order } as Record<string, any>,
    entries: [] as any[],
  };
  const tx: any = {
    $queryRaw: jest.fn(async (q: any) => (q && q.values ? [{ balance: state.balance }] : [])),
    order: {
      findUnique: jest.fn(async () => ({ ...state.order })),
      update: jest.fn(async ({ data }: any) => {
        if (data.walletPaidAmount?.increment) state.order.walletPaidAmount += data.walletPaidAmount.increment;
        const { walletPaidAmount, ...rest } = data;
        Object.assign(state.order, rest);
        return state.order;
      }),
    },
    customerWallet: {
      upsert: jest.fn(async () => ({ id: 'w1', currency: 'EGP' })),
      update: jest.fn(async ({ data }: any) => { state.balance = data.balance; }),
    },
    walletTransaction: {
      findUnique: jest.fn(async ({ where }: any) => state.entries.find((e) => e.idempotencyKey === where.idempotencyKey) ?? null),
      create: jest.fn(async ({ data }: any) => { const e = { id: `t${state.entries.length + 1}`, ...data }; state.entries.push(e); return e; }),
    },
  };
  const prisma: any = {
    ...tx,
    $transaction: jest.fn(async (fn: any) => fn(tx)),
    systemSetting: { findUnique: jest.fn(async () => (opts.flag ? { value: opts.flag } : null)) },
    activityLog: { create: jest.fn(async () => ({})) },
    notification: { create: jest.fn(async (a: any) => ({ id: 'n', ...a.data })) },
  };
  const wallet = new WalletService(prisma);
  const subOrders: any = { createSubOrdersForOrder: jest.fn(async () => ({ status: 'ASSIGNED', assigned: 1, awaitingAssignment: 0 })) };
  const notifications: any = { create: jest.fn(async () => ({})) };
  const activity: any = { logOrderStatusChanged: jest.fn(async () => ({})) };
  const invoices: any = { createInvoiceForOrder: jest.fn(async () => ({})), updateInvoiceStatusByOrder: jest.fn(async () => ({})) };
  const service = new OrdersService(prisma, notifications, activity, {} as any, {} as any, subOrders, {} as any, invoices, {} as any, wallet, {} as any);
  (service as any).logOrderEvent = jest.fn(async () => undefined);
  return { service, state, subOrders, invoices };
}

describe('OrdersService.payOrderFromWallet', () => {
  it('partial: debits what the wallet has, the rest stays a transfer, nothing released', async () => {
    const { service, state, subOrders } = setup({ balance: 300, order: {} });
    const r = await service.payOrderFromWallet('u1', 'o1');
    expect(r).toMatchObject({ walletDebited: 300, walletPaid: 300, transferDue: 700, paidInFull: false });
    expect(state.balance).toBe(0);
    expect(state.order.depositStatus).toBe('PENDING');
    expect(state.entries[0]).toMatchObject({ type: 'DEBIT', reason: 'ADJUSTMENT', amount: 300, reference: 'order:ORD-1', idempotencyKey: 'order-wallet-pay:o1:0.00' });
    expect(subOrders.createSubOrdersForOrder).not.toHaveBeenCalled();
  });

  it('full cover: confirms the hold (PAID for a FULL hold) and releases fulfillment', async () => {
    const { service, state, invoices } = setup({ balance: 5000, order: { walletPaidAmount: 300 } });
    const r = await service.payOrderFromWallet('u1', 'o1');
    expect(r).toMatchObject({ walletDebited: 700, walletPaid: 1000, transferDue: 0, paidInFull: true });
    expect(state.order).toMatchObject({ depositStatus: 'CONFIRMED', status: 'CONFIRMED', paymentStatus: 'PAID', depositConfirmedBy: 'WALLET' });
    expect(state.entries[0].idempotencyKey).toBe('order-wallet-pay:o1:300.00');
    expect(invoices.updateInvoiceStatusByOrder).toHaveBeenCalledWith('o1');
  });

  it('a deposit hold covered by the wallet is confirmed but not PAID (balance cash on delivery)', async () => {
    const { service, state, subOrders } = setup({ balance: 5000, order: { depositAmount: 200, depositPercent: 0.2 } });
    await service.payOrderFromWallet('u1', 'o1');
    expect(state.order.depositStatus).toBe('CONFIRMED');
    expect(state.order.paymentStatus).toBe(undefined);
    expect(subOrders.createSubOrdersForOrder).toHaveBeenCalledWith('o1');
  });

  it('refuses an empty wallet, a confirmed hold, another customer and a switched-off flag', async () => {
    await expect(setup({ balance: 0, order: {} }).service.payOrderFromWallet('u1', 'o1')).rejects.toThrow();
    await expect(setup({ balance: 900, order: { depositStatus: 'CONFIRMED' } }).service.payOrderFromWallet('u1', 'o1')).rejects.toThrow();
    // A transfer receipt already waits for review: paying again would collect twice.
    await expect(setup({ balance: 900, order: { depositStatus: 'RECEIPT_SUBMITTED' } }).service.payOrderFromWallet('u1', 'o1')).rejects.toThrow();
    await expect(setup({ balance: 900, order: {} }).service.payOrderFromWallet('someone-else', 'o1')).rejects.toThrow('Order not found');
    await expect(setup({ balance: 900, order: {}, flag: 'false' }).service.payOrderFromWallet('u1', 'o1')).rejects.toThrow();
  });

  it('a replayed debit key moves no money twice', async () => {
    const { service, state } = setup({ balance: 300, order: {} });
    state.entries.push({ id: 'old', walletId: 'w1', type: 'DEBIT', reason: 'ADJUSTMENT', amount: 300, balanceAfter: 0, reference: 'order:ORD-1', description: 'دفع من المحفظة للطلب ORD-1', topupId: null, createdById: 'u1', idempotencyKey: 'order-wallet-pay:o1:0.00' });
    await expect(service.payOrderFromWallet('u1', 'o1')).rejects.toThrow();
    expect(state.balance).toBe(300);
    expect(state.order.walletPaidAmount).toBe(0);
  });
});
