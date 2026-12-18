import { layoutOptionIdsOf, toManufacturerOrderView } from './cabin-manufacturer-view';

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
    expect(view).not.toHaveProperty('depositPayoutAmount');
    expect(view).not.toHaveProperty('depositAmount');
    expect(view).not.toHaveProperty('depositPercent');
    expect(view.customerPaidPlatform).toBe(true);
    expect(view.manufacturerOwesPlatform).toBe(0);
  });

  it('dues above the deposit: payout clamps at 0 and the rest is owed to the platform', () => {
    // total 10000, factory price 8000 → dues 2000; deposit 1000 → owes 1000.
    const view = toManufacturerOrderView(order({}), { yourPrice: 8000, revealCustomer: true });
    expect(view.amountToCollectFromCustomer).toBe(9000);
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

describe('toManufacturerOrderView lift spec', () => {
  const base = {
    id: 'o1',
    orderNumber: 'CAB-1',
    status: 'PENDING',
    total: 10000,
    depositAmount: 0,
    depositStatus: 'NOT_REQUIRED',
    depositPercent: 0,
    shippingAddress: null,
    user: null,
    cabinDesign: null,
  };

  it('shows the frozen type, load, persons and per-door opening + size', () => {
    const view = toManufacturerOrderView(
      {
        ...base,
        configSnapshot: {
          elevatorType: 'FREIGHT',
          ratedLoadKg: 2000,
          name: 'Warehouse A',
          doorPlacements: [{ wall: 'FRONT', offsetMm: 50, widthMm: 1400, heightMm: 2100, opening: 'SIDE_2' }],
        },
      } as any,
      { yourPrice: 9000, revealCustomer: true },
    );
    expect(view.design.elevatorType).toBe('FREIGHT');
    expect(view.design.ratedLoadKg).toBe(2000);
    expect(view.design.ratedPersons).toBe(26);
    expect(view.design.name).toBe('Warehouse A');
    expect(view.design.doorPlacements).toEqual([
      { wall: 'FRONT', offsetMm: 50, widthMm: 1400, heightMm: 2100, opening: 'SIDE_2' },
    ]);
  });

  it('hides the free-text design name until the factory has taken the job', () => {
    const view = toManufacturerOrderView(
      { ...base, configSnapshot: { name: "Dad's villa" } } as any,
      { yourPrice: 9000, revealCustomer: false },
    );
    expect(view.design.name).toBeNull();
  });

  it('reads an order placed before the spec was frozen as an unknown-load passenger lift', () => {
    const view = toManufacturerOrderView(
      { ...base, configSnapshot: { doorPlacements: [{ wall: 'FRONT', offsetMm: 0, widthMm: 800 }] } } as any,
      { yourPrice: 9000, revealCustomer: true },
    );
    expect(view.design.elevatorType).toBe('PASSENGER');
    expect(view.design.ratedLoadKg).toBeNull();
    expect(view.design.ratedPersons).toBeNull();
    expect(view.design.name).toBeNull();
    expect(view.design.doorPlacements[0]).toEqual({
      wall: 'FRONT', offsetMm: 0, widthMm: 800, heightMm: null, opening: null,
    });
  });
});

describe('toManufacturerOrderView build spec (frozen layout)', () => {
  const base = {
    id: 'o1',
    orderNumber: 'CAB-1',
    status: 'PENDING',
    total: 10000,
    depositAmount: 0,
    depositStatus: 'NOT_REQUIRED',
    depositPercent: 0,
    notes: 'Gate code 1234',
    shippingAddress: { city: 'Cairo', governorate: 'Cairo', street: '1 Nile St', phone: '0100' },
    user: { name: 'Mona', phone: '0100' },
  };
  const frozen = {
    handrail: { walls: ['BACK', 'RIGHT'], heightMm: 900 },
    mirror: { wall: 'BACK', offsetMm: 200, widthMm: 700, bottomMm: 960, heightMm: 1000 },
    featurePanel: { wall: 'LEFT', offsetMm: 300, widthMm: 600, optionId: 'fp', led: true },
    skirtingMm: 120,
    walls: {
      BACK: { optionId: 'oak', split: { heightMm: 1000, lowerOptionId: 'steel' }, glass: false },
      RIGHT: { optionId: null, split: null, glass: true },
      ROOF: { optionId: 'oak' }, // never a wall: dropped
    },
    lighting: { temperature: 'WARM', brightness: 70, cove: true },
    cop: { buttons: 'SQUARE', display: 'TFT', braille: true },
    doorFinishOptionId: 'steel',
    skirtingOptionId: 'gone',
    secret: 'not part of the spec',
  };
  const names = new Map([
    ['fp', { name: 'Walnut', nameAr: 'جوز' }],
    ['oak', { name: 'Oak', nameAr: 'بلوط' }],
    ['steel', { name: 'Brushed steel', nameAr: 'استانلس مطفي' }],
  ]);
  const ref = (id: string, name: string | null, nameAr: string | null) => ({ id, name, nameAr });

  it('returns the frozen layout with every option id resolved', () => {
    const view = toManufacturerOrderView(
      { ...base, configSnapshot: { layout: frozen }, cabinDesign: { layout: null } } as any,
      { yourPrice: 9000, revealCustomer: true, optionNames: names },
    );
    expect(view.design.layout).toEqual({
      handrail: { walls: ['BACK', 'RIGHT'], heightMm: 900 },
      mirror: { wall: 'BACK', offsetMm: 200, widthMm: 700, bottomMm: 960, heightMm: 1000 },
      featurePanel: { wall: 'LEFT', offsetMm: 300, widthMm: 600, led: true, finish: ref('fp', 'Walnut', 'جوز') },
      skirtingMm: 120,
      // A deleted option keeps its id; the factory can still ask about it.
      skirtingFinish: ref('gone', null, null),
      doorFinish: ref('steel', 'Brushed steel', 'استانلس مطفي'),
      walls: {
        BACK: {
          finish: ref('oak', 'Oak', 'بلوط'),
          split: { heightMm: 1000, lowerFinish: ref('steel', 'Brushed steel', 'استانلس مطفي') },
          glass: false,
          panels: null,
          rail: null,
        },
        RIGHT: { finish: null, split: null, glass: true, panels: null, rail: null },
      },
      lighting: { temperature: 'WARM', brightness: 70, cove: true },
      cop: { buttons: 'SQUARE', display: 'TFT', braille: true },
      // v2: the legacy single panel is read into the list; the mirror is the only one.
      featurePanels: [
        {
          wall: 'LEFT',
          offsetMm: 300,
          widthMm: 600,
          bottomMm: null,
          heightMm: null,
          led: true,
          ledEdges: { top: false, bottom: false, sides: true },
          finish: ref('fp', 'Walnut', 'جوز'),
        },
      ],
      mirrors: [{ wall: 'BACK', offsetMm: 200, widthMm: 700, bottomMm: 960, heightMm: 1000 }],
      mirrorStyle: null,
      handrailStyle: null,
      ceiling: null,
      floor: null,
      carDoor: null,
      corners: null,
      landing: null,
    });
  });

  it('reads an older layout without the new fields as main finishes and no lighting/panel details', () => {
    const view = toManufacturerOrderView(
      {
        ...base,
        configSnapshot: { layout: { handrail: { walls: [], heightMm: 900 }, mirror: null, featurePanel: null, skirtingMm: 100 } },
        cabinDesign: null,
      } as any,
      { yourPrice: 9000, revealCustomer: true },
    );
    expect(view.design.layout).toEqual({
      handrail: { walls: [], heightMm: 900 },
      mirror: null,
      featurePanel: null,
      skirtingMm: 100,
      skirtingFinish: null,
      doorFinish: null,
      walls: {},
      lighting: null,
      cop: null,
      featurePanels: [],
      mirrors: [],
      mirrorStyle: null,
      handrailStyle: null,
      ceiling: null,
      floor: null,
      carDoor: null,
      corners: null,
      landing: null,
    });
  });

  it("is null for Montra's recommended placement, and the snapshot wins over the design row", () => {
    const frozenNull = toManufacturerOrderView(
      { ...base, configSnapshot: { layout: null }, cabinDesign: { layout: frozen } } as any,
      { yourPrice: 9000, revealCustomer: true },
    );
    expect(frozenNull.design.layout).toBeNull();
    // Placed before the layout was frozen: the (non-draft, so unchanged) design row.
    const legacy = toManufacturerOrderView(
      { ...base, configSnapshot: {}, cabinDesign: { layout: frozen } } as any,
      { yourPrice: 9000, revealCustomer: true, optionNames: names },
    );
    expect(legacy.design.layout?.walls.BACK?.finish).toEqual(ref('oak', 'Oak', 'بلوط'));
  });

  it('shows the build spec on an offer but still hides who the customer is', () => {
    const view = toManufacturerOrderView(
      { ...base, configSnapshot: { layout: frozen, name: "Dad's villa" }, cabinDesign: null } as any,
      { yourPrice: 9000, revealCustomer: false, optionNames: names },
    );
    expect(view.design.layout?.lighting).toEqual({ temperature: 'WARM', brightness: 70, cove: true });
    expect(view.customer).toBeNull();
    expect(view.notes).toBeNull();
    expect(view.shippingAddress).toBeNull();
    expect(view.design.name).toBeNull();
    expect(view.deliveryArea).toEqual({ city: 'Cairo', governorate: 'Cairo' });
    expect(JSON.stringify(view)).not.toContain('not part of the spec');
  });

  it('collects the option ids of many orders for one lookup', () => {
    expect(
      layoutOptionIdsOf([
        { configSnapshot: { layout: frozen } },
        { configSnapshot: {}, cabinDesign: { layout: { featurePanel: { optionId: 'fp' }, doorFinishOptionId: 'x' } } },
        { configSnapshot: { layout: null } },
      ]),
    ).toEqual(['fp', 'oak', 'steel', 'gone', 'x']);
  });
});
