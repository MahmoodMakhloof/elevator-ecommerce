import { toManufacturerOrderView } from './cabin-manufacturer-view';

describe('toManufacturerOrderView money', () => {
  const order = (overrides: Record<string, any>) =>
    ({
      id: 'o1',
      orderNumber: 'CAB-1',
      status: 'DELIVERED',
      configSnapshot: {},
      cabinDesign: null,
      total: 10000,
      depositAmount: 1000,
      depositStatus: 'CONFIRMED',
      depositPercent: 0.1,
      shippingAddress: null,
      user: null,
      ...overrides,
    }) as any;

  it('deposit above the dues: pays the difference out, factory owes nothing', () => {
    // total 10000, factory price 9500 → dues 500; deposit 1000 → payout 500.
    const view = toManufacturerOrderView(order({}), { yourPrice: 9500, revealCustomer: true });
    expect(view.amountToCollectFromCustomer).toBe(9000);
    expect(view.depositPayoutAmount).toBe(500);
    expect(view.manufacturerOwesPlatform).toBe(0);
  });

  it('dues above the deposit: payout clamps at 0 and the rest is owed to the platform', () => {
    // total 10000, factory price 8000 → dues 2000; deposit 1000 → owes 1000.
    const view = toManufacturerOrderView(order({}), { yourPrice: 8000, revealCustomer: true });
    expect(view.amountToCollectFromCustomer).toBe(9000);
    expect(view.depositPayoutAmount).toBe(0);
    expect(view.manufacturerOwesPlatform).toBe(1000);
  });
});

describe('toManufacturerOrderView control panel', () => {
  const base = {
    id: 'o1',
    orderNumber: 'CAB-1',
    status: 'PROCESSING',
    total: 10000,
    depositAmount: 0,
    depositStatus: 'NOT_REQUIRED',
    depositPercent: 0,
    shippingAddress: null,
    user: null,
  };

  it('gives the factory the frozen panel position and its opening width', () => {
    const view = toManufacturerOrderView(
      {
        ...base,
        configSnapshot: { copPlacement: { wall: 'FRONT', offsetMm: 1200 } },
        cabinDesign: { copPlacement: { wall: 'LEFT', offsetMm: 0 } },
      } as any,
      { yourPrice: 9000, revealCustomer: false },
    );
    // The snapshot wins: the design row could in theory change after placement.
    expect(view.design.copPlacement).toEqual({ wall: 'FRONT', offsetMm: 1200, widthMm: 300 });
  });

  it('says nothing about the panel on an order placed before it existed', () => {
    const view = toManufacturerOrderView(
      { ...base, configSnapshot: {}, cabinDesign: null } as any,
      { yourPrice: 9000, revealCustomer: false },
    );
    expect(view.design.copPlacement).toBeNull();
  });
});
