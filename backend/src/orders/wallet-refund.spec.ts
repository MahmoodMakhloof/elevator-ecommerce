import {
  cabinRefundSplit,
  cabinWalletRefundDue,
  orderRefundDue,
  refundCabinWalletPartTx,
  refundOrderHeldMoneyTx,
} from './wallet-refund';
import { clientIdempotencyKey, clientPayKey, subscriptionKeyReplay } from './order-wallet';
import { amountDueOnDelivery } from './order-payment.util';
import { computeSupplierView } from '../sub-orders/supplier-view.util';

/** A tiny in-memory ledger with the real key semantics: one entry per key. */
function fakeDb(row: Record<string, any>, table: 'cabinOrder' | 'order') {
  const entries = new Map<string, any>();
  let failNext = false;
  const db: any = {
    $queryRaw: jest.fn(async () => []),
    customerWallet: { upsert: jest.fn(async () => ({ id: 'w-1' })) },
    [table]: {
      findUnique: jest.fn(async () => ({ ...row })),
      update: jest.fn(async (a: any) => Object.assign(row, a.data)),
    },
  };
  const ledger = {
    applyEntryTx: jest.fn(async (_tx: any, _w: string, p: any) => {
      if (failNext) {
        failNext = false;
        throw new Error('db down');
      }
      const prior = entries.get(p.idempotencyKey);
      if (prior) {
        if (prior.amount !== p.amount || prior.createdById !== p.createdById) throw new Error('409 key reused');
        return { transactionId: prior.id, balanceAfter: 0, replayed: true };
      }
      entries.set(p.idempotencyKey, { ...p, id: `wtx-${entries.size + 1}` });
      return { transactionId: `wtx-${entries.size}`, balanceAfter: p.amount, replayed: false };
    }),
  };
  return { db, ledger, entries, row, failOnce: () => (failNext = true) };
}

describe('cabinWalletRefundDue', () => {
  const base = { status: 'CANCELLED', walletPaidAmount: 300, walletRefundedAt: null };
  it.each(['PENDING', 'RECEIPT_SUBMITTED', 'REFUNDED'])('cancelled with deposit %s → the wallet part', (depositStatus) => {
    expect(cabinWalletRefundDue({ ...base, depositStatus })).toBe(300);
  });
  it.each(['CONFIRMED', 'FORFEITED', 'SETTLED', 'NOT_REQUIRED'])('cancelled with deposit %s → nothing', (depositStatus) => {
    expect(cabinWalletRefundDue({ ...base, depositStatus })).toBe(0);
  });
  it('WAIVED (any status) → the wallet part; never twice', () => {
    expect(cabinWalletRefundDue({ ...base, status: 'CONFIRMED', depositStatus: 'WAIVED' })).toBe(300);
    expect(cabinWalletRefundDue({ ...base, depositStatus: 'PENDING', walletRefundedAt: new Date() })).toBe(0);
  });
  it('a live order is never refunded', () => {
    expect(cabinWalletRefundDue({ ...base, status: 'PROCESSING', depositStatus: 'PENDING' })).toBe(0);
  });
});

describe('refundCabinWalletPartTx — every cancel path, exactly once', () => {
  const order = () => ({ id: 'c-1', userId: 'u-1', orderNumber: 'CAB-1', status: 'CANCELLED', depositStatus: 'PENDING', walletPaidAmount: 250, walletRefundedAt: null, walletRefundPending: false });

  it('factory cancel, then admin cancel retry, then cron: one credit of the wallet part', async () => {
    const f = fakeDb(order(), 'cabinOrder');
    const a = await refundCabinWalletPartTx(f.db, f.ledger, 'c-1');
    expect(a.amount).toBe(250);
    expect(f.ledger.applyEntryTx.mock.calls[0][2]).toEqual(
      expect.objectContaining({ type: 'CREDIT', reason: 'REFUND', amount: 250, idempotencyKey: 'cabin-wallet-refund:c-1', createdById: 'SYSTEM' }),
    );
    expect(f.row.walletRefundedAt).toBeInstanceOf(Date);
    // Anyone again: nothing more moves.
    expect((await refundCabinWalletPartTx(f.db, f.ledger, 'c-1')).amount).toBe(0);
    expect((await refundCabinWalletPartTx(f.db, f.ledger, 'c-1')).amount).toBe(0);
    expect(f.entries.size).toBe(1);
  });

  it('even when the done-marker is lost, the per-order key replays (no second credit)', async () => {
    const f = fakeDb(order(), 'cabinOrder');
    await refundCabinWalletPartTx(f.db, f.ledger, 'c-1');
    f.row.walletRefundedAt = null; // e.g. a legacy row
    const again = await refundCabinWalletPartTx(f.db, f.ledger, 'c-1');
    expect(again.amount).toBe(0);
    expect(again.replayed).toBe(true);
    expect(f.entries.size).toBe(1);
  });

  it('without the ledger the order is marked pending (durable), and the retry finishes it', async () => {
    const f = fakeDb(order(), 'cabinOrder');
    const first = await refundCabinWalletPartTx(f.db, null, 'c-1');
    expect(first).toEqual({ amount: 0, pending: true });
    expect(f.row.walletRefundPending).toBe(true);
    const retry = await refundCabinWalletPartTx(f.db, f.ledger, 'c-1');
    expect(retry.amount).toBe(250);
    expect(f.row.walletRefundPending).toBe(false);
  });

  it('a failed credit throws (so the cancelling transaction rolls back)', async () => {
    const f = fakeDb(order(), 'cabinOrder');
    f.failOnce();
    await expect(refundCabinWalletPartTx(f.db, f.ledger, 'c-1')).rejects.toThrow('db down');
    expect(f.row.walletRefundedAt).toBeNull();
  });

  it('a CONFIRMED deposit waits for refund-deposit; nothing pending is left behind', async () => {
    const f = fakeDb({ ...order(), depositStatus: 'CONFIRMED', walletRefundPending: true }, 'cabinOrder');
    expect((await refundCabinWalletPartTx(f.db, f.ledger, 'c-1')).amount).toBe(0);
    expect(f.ledger.applyEntryTx).not.toHaveBeenCalled();
    expect(f.row.walletRefundPending).toBe(false);
  });
});

