import { toNumber } from '../common/money.util';
import { findLeaks } from '../open-market/managed-market';
import {
  adminInvoiceView,
  buildFigures,
  canIssue,
  canTransition,
  customerInvoiceView,
  normalizeLines,
  settlementSplit,
  traderInvoiceView,
  type StoredInvoice,
} from './market-invoice';

const lines = (...l: Array<[string, number, number]>) => normalizeLines(l.map(([name, qty, unitPrice]) => ({ name, qty, unitPrice }))).lines;

describe('market invoice: lines and figures', () => {
  it('validates lines and masks contact details typed into a line name', () => {
    expect(normalizeLines([]).problem).toBe('NO_LINES');
    expect(normalizeLines([{ name: '', qty: 1, unitPrice: 5 }]).problem).toBe('BAD_NAME');
    expect(normalizeLines([{ name: 'a', qty: 0, unitPrice: 5 }]).problem).toBe('BAD_QTY');
    expect(normalizeLines([{ name: 'a', qty: 1.0005, unitPrice: 5 }]).problem).toBe('BAD_QTY');
    expect(normalizeLines([{ name: 'a', qty: 1, unitPrice: -1 }]).problem).toBe('BAD_PRICE');
    const r = normalizeLines([{ name: 'ماكينة كلمني 01012345678', qty: 2, unitPrice: 100 }]);
    expect(r.problem).toBeNull();
    expect(r.lines[0].name).not.toContain('01012345678');
    expect(r.kinds.length).toBeGreaterThan(0);
  });

  it('commission 0 (the launch default): the customer pays exactly what the trader asks', () => {
    const f = buildFigures({ lines: lines(['a', 2, 100.5], ['b', 3, 10]), deliveryFee: 25, commissionPercent: 0 });
    expect(toNumber(f.goodsSubtotal)).toBe(231);
    expect(toNumber(f.traderTotal)).toBe(256);
    expect(toNumber(f.serviceFee)).toBe(0);
    expect(toNumber(f.payableTotal)).toBe(256);
  });

  it('commission is added once on the goods only, never on delivery, with Decimal maths', () => {
    const f = buildFigures({ lines: lines(['a', 3, 33.33]), deliveryFee: 50, commissionPercent: 2.5 });
    expect(toNumber(f.goodsSubtotal)).toBe(99.99);
    expect(toNumber(f.serviceFee)).toBe(2.5); // 99.99 × 2.5% = 2.49975 → 2.50
    expect(toNumber(f.payableTotal)).toBe(toNumber(f.traderTotal) + 2.5);
    // 0.1 + 0.2 style float traps do not appear
    expect(toNumber(buildFigures({ lines: lines(['x', 1, 0.1], ['y', 1, 0.2]), commissionPercent: 0 }).goodsSubtotal)).toBe(0.3);
  });
});

describe('market invoice: settlement conserves the payment in every path', () => {
  const cases = [
    { traderTotal: 1000, fee: 0 },
    { traderTotal: 1234.56, fee: 30.86 },
    { traderTotal: 99.99, fee: 2.5 },
    { traderTotal: 0.03, fee: 0.01 },
  ];
  for (const c of cases) {
    const payable = Math.round((c.traderTotal + c.fee) * 100) / 100;
    it(`RELEASE / REFUND / PARTIAL for ${c.traderTotal} + ${c.fee}`, () => {
      const base = { payableTotal: payable, traderTotal: c.traderTotal, serviceFee: c.fee };
      const rel = settlementSplit({ ...base, resolution: 'RELEASE' });
      expect([toNumber(rel.toTrader), toNumber(rel.platformDues), toNumber(rel.refund)]).toEqual([c.traderTotal, c.fee, 0]);
      const ref = settlementSplit({ ...base, resolution: 'REFUND' });
      expect([toNumber(ref.toTrader), toNumber(ref.platformDues), toNumber(ref.refund)]).toEqual([0, 0, payable]);
      if (c.traderTotal >= 0.1) {
        for (const frac of [0.01, 0.25, 0.5, 0.999]) {
          const x = Math.max(0.01, Math.round(c.traderTotal * frac * 100) / 100);
          if (x >= c.traderTotal) continue;
          const p = settlementSplit({ ...base, resolution: 'PARTIAL', traderAmount: x });
          expect(toNumber(p.toTrader.plus(p.platformDues).plus(p.refund))).toBe(payable);
          expect(toNumber(p.refund)).toBeGreaterThanOrEqual(0);
        }
      }
    });
  }
  it('PARTIAL needs an amount strictly between 0 and the trader total', () => {
    const base = { payableTotal: 110, traderTotal: 100, serviceFee: 10, resolution: 'PARTIAL' as const };
    expect(() => settlementSplit({ ...base, traderAmount: 0 })).toThrow(RangeError);
    expect(() => settlementSplit({ ...base, traderAmount: 100 })).toThrow(RangeError);
    expect(() => settlementSplit({ ...base })).toThrow(RangeError);
  });
});

