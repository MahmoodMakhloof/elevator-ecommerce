import {
  allocateDepositShare,
  computeSupplierView,
  toSupplierFacingView,
  toTraderSubOrderView,
} from './supplier-view.util';

describe('allocateDepositShare', () => {
  it('splits the deposit proportionally to the sub-order share of the order total', () => {
    expect(allocateDepositShare(250, 600, 1000).toNumber()).toBe(150);
    expect(allocateDepositShare(250, 400, 1000).toNumber()).toBe(100);
  });

  it('never allocates more than the sub-order itself is worth', () => {
    // e.g. order total shrank after checkout while the deposit stayed fixed
    expect(allocateDepositShare(1000, 600, 500).toNumber()).toBe(600);
  });

  it('rounds to 2 decimals', () => {
    expect(allocateDepositShare(100, 40, 120).toNumber()).toBe(33.33);
  });

  it.each([
    [0, 600, 1000],
    [250, 0, 1000],
    [250, 600, 0],
    [null, 600, 1000],
    [250, undefined, 1000],
    [-5, 600, 1000],
  ])('returns 0 for degenerate input (%p, %p, %p)', (d, p, w) => {
    expect(allocateDepositShare(d as any, p as any, w as any).toNumber()).toBe(0);
  });
});

describe('computeSupplierView', () => {
  const subOrder = { total: 550, shippingCost: 50, internalPrice: 500 };

  it('COD without deposit: collect items + shipping', () => {
    expect(
      computeSupplierView({
        subOrder,
        order: { total: 1000, paymentMethod: 'CASH_ON_DELIVERY', depositStatus: 'NOT_REQUIRED', depositAmount: 0, depositPercent: null },
      }),
    ).toEqual({ amountOwedToSupplier: 500, amountToCollectFromCustomer: 600, depositHeldByPlatform: 0, deliveryFee: 0 });
  });

  it('COD with a confirmed deposit: collect minus the allocated share', () => {
    expect(
      computeSupplierView({
        subOrder,
        order: { total: 1000, paymentMethod: 'CASH_ON_DELIVERY', depositStatus: 'CONFIRMED', depositAmount: 250, depositPercent: null },
      }),
    ).toEqual({ amountOwedToSupplier: 500, amountToCollectFromCustomer: 450, depositHeldByPlatform: 150, deliveryFee: 0 });
  });

  it.each(['PENDING', 'RECEIPT_SUBMITTED', 'WAIVED', 'REFUNDED'])(
    'a %s deposit is not money in hand and is not deducted',
    (depositStatus) => {
      const v = computeSupplierView({
        subOrder,
        order: { total: 1000, paymentMethod: 'CASH_ON_DELIVERY', depositStatus, depositAmount: 250, depositPercent: null },
      });
      expect(v.amountToCollectFromCustomer).toBe(600);
      expect(v.depositHeldByPlatform).toBe(0);
    },
  );

  it('COD stays collectable even once the order is marked PAID after delivery', () => {
    const v = computeSupplierView({
      subOrder,
      order: { total: 1000, paymentMethod: 'CASH_ON_DELIVERY', paymentStatus: 'PAID', depositStatus: 'NOT_REQUIRED', depositPercent: null },
    });
    expect(v.amountToCollectFromCustomer).toBe(600);
  });

  it('bank transfer with a partial deposit: the balance is collected on delivery', () => {
    const v = computeSupplierView({
      subOrder,
      order: { total: 1000, paymentMethod: 'BANK_TRANSFER', paymentStatus: 'PENDING', depositStatus: 'CONFIRMED', depositAmount: 250, depositPercent: 0.25 },
    });
    expect(v).toEqual({ amountOwedToSupplier: 500, amountToCollectFromCustomer: 450, depositHeldByPlatform: 150, deliveryFee: 0 });
  });

  it('fully prepaid bank transfer: nothing to collect, whole part held by the platform', () => {
    const v = computeSupplierView({
      subOrder,
      order: { total: 1000, paymentMethod: 'BANK_TRANSFER', paymentStatus: 'PAID', depositStatus: 'CONFIRMED', depositAmount: 1000, depositPercent: null },
    });
    expect(v).toEqual({ amountOwedToSupplier: 500, amountToCollectFromCustomer: 0, depositHeldByPlatform: 600, deliveryFee: 0 });
  });

  it('bank-transfer DEPOSIT order stays collectable once delivery marks it PAID', () => {
    const v = computeSupplierView({
      subOrder,
      order: {
        total: 1000,
        paymentMethod: 'BANK_TRANSFER',
        paymentStatus: 'PAID',
        depositStatus: 'CONFIRMED',
        depositAmount: 250,
        depositPercent: 0.25,
      },
    });
    // Before this fix a PAID bank-transfer order read as fully prepaid: nothing
    // to collect, and the whole part "held by the platform" — a late accrual
    // would have credited the supplier with money the platform never had.
    expect(v).toEqual({ amountOwedToSupplier: 500, amountToCollectFromCustomer: 450, depositHeldByPlatform: 150, deliveryFee: 0 });
  });

  it('a FULL bank transfer marked PAID is still fully prepaid', () => {
    const v = computeSupplierView({
      subOrder,
      order: { total: 1000, paymentMethod: 'BANK_TRANSFER', paymentStatus: 'PAID', depositStatus: 'CONFIRMED', depositAmount: 1000, depositPercent: 1 },
    });
    expect(v).toEqual({ amountOwedToSupplier: 500, amountToCollectFromCustomer: 0, depositHeldByPlatform: 600, deliveryFee: 0 });
  });

  it('a FULL bank transfer waived by an admin is never prepaid: the courier collects the lot and the platform holds nothing', () => {
    const v = computeSupplierView({
      subOrder,
      order: { total: 1000, paymentMethod: 'BANK_TRANSFER', paymentStatus: 'PAID', depositStatus: 'WAIVED', depositAmount: 1000, depositPercent: 1 },
    });
    expect(v).toEqual({ amountOwedToSupplier: 500, amountToCollectFromCustomer: 600, depositHeldByPlatform: 0, deliveryFee: 0 });
  });

  it.each(['CARD', 'MOBILE_WALLET'])('legacy gateway method %s is always prepaid', (paymentMethod) => {
    const v = computeSupplierView({ subOrder, order: { total: 1000, paymentMethod, depositStatus: null, depositPercent: null } });
    expect(v.amountToCollectFromCustomer).toBe(0);
  });

  it('tolerates missing money fields', () => {
    expect(
      computeSupplierView({
        subOrder: { total: null, shippingCost: undefined, internalPrice: null },
        order: { total: null, paymentMethod: null, depositStatus: null, depositPercent: null },
      }),
    ).toEqual({ amountOwedToSupplier: 0, amountToCollectFromCustomer: 0, depositHeldByPlatform: 0, deliveryFee: 0 });
  });
});

