import { Prisma } from '@prisma/client';
import { WalletService } from '../wallet/wallet.service';
import { TenderPaymentsService } from './tender-payments.service';

// Test stand-ins for Prisma helpers the fake transaction does not need to interpret.
(Prisma as any).sql ??= (strings: TemplateStringsArray, ...values: unknown[]) => ({ strings, values });

/** A tiny in-memory store with the Prisma calls these code paths use. */
function makeDb(opts: { balance?: number; walletCurrency?: string } = {}) {
  const wallets = [{ id: 'w1', userId: 'u1', balance: opts.balance ?? 1000, currency: opts.walletCurrency ?? 'EGP' }];
  const txs: any[] = [];
  const payments: any[] = [];
  const db: any = {
    $queryRaw: jest.fn(async (q: any) => {
      const text = (q?.strings ?? []).join('?');
      if (text.includes('customer_wallets')) return [{ balance: wallets.find((w) => w.id === q.values[0])?.balance ?? 0 }];
      return [];
    }),
    customerWallet: {
      upsert: jest.fn(async ({ where }: any) => {
        let w = wallets.find((x) => x.userId === where.userId);
        if (!w) {
          w = { id: `w${wallets.length + 1}`, userId: where.userId, balance: 0, currency: 'EGP' };
          wallets.push(w);
        }
        return w;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const w = wallets.find((x) => x.id === where.id)!;
        w.balance = Number(data.balance);
        return w;
      }),
    },
    walletTransaction: {
      findUnique: jest.fn(async ({ where }: any) => txs.find((t) => t.idempotencyKey === where.idempotencyKey) ?? null),
      create: jest.fn(async ({ data }: any) => {
        if (data.idempotencyKey && txs.some((t) => t.idempotencyKey === data.idempotencyKey)) {
          throw new (Prisma as any).PrismaClientKnownRequestError('dup', { code: 'P2002' });
        }
        const row = { id: `tx${txs.length + 1}`, ...data };
        txs.push(row);
        return row;
      }),
    },
    tenderPayment: {
      findUnique: jest.fn(async ({ where }: any) => payments.find((p) => p.id === where.id) ?? null),
      update: jest.fn(async ({ where, data }: any) => Object.assign(payments.find((p) => p.id === where.id), data)),
    },
  };
  return { db, wallets, txs, payments };
}

function service(db: any) {
  const wallet = new WalletService(db);
  return { svc: new TenderPaymentsService(db, wallet, {} as any), wallet };
}

const confirmed = (over: Record<string, unknown> = {}) => ({
  id: 'p1', tenderId: 't1', payerId: 'u1', purpose: 'CREATION', method: 'WALLET', amount: 300, currency: 'EGP',
  status: 'CONFIRMED', referenceCode: 'TNC-1', ...over,
});

describe('TenderPaymentsService — wallet fees', () => {
  it('debits the fee once, keyed by the payment id', async () => {
    const { db, wallets, txs } = makeDb({ balance: 1000 });
    const { svc } = service(db);
    const audit = await svc.debitWalletTx(db, { userId: 'u1', currency: 'EGP', amount: 300, paymentId: 'p1', tenderId: 't1', description: 'fee' });
    expect(wallets[0].balance).toBe(700);
    expect(txs).toHaveLength(1);
    expect(txs[0]).toMatchObject({ type: 'DEBIT', idempotencyKey: 'tender-fee:p1', reference: 'tender:t1' });
    expect(audit).toMatchObject({ type: 'DEBIT', amount: 300, balanceAfter: 700 });
    // Same payment again (a retry): the ledger replays, no second debit.
    await svc.debitWalletTx(db, { userId: 'u1', currency: 'EGP', amount: 300, paymentId: 'p1', tenderId: 't1', description: 'fee' });
    expect(wallets[0].balance).toBe(700);
    expect(txs).toHaveLength(1);
  });

  it('refuses an overdraft', async () => {
    const { db, wallets, txs } = makeDb({ balance: 100 });
    const { svc } = service(db);
    await expect(
      svc.debitWalletTx(db, { userId: 'u1', currency: 'EGP', amount: 300, paymentId: 'p1', tenderId: 't1', description: 'fee' }),
    ).rejects.toMatchObject({ response: { code: 'INSUFFICIENT_BALANCE' } });
    expect(wallets[0].balance).toBe(100);
    expect(txs).toHaveLength(0);
  });

  it('refuses a fee in another currency than the wallet', async () => {
    const { db } = makeDb({ balance: 10_000 });
    const { svc } = service(db);
    await expect(
      svc.debitWalletTx(db, { userId: 'u1', currency: 'SAR', amount: 50, paymentId: 'p1', tenderId: 't1', description: 'fee' }),
    ).rejects.toMatchObject({ response: { code: 'WALLET_CURRENCY' } });
  });
});

describe('TenderPaymentsService — refunds are idempotent', () => {
  it('credits a confirmed payment once and marks it REFUNDED', async () => {
    const { db, wallets, txs, payments } = makeDb({ balance: 0 });
    payments.push(confirmed());
    const { svc } = service(db);
    const r1 = await svc.refundTx(db, 'p1', 'sys', 'expired');
    expect(r1.status).toBe('REFUNDED');
    expect(wallets[0].balance).toBe(300);
    expect(payments[0].status).toBe('REFUNDED');
    expect(txs[0]).toMatchObject({ type: 'CREDIT', reason: 'REFUND', idempotencyKey: 'tender-refund:p1' });

    // Called again (scheduler retry, admin double click): nothing moves.
    const r2 = await svc.refundTx(db, 'p1', 'sys', 'expired');
    expect(r2.status).toBe('SKIPPED');
    expect(wallets[0].balance).toBe(300);
    expect(txs).toHaveLength(1);
  });

  it('a row reset by mistake still cannot be paid twice: the ledger key replays', async () => {
    const { db, wallets, txs, payments } = makeDb({ balance: 0 });
    payments.push(confirmed());
    const { svc } = service(db);
    await svc.refundTx(db, 'p1', 'sys', 'why');
    payments[0].status = 'CONFIRMED';
    const r = await svc.refundTx(db, 'p1', 'sys', 'why');
    expect(r.status).toBe('REFUNDED');
    expect(r.audit).toBeNull(); // replayed: no second notice
    expect(wallets[0].balance).toBe(300);
    expect(txs).toHaveLength(1);
  });

  it('skips payments that were never confirmed', async () => {
    const { db, txs, payments } = makeDb();
    payments.push(confirmed({ status: 'RECEIPT_SUBMITTED' }), confirmed({ id: 'p2', status: 'REJECTED' }));
    const { svc } = service(db);
    expect((await svc.refundTx(db, 'p1', 'sys', 'x')).status).toBe('SKIPPED');
    expect((await svc.refundTx(db, 'p2', 'sys', 'x')).status).toBe('SKIPPED');
    expect(txs).toHaveLength(0);
  });

  it('another currency → REFUND_DUE for finance, no wallet credit', async () => {
    const { db, txs, payments } = makeDb({ walletCurrency: 'EGP' });
    payments.push(confirmed({ currency: 'SAR', method: 'BANK_TRANSFER' }));
    const { svc } = service(db);
    expect((await svc.refundTx(db, 'p1', 'sys', 'x')).status).toBe('REFUND_DUE');
    expect(payments[0].status).toBe('REFUND_DUE');
    expect(txs).toHaveLength(0);
    // and it is not retried into a credit later
    expect((await svc.refundTx(db, 'p1', 'sys', 'x')).status).toBe('SKIPPED');
  });
});