describe('market invoice: states and views', () => {
  it('revision is refused only while a payment waits for Montra', () => {
    expect(canIssue(['OPEN', 'PAID'])).toBe('OK');
    expect(canIssue(['AWAITING_CONFIRMATION'])).toBe('PAYMENT_PENDING');
  });
  it('a settled or superseded invoice never moves again; a refused receipt reopens it', () => {
    for (const s of ['RELEASED', 'REFUNDED', 'SPLIT', 'SUPERSEDED', 'EXPIRED', 'WITHDRAWN']) expect(canTransition(s, 'PAID')).toBe(false);
    expect(canTransition('AWAITING_CONFIRMATION', 'OPEN')).toBe(true);
    expect(canTransition('OPEN', 'SHIPPED')).toBe(false);
    expect(canTransition('SHIPPED', 'RECEIVED')).toBe(true);
  });

  const inv: StoredInvoice = {
    id: 'inv-1', threadId: 'th-1', requestId: 'rq-1', reference: 'MI-ABC123', supersedesId: null, status: 'AWAITING_CONFIRMATION', currency: 'EGP',
    lineItems: [{ name: 'ماكينة', qty: 1, unitPrice: 1000, total: 1000 }], goodsSubtotal: 1000, deliveryFee: 50, traderTotal: 1050, commissionPercent: 3, serviceFee: 30, payableTotal: 1080,
    fulfilment: 'DELIVERY', deliveryDays: 2, termsNote: null, validUntil: new Date(Date.now() + 86_400_000), paymentMethod: 'BANK_TRANSFER', deliveryAddress: '12 شارع النصر، مدينة نصر',
    paidAt: null, paymentConfirmedAt: null, shippedAt: null, shipNote: null, shipPhotos: null, autoReceiptAt: null, receivedAt: null, receivedBy: null, releaseAt: null,
    disputeReason: null, disputedAt: null, resolution: null, resolutionNote: null, resolvedAt: null, settledToTrader: null, platformDues: null, refundAmount: null, refundMethod: null,
    settledAt: null, createdAt: new Date(), updatedAt: new Date(), traderId: 'TRADER-SECRET-ID', traderUserId: 'TRADER-USER-SECRET', customerId: 'cust-1', chargeId: 'ch-1', messageId: 'm-1',
  };

  it('the customer view leaks no trader identity and the trader view no Montra figure', () => {
    const c = customerInvoiceView(inv, { no: 2, locale: 'ar', payment: null, rejectionReason: null });
    expect(findLeaks(c, ['TRADER-SECRET-ID', 'TRADER-USER-SECRET', 'traderTotal', 'commissionPercent', 'traderUserId'])).toEqual([]);
    expect(c.counterpart).toBe('تاجر #2');
    expect(c.total).toBe(1080);
    const t = traderInvoiceView(inv);
    expect(findLeaks(t, ['serviceFee', 'payableTotal', 'commissionPercent', 'platformDues', 'cust-1', 'ch-1'])).toEqual([]);
    expect(t.total).toBe(1050);
    // Not confirmed yet: the trader is told "awaiting Montra", and has no delivery address nor a paid-looking time.
    expect(t.awaitingMontra).toBe(true);
    expect(t.deliveryAddress).toBeNull();
    expect(traderInvoiceView({ ...inv, status: 'PAID', paymentConfirmedAt: new Date() }).deliveryAddress).toContain('النصر');
    expect(adminInvoiceView(inv).payableTotal).toBe(1080);
  });
});
