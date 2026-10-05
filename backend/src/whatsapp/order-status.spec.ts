import { formatOrderMilestone, orderMilestone, orderNextStepAr, orderStatusLabelAr } from './order-status';

const base = {
  id: 'o1',
  orderNumber: 'ORD-1001',
  status: 'PENDING',
  paymentStatus: 'PENDING',
  paymentMethod: 'BANK_TRANSFER',
  depositStatus: 'PENDING',
  depositPercent: 1,
  depositAmount: 1000,
  paymentReceiptRejectedReason: null,
  total: 1000,
};

describe('orderMilestone', () => {
  it('announces nothing while the order waits for payment', () => {
    expect(orderMilestone(base)).toBeNull();
    expect(orderMilestone({ ...base, depositStatus: 'RECEIPT_SUBMITTED' })).toBeNull();
  });

  it('payment approved or confirmed → CONFIRMED', () => {
    expect(orderMilestone({ ...base, depositStatus: 'CONFIRMED' })).toBe('CONFIRMED');
    expect(orderMilestone({ ...base, paymentStatus: 'PAID' })).toBe('CONFIRMED');
    expect(orderMilestone({ ...base, status: 'CONFIRMED' })).toBe('CONFIRMED');
    expect(orderMilestone({ ...base, status: 'PROCESSING' })).toBe('CONFIRMED');
  });

  it('maps the later statuses one-to-one', () => {
    for (const s of ['SHIPPED', 'DELIVERED', 'CANCELLED', 'DELIVERY_FAILED'] as const) {
      expect(orderMilestone({ ...base, status: s })).toBe(s);
    }
  });
});

describe('orderStatusLabelAr / orderNextStepAr', () => {
  it('asks for the transfer receipt while payment is open', () => {
    expect(orderStatusLabelAr(base)).toBe('مستني الدفع');
    expect(orderNextStepAr(base)).toContain('ارفع إيصال التحويل');
  });

  it('says a rejected receipt needs a new one', () => {
    expect(orderNextStepAr({ ...base, paymentReceiptRejectedReason: 'مش واضح' })).toContain('اترفض');
  });

  it('receipt under review', () => {
    const o = { ...base, depositStatus: 'RECEIPT_SUBMITTED' };
    expect(orderStatusLabelAr(o)).toBe('الإيصال تحت المراجعة');
    expect(orderNextStepAr(o)).toContain('بنراجعه');
  });

  it('shipped deposit order: the balance at the door, from the confirmed deposit', () => {
    const o = { ...base, status: 'SHIPPED', depositStatus: 'CONFIRMED', depositPercent: 0.25, depositAmount: 250 };
    expect(orderStatusLabelAr(o)).toBe('اتشحن');
    expect(orderNextStepAr(o)).toContain('750 ج.م');
    expect(orderNextStepAr(o)).toContain('+ مصاريف الشحن بفاتورة منفصلة عند الاستلام');
  });

  it('shipped fully-paid order: only the shipping fee is paid to the courier, on its own invoice', () => {
    const o = { ...base, status: 'SHIPPED', depositStatus: 'CONFIRMED', paymentStatus: 'PAID' };
    expect(orderNextStepAr(o)).toBe('الطلب في الطريق ليك — هتدفع مصاريف الشحن للمندوب بفاتورة منفصلة عند الاستلام.');
  });

  it('shipped fully-paid order with priced shipments: names the summed fee of live shipments', () => {
    const o = {
      ...base,
      status: 'SHIPPED',
      depositStatus: 'CONFIRMED',
      paymentStatus: 'PAID',
      subOrders: [
        { status: 'SHIPPED', deliveryFee: 228 },
        { status: 'SHIPPED', deliveryFee: 100.5 },
        { status: 'CANCELLED', deliveryFee: 999 },
        { status: 'DELIVERED', deliveryFee: 50 },
      ],
    };
    expect(orderNextStepAr(o)).toBe('الطلب في الطريق ليك — هتدفع مصاريف الشحن 328.5 ج.م للمندوب بفاتورة منفصلة عند الاستلام.');
  });

  it('falls back to the generic shipping note while a live shipment is not priced yet', () => {
    const o = {
      ...base,
      status: 'SHIPPED',
      depositStatus: 'CONFIRMED',
      depositPercent: 0.25,
      depositAmount: 250,
      subOrders: [
        { status: 'SHIPPED', deliveryFee: 228 },
        { status: 'ASSIGNED', deliveryFee: null },
      ],
    };
    expect(orderNextStepAr(o)).toContain('750 ج.م');
    expect(orderNextStepAr(o)).toContain('+ مصاريف الشحن بفاتورة منفصلة عند الاستلام');
  });

  it('a deposit order with priced shipments names the fee next to the balance', () => {
    const o = {
      ...base,
      status: 'SHIPPED',
      depositStatus: 'CONFIRMED',
      depositPercent: 0.25,
      depositAmount: 250,
      subOrders: [{ status: 'SHIPPED', deliveryFee: 228 }],
    };
    expect(orderNextStepAr(o)).toBe('الطلب في الطريق ليك، وهتدفع الباقي 750 ج.م عند الاستلام (+ مصاريف الشحن 228 ج.م بفاتورة منفصلة عند الاستلام).');
  });

  it('terminal orders have no next step', () => {
    expect(orderNextStepAr({ ...base, status: 'DELIVERED' })).toBeNull();
    expect(orderNextStepAr({ ...base, status: 'CANCELLED' })).toBeNull();
  });
});

