import { CommissionPaymentsService } from './commission-payments.service';

function setup(invoice: Record<string, any> = {}) {
  const state: any = {
    invoice: { id: 'i1', traderId: 't1', invoiceNumber: 'COMM-1', status: 'ISSUED', totalCommission: 900, ...invoice },
    payments: [] as any[],
    claims: [] as string[],
  };
  const tx: any = {
    $queryRaw: jest.fn(async () => []),
    commissionInvoice: {
      findUnique: jest.fn(async () => ({ ...state.invoice })),
      findMany: jest.fn(async () => (['ISSUED', 'OVERDUE'].includes(state.invoice.status) ? [state.invoice] : [])),
      update: jest.fn(async ({ data }: any) => Object.assign(state.invoice, data)),
    },
    commissionRecord: { findMany: jest.fn(async () => []), updateMany: jest.fn(async () => ({ count: 1 })) },
    traderProfile: { findUnique: jest.fn(async () => ({ commissionBalance: state.balance ?? 900 })) },
    commissionPayment: {
      findFirst: jest.fn(async ({ where }: any) => state.payments.find((p: any) => p.invoiceId === where.invoiceId && (where.status?.in ? where.status.in.includes(p.status) : p.status === where.status) && (!where.method || p.method === where.method)) ?? null),
      create: jest.fn(async ({ data }: any) => { const p = { id: `p${state.payments.length + 1}`, createdAt: new Date(), ...data }; state.payments.push(p); return p; }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const p = state.payments.find((x: any) => x.id === where.id && x.status === where.status);
        if (!p) return { count: 0 };
        Object.assign(p, data);
        return { count: 1 };
      }),
      update: jest.fn(async ({ where, data }: any) => Object.assign(state.payments.find((x: any) => x.id === where.id), data)),
      findUnique: jest.fn(async ({ where, include }: any) => { const p = state.payments.find((x: any) => x.id === where.id); return p ? { ...p, ...(include?.invoice ? { invoice: { ...state.invoice } } : {}) } : null; }),
      findMany: jest.fn(async () => state.payments),
    },
  };
  const prisma: any = { ...tx, $transaction: jest.fn(async (fn: any) => fn(tx)), notification: { create: jest.fn(async (a: any) => a.data) }, systemSetting: { findUnique: jest.fn(async () => null) } };
  const assets: any = {
    resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => ({ asset: { id: `asset:${url}` }, url })),
    claimExclusive: jest.fn(async (_tx: any, id: string, owner: string) => {
      if (state.claims.includes(id)) throw new (require('@nestjs/common').ConflictException)('This receipt is already attached to another top-up');
      state.claims.push(id);
      void owner;
    }),
  };
  const invoices: any = { markInvoicePaid: jest.fn(async () => Object.assign(state.invoice, { status: 'PAID' })) };
  const commission: any = { checkCreditLimit: jest.fn(async () => undefined), notifyTrader: jest.fn(async () => undefined) };
  const ledger: any = { getTraderPosition: jest.fn(async () => ({ heldForYou: state.held ?? 0 })) };
  const service = new CommissionPaymentsService(prisma, assets, invoices, commission, ledger);
  return { service, state, invoices, commission };
}

describe('CommissionPaymentsService', () => {
  it('transfer receipt → PENDING_REVIEW; finance confirm marks the invoice paid (ledger entry)', async () => {
    const { service, state, invoices } = setup();
    const p = await service.submitTransfer('t1', 'u1', 'i1', { receiptUrl: '/r/1.jpg', reference: ' REF9 ' });
    expect(p).toMatchObject({ status: 'PENDING_REVIEW', amount: 900, method: 'BANK_TRANSFER', reference: 'REF9', hasReceipt: true });
    const c = await service.confirm(p.id, 'admin');
    expect(c.status).toBe('CONFIRMED');
    expect(invoices.markInvoicePaid).toHaveBeenCalledWith('i1', expect.anything(), '/r/1.jpg');
    // idempotent second confirm
    expect((await service.confirm(p.id, 'admin')).status).toBe('CONFIRMED');
    expect(invoices.markInvoicePaid).toHaveBeenCalledTimes(1);
    void state;
  });

  it('one receipt pays one payment; one open payment per invoice', async () => {
    const { service } = setup();
    await service.submitTransfer('t1', 'u1', 'i1', { receiptUrl: '/r/1.jpg' });
    await expect(service.submitTransfer('t1', 'u1', 'i1', { receiptUrl: '/r/2.jpg' })).rejects.toThrow();
    const other = setup({ id: 'i2' });
    other.state.claims.push('asset:/r/1.jpg');
    await expect(other.service.submitTransfer('t1', 'u1', 'i2', { receiptUrl: '/r/1.jpg' })).rejects.toThrow();
  });

  it('reject needs a reason, tells the trader, and allows a new receipt', async () => {
    const { service, commission } = setup();
    const p = await service.submitTransfer('t1', 'u1', 'i1', { receiptUrl: '/r/1.jpg' });
    await expect(service.reject(p.id, 'admin', ' ')).rejects.toThrow();
    expect((await service.reject(p.id, 'admin', 'المبلغ ناقص')).status).toBe('REJECTED');
    expect(commission.notifyTrader).toHaveBeenCalled();
    expect((await service.submitTransfer('t1', 'u1', 'i1', { receiptUrl: '/r/3.jpg' })).status).toBe('PENDING_REVIEW');
  });

  it('another trader\'s or an unpayable invoice is refused', async () => {
    await expect(setup().service.submitTransfer('t2', 'u2', 'i1', { receiptUrl: '/r/1.jpg' })).rejects.toThrow('Invoice not found');
    await expect(setup({ status: 'PAID' }).service.submitTransfer('t1', 'u1', 'i1', { receiptUrl: '/r/1.jpg' })).rejects.toThrow();
  });

  it('pay from held money: closes the invoice when held covers it', async () => {
    // dues 900 (this invoice), balance −100 → held 1000
    const ok = setup();
    ok.state.balance = -100;
    const p = await ok.service.payFromHeld('t1', 'u1', 'i1');
    expect(p).toMatchObject({ method: 'HELD_BALANCE', status: 'CONFIRMED', amount: 900 });
    expect(ok.state.invoice.status).toBe('PAID');
    // balance 500 → held 400 < 900
    const short = setup();
    short.state.balance = 500;
    await expect(short.service.payFromHeld('t1', 'u1', 'i1')).rejects.toThrow();
    expect(short.state.invoice.status).toBe('ISSUED');
  });

  it('a pending transfer blocks paying the same invoice from held money (no double collection)', async () => {
    const { service, state } = setup();
    state.balance = -100;
    await service.submitTransfer('t1', 'u1', 'i1', { receiptUrl: '/r/1.jpg' });
    await expect(service.payFromHeld('t1', 'u1', 'i1')).rejects.toThrow();
    expect(state.invoice.status).toBe('ISSUED');
  });

  it('confirming a transfer for an invoice settled another way is refused', async () => {
    const { service, state, invoices } = setup() as any;
    const p = await service.submitTransfer('t1', 'u1', 'i1', { receiptUrl: '/r/1.jpg' });
    state.invoice.status = 'PAID';
    await expect(service.confirm(p.id, 'admin')).rejects.toThrow();
    expect(state.payments[0].status).toBe('PENDING_REVIEW');
    if (invoices?.markInvoicePaid) expect(invoices.markInvoicePaid).not.toHaveBeenCalled();
  });
});