describe('cabinRefundSplit (admin refund-deposit answer)', () => {
  it('finance transfers only the transfer part', () => {
    expect(cabinRefundSplit({ depositAmount: 1000, walletPaidAmount: 400, walletRefundedAt: new Date() })).toEqual({
      walletRefunded: 400,
      transferRefundDue: 600,
      walletRefundPending: false,
    });
    expect(cabinRefundSplit({ depositAmount: 1000, walletPaidAmount: 0 })).toEqual({ walletRefunded: 0, transferRefundDue: 1000, walletRefundPending: false });
    expect(cabinRefundSplit({ depositAmount: 1000, walletPaidAmount: 400 }).walletRefundPending).toBe(true);
  });
});

describe('orderRefundDue / refundOrderHeldMoneyTx (store orders)', () => {
  it('decides what is owed back', () => {
    expect(orderRefundDue({ status: 'CANCELLED', depositStatus: 'CONFIRMED', depositAmount: 500, walletPaidAmount: 200 })).toEqual({ kind: 'DEPOSIT', amount: 500 });
    expect(orderRefundDue({ status: 'CANCELLED', depositStatus: 'PENDING', depositAmount: 500, walletPaidAmount: 200 })).toEqual({ kind: 'WALLET_PART', amount: 200 });
    expect(orderRefundDue({ status: 'CANCELLED', depositStatus: 'WAIVED', depositAmount: 500, walletPaidAmount: 200 })).toEqual({ kind: 'WALLET_PART', amount: 200 });
    expect(orderRefundDue({ status: 'CANCELLED', depositStatus: 'PENDING', depositAmount: 500, walletPaidAmount: 0 })).toBeNull();
    expect(orderRefundDue({ status: 'CANCELLED', depositStatus: 'REFUNDED', depositAmount: 500, walletPaidAmount: 200 })).toBeNull();
    expect(orderRefundDue({ status: 'CONFIRMED', depositStatus: 'CONFIRMED', depositAmount: 500 })).toBeNull();
  });

  it('roll-up cancel (pending flag) is finished by the retry exactly once, hold → REFUNDED', async () => {
    const f = fakeDb({ id: 'o-1', userId: 'u-1', orderNumber: 'ORD-1', status: 'CANCELLED', depositStatus: 'CONFIRMED', depositAmount: 500, depositPercent: 1, walletPaidAmount: 200, walletRefundPending: true, walletRefundedAt: null }, 'order');
    const r = await refundOrderHeldMoneyTx(f.db, f.ledger, 'o-1');
    expect(r).toEqual(expect.objectContaining({ kind: 'DEPOSIT', amount: 500 }));
    expect(f.row).toEqual(expect.objectContaining({ depositStatus: 'REFUNDED', paymentStatus: 'REFUNDED', walletRefundPending: false }));
    expect((await refundOrderHeldMoneyTx(f.db, f.ledger, 'o-1')).amount).toBe(0);
    expect(f.entries.size).toBe(1);
  });
});

describe('waived hold with a wallet part: deducted from the cash at the door', () => {
  const order = { paymentMethod: 'BANK_TRANSFER', depositPercent: 1, depositStatus: 'WAIVED', depositAmount: 1000, walletPaidAmount: 300, paymentStatus: 'PENDING', total: 1000 };
  it('amountDueOnDelivery = total − wallet part', () => {
    expect(Number(amountDueOnDelivery(order).toString())).toBe(700);
    expect(Number(amountDueOnDelivery({ ...order, walletPaidAmount: 0 }).toString())).toBe(1000);
  });
  it('the supplier/courier view shows it as already paid', () => {
    const v = computeSupplierView({ subOrder: { total: 1000, shippingCost: 0, internalPrice: 800, deliveryFee: 50 }, order });
    expect(v.amountToCollectFromCustomer).toBe(750); // 700 + the courier's shipping fee
    expect(v.depositHeldByPlatform).toBe(300);
  });
});

describe('client idempotency keys', () => {
  it('accepts body or header (body wins); malformed → null; none → undefined', () => {
    expect(clientIdempotencyKey('abc-12345', 'zzz-99999')).toBe('abc-12345');
    expect(clientIdempotencyKey(undefined, 'hdr-12345')).toBe('hdr-12345');
    expect(clientIdempotencyKey(undefined, undefined)).toBeUndefined();
    expect(clientIdempotencyKey('short')).toBeNull();
    expect(clientIdempotencyKey('has space 123')).toBeNull();
  });
  it('one ledger key per order and client key', () => {
    expect(clientPayKey('order', 'o-1', 'k-123456')).toBe('order-wallet-pay:o-1:c:k-123456');
  });
  it('subscription replays within 10 minutes, refuses reuse after', () => {
    const now = new Date('2026-12-01T10:00:00Z');
    expect(subscriptionKeyReplay(new Date('2026-12-01T09:55:00Z'), now)).toBe('REPLAY');
    expect(subscriptionKeyReplay(new Date('2026-12-01T09:40:00Z'), now)).toBe('REUSED');
  });
});