describe('toTraderSubOrderView', () => {
  it('drops margin, customer price, email and assignment history', () => {
    const view = toTraderSubOrderView({
      id: 'so-1',
      orderId: 'o-1',
      traderId: 't-1',
      status: 'ASSIGNED',
      total: 550,
      adminMargin: 50,
      internalPrice: 500,
      shippingCost: 50,
      assignmentHistory: [{ trader: { user: { email: 'other@x' } } }],
      order: {
        id: 'o-1',
        orderNumber: 'ORD-1',
        total: 1000,
        adminMargin: 150,
        paymentMethod: 'CASH_ON_DELIVERY',
        depositStatus: 'NOT_REQUIRED',
        depositAmount: 0,
        paymentReceiptUrl: '/r.jpg',
        user: { name: 'Buyer', phone: '010', email: 'buyer@x' },
      },
      subOrderItems: [
        {
          id: 'soi-1',
          orderItemId: 'oi-1',
          orderItem: {
            id: 'oi-1',
            itemId: 'i-1',
            quantity: 1,
            price: 550,
            internalSupplierPrice: 500,
            item: { id: 'i-1', name: 'Part', nameAr: 'قطعة', images: ['/p.jpg'] },
          },
        },
      ],
    });

    expect(view).not.toHaveProperty('adminMargin');
    expect(view).not.toHaveProperty('total');
    expect(view).not.toHaveProperty('assignmentHistory');
    expect(view.order).not.toHaveProperty('adminMargin');
    expect(view.order).not.toHaveProperty('total');
    expect(view.order).not.toHaveProperty('paymentReceiptUrl');
    expect(view.order.user).toEqual({ name: 'Buyer', phone: '010' });
    expect(view.subOrderItems[0].orderItem).toEqual({
      id: 'oi-1',
      itemId: 'i-1',
      quantity: 1,
      unitSupplierPrice: 500,
      internalSupplierPrice: 500,
      priceLocked: false,
      item: { id: 'i-1', name: 'Part', nameAr: 'قطعة', image: '/p.jpg' },
    });
    expect(view.supplierView).toEqual({
      amountOwedToSupplier: 500,
      amountToCollectFromCustomer: 600,
      customerPaidPlatform: false,
      deliveryFee: 0,
    });
  });

  it('a prepaid order never exposes the customer-paid amount (it equals the customer total)', () => {
    const prepaidOrder = {
      id: 'o-1', orderNumber: 'ORD-1', createdAt: new Date(), status: 'CONFIRMED',
      paymentMethod: 'BANK_TRANSFER', paymentStatus: 'PAID', total: 15655,
      depositStatus: 'CONFIRMED', depositAmount: 15655, depositPercent: 1,
      shippingAddress: null, user: null,
    };
    const view = toTraderSubOrderView({
      id: 'so-1', orderId: 'o-1', traderId: 't-1', status: 'ACCEPTED',
      total: 15655, shippingCost: 0, internalPrice: 9393, order: prepaidOrder, subOrderItems: [],
    });
    expect(view.supplierView).toEqual({
      amountOwedToSupplier: 9393,
      amountToCollectFromCustomer: 0,
      customerPaidPlatform: true,
      deliveryFee: 0,
    });
    expect(JSON.stringify(view)).not.toContain('15655');
    expect(view.supplierView).not.toHaveProperty('depositHeldByPlatform');
  });
});