describe('formatOrderMilestone', () => {
  it('names the order, links to it on our own site and says how to stop', () => {
    const out = formatOrderMilestone('SHIPPED', { ...base, status: 'SHIPPED', paymentStatus: 'PAID', depositStatus: 'CONFIRMED' }, 'https://montralift.com');
    expect(out).toContain('*ORD-1001*');
    expect(out).toContain('https://montralift.com/orders/o1');
    expect(out).toContain('إيقاف');
  });

  it('a shipped full-transfer order still tells the customer to pay the courier the shipping fee', () => {
    const shipped = { ...base, status: 'SHIPPED', paymentStatus: 'PAID', depositStatus: 'CONFIRMED' };
    expect(formatOrderMilestone('SHIPPED', shipped, 'https://montralift.com')).toContain(
      'هتدفع مصاريف الشحن للمندوب بفاتورة منفصلة عند الاستلام',
    );
    expect(
      formatOrderMilestone('SHIPPED', { ...shipped, subOrders: [{ status: 'SHIPPED', deliveryFee: 228 }] }, 'https://montralift.com'),
    ).toContain('هتدفع مصاريف الشحن 228 ج.م للمندوب بفاتورة منفصلة عند الاستلام');
    expect(orderNextStepAr({ ...base, status: 'SHIPPED', depositStatus: 'CONFIRMED' })).toBe(
      'الطلب في الطريق ليك — هتدفع مصاريف الشحن للمندوب بفاتورة منفصلة عند الاستلام.',
    );
  });

  it('a full-transfer order asks for nothing at the door before it ships or once it is done', () => {
    for (const m of ['CONFIRMED', 'DELIVERED', 'CANCELLED', 'DELIVERY_FAILED'] as const) {
      expect(formatOrderMilestone(m, base, 'https://montralift.com')).not.toMatch(/الاستلام|كاش/);
    }
  });

  it('a shipped deposit order reminds of the balance', () => {
    const o = { ...base, status: 'SHIPPED', depositStatus: 'CONFIRMED', depositPercent: 0.25, depositAmount: 250 };
    const out = formatOrderMilestone('SHIPPED', o, 'https://montralift.com');
    expect(out).toContain('750 ج.م');
    expect(out).toContain('+ مصاريف الشحن بفاتورة منفصلة عند الاستلام');
  });

  it('the shipping note is never shown once delivered', () => {
    const o = { ...base, status: 'DELIVERED', depositStatus: 'CONFIRMED', depositPercent: 0.25, depositAmount: 250 };
    expect(formatOrderMilestone('DELIVERED', o, 'https://montralift.com')).not.toContain('مصاريف الشحن');
    expect(orderNextStepAr(o)).toBeNull();
  });
});