describe('toSupplierFacingView', () => {
  it('drops depositHeldByPlatform and keeps only a boolean', () => {
    expect(
      toSupplierFacingView({ amountOwedToSupplier: 500, amountToCollectFromCustomer: 450, depositHeldByPlatform: 150, deliveryFee: 0 }),
    ).toEqual({ amountOwedToSupplier: 500, amountToCollectFromCustomer: 450, customerPaidPlatform: true, deliveryFee: 0 });
    expect(
      toSupplierFacingView({ amountOwedToSupplier: 500, amountToCollectFromCustomer: 600, depositHeldByPlatform: 0, deliveryFee: 0 }).customerPaidPlatform,
    ).toBe(false);
  });
});

describe('computeSupplierView — shipping fee', () => {
  const order = { paymentMethod: 'BANK_TRANSFER', paymentStatus: 'PAID', depositAmount: 1000, depositPercent: 1, depositStatus: 'CONFIRMED', total: 1000 };

  it('a fully prepaid order still collects the shipping fee at the door', () => {
    const v = computeSupplierView({ subOrder: { total: 1000, shippingCost: 0, internalPrice: 800, deliveryFee: 228 }, order });
    expect(v.amountToCollectFromCustomer).toBe(228);
    expect(v.deliveryFee).toBe(228);
    expect(v.amountOwedToSupplier).toBe(800);
    expect(v.depositHeldByPlatform).toBe(1000);
  });

  it('a deposit order collects the balance plus the shipping fee', () => {
    const dep = { ...order, paymentStatus: 'PENDING', depositAmount: 250, depositPercent: 0.25 };
    const v = computeSupplierView({ subOrder: { total: 1000, shippingCost: 0, internalPrice: 800, deliveryFee: 100 }, order: dep });
    expect(v.amountToCollectFromCustomer).toBe(850);
    expect(v.depositHeldByPlatform).toBe(250);
  });

  it('a WAIVED FULL order collects the full total plus the shipping fee', () => {
    const waived = { ...order, depositStatus: 'WAIVED' };
    const v = computeSupplierView({ subOrder: { total: 1000, shippingCost: 0, internalPrice: 800, deliveryFee: 150 }, order: waived });
    expect(v.amountToCollectFromCustomer).toBe(1150);
    expect(v.depositHeldByPlatform).toBe(0);
    expect(v.deliveryFee).toBe(150);
  });

  it('a CANCELLED sub-order never asks the courier for its shipping fee', () => {
    const v = computeSupplierView({
      subOrder: { total: 1000, shippingCost: 0, internalPrice: 800, deliveryFee: 228, status: 'CANCELLED' },
      order,
    });
    expect(v.amountToCollectFromCustomer).toBe(0);
    expect(v.deliveryFee).toBe(0);
  });

  it('a live (SHIPPED) sub-order with a status still collects its fee', () => {
    const v = computeSupplierView({
      subOrder: { total: 1000, shippingCost: 0, internalPrice: 800, deliveryFee: 228, status: 'SHIPPED' },
      order,
    });
    expect(v.amountToCollectFromCustomer).toBe(228);
    expect(v.deliveryFee).toBe(228);
  });

  it('no fee yet → nothing extra', () => {
    const v = computeSupplierView({ subOrder: { total: 1000, shippingCost: 0, internalPrice: 800 }, order });
    expect(v.amountToCollectFromCustomer).toBe(0);
    expect(v.deliveryFee).toBe(0);
  });
});
