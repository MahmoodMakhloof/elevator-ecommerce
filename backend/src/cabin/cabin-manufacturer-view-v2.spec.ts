import { layoutOptionIdsOf, toFactoryLayout, toManufacturerOrderView } from './cabin-manufacturer-view';

/** Design control v2 on the factory's build spec: every new field, option ids resolved. */
describe('toManufacturerOrderView build spec — design control v2', () => {
  const base = {
    id: 'o1',
    orderNumber: 'CAB-1',
    status: 'PENDING',
    total: 10000,
    depositAmount: 0,
    depositStatus: 'NOT_REQUIRED',
    depositPercent: 0,
    notes: null,
    shippingAddress: null,
    user: null,
  };
  const frozen = {
    handrail: { walls: ['BACK', 'LEFT'], heightMm: 900 },
    mirror: { wall: 'BACK', offsetMm: 200, widthMm: 600, bottomMm: 1000, heightMm: 1100 },
    featurePanel: null,
    skirtingMm: 100,
    walls: {
      BACK: {
        optionId: null,
        split: null,
        glass: false,
        panels: { count: 4, widthMm: null, joint: 'STEEL_STRIP', jointOptionId: 'gold' },
        rail: { heightMm: 1000, sizeMm: 80, optionId: 'gold' },
      },
    },
    featurePanels: [
      { wall: 'LEFT', offsetMm: 120, widthMm: 250, optionId: 'oak', led: true, bottomMm: 900, heightMm: 1000, ledEdges: { top: true, bottom: true, sides: false } },
      { wall: 'RIGHT', offsetMm: 900, widthMm: 300, optionId: null, led: false },
    ],
    extraMirrors: [{ wall: 'LEFT', offsetMm: 500, widthMm: 500, bottomMm: 1000, heightMm: 1100 }],
    mirrorStyle: { shape: 'ARCH', radiusMm: 0, frame: 'BRONZE', tint: 'GREY' },
    handrailStyle: { profile: 'DOUBLE_TUBE', diameterMm: 38, optionId: 'gold', ends: 'RETURN_TO_WALL', wrapCorners: true },
    ceiling: { lights: { layout: 'LINEAR', rows: 2, cols: 2, count: 3, direction: 'ALONG_DEPTH', spotDiameterMm: 80 }, frameOptionId: 'gold', dropMm: 120 },
    floor: { borderMm: 120, borderOptionId: 'granite', pattern: 'CHECKER', sillOptionId: 'gold' },
    carDoor: { style: 'HAIRLINE_ETCHED', vision: { widthMm: 150, heightMm: 600, bottomMm: 1000 }, frameOptionId: 'gold' },
    corners: { profile: 'ROUNDED_TRIM', optionId: 'gold' },
    landing: { frame: 'PORTAL', frameOptionId: 'gold', lop: { style: 'TOUCH', side: 'LEFT', heightMm: 1000 }, indicator: 'DISPLAY', wallOptionId: 'oak' },
  };
  const names = new Map([
    ['gold', { name: 'Gold PVD', nameAr: 'ذهبي' }],
    ['oak', { name: 'Oak', nameAr: 'بلوط' }],
    ['granite', { name: 'Black granite', nameAr: 'جرانيت أسود' }],
  ]);
  const gold = { id: 'gold', name: 'Gold PVD', nameAr: 'ذهبي' };
  const oak = { id: 'oak', name: 'Oak', nameAr: 'بلوط' };

  it('resolves every v2 option id for the batch lookup', () => {
    expect(layoutOptionIdsOf([{ configSnapshot: { layout: frozen } }]).sort()).toEqual(['gold', 'granite', 'oak']);
  });

  it('returns every v2 field, resolved, alongside the v1 ones', () => {
    const view = toManufacturerOrderView({ ...base, configSnapshot: { layout: frozen }, cabinDesign: null } as any, {
      yourPrice: 9000,
      revealCustomer: false,
      optionNames: names,
    });
    const l = view.design.layout!;
    expect(l.walls.BACK).toEqual({
      finish: null,
      split: null,
      glass: false,
      panels: { count: 4, widthMm: null, joint: 'STEEL_STRIP', jointFinish: gold },
      rail: { heightMm: 1000, sizeMm: 80, finish: gold },
    });
    expect(l.featurePanels).toEqual([
      { wall: 'LEFT', offsetMm: 120, widthMm: 250, bottomMm: 900, heightMm: 1000, led: true, ledEdges: { top: true, bottom: true, sides: false }, finish: oak },
      { wall: 'RIGHT', offsetMm: 900, widthMm: 300, bottomMm: null, heightMm: null, led: false, ledEdges: { top: false, bottom: false, sides: false }, finish: null },
    ]);
    // Older portals read the first panel and the first mirror.
    expect(l.featurePanel).toEqual({ wall: 'LEFT', offsetMm: 120, widthMm: 250, led: true, finish: oak });
    expect(l.mirrors).toHaveLength(2);
    expect(l.mirrors[1]).toEqual({ wall: 'LEFT', offsetMm: 500, widthMm: 500, bottomMm: 1000, heightMm: 1100 });
    expect(l.mirrorStyle).toEqual({ shape: 'ARCH', radiusMm: 0, frame: 'BRONZE', tint: 'GREY' });
    expect(l.handrailStyle).toEqual({ profile: 'DOUBLE_TUBE', diameterMm: 38, finish: gold, ends: 'RETURN_TO_WALL', wrapCorners: true });
    expect(l.ceiling).toEqual({
      lights: { layout: 'LINEAR', rows: 2, cols: 2, count: 3, direction: 'ALONG_DEPTH', spotDiameterMm: 80 },
      frameFinish: gold,
      dropMm: 120,
    });
    expect(l.floor).toEqual({ borderMm: 120, borderFinish: { id: 'granite', name: 'Black granite', nameAr: 'جرانيت أسود' }, pattern: 'CHECKER', sillFinish: gold });
    expect(l.carDoor).toEqual({ style: 'HAIRLINE_ETCHED', vision: { widthMm: 150, heightMm: 600, bottomMm: 1000 }, frameFinish: gold });
    expect(l.corners).toEqual({ profile: 'ROUNDED_TRIM', finish: gold });
    expect(l.landing).toEqual({ frame: 'PORTAL', frameFinish: gold, lop: { style: 'TOUCH', side: 'LEFT', heightMm: 1000 }, indicator: 'DISPLAY', wallFinish: oak });
  });

  it('never leaks unknown keys from the frozen layout', () => {
    const l = toFactoryLayout({ ...frozen, landing: { ...frozen.landing, secret: 'x' }, extra: 1 } as any)!;
    expect(Object.keys(l.landing!)).toEqual(['frame', 'frameFinish', 'lop', 'indicator', 'wallFinish']);
    expect((l as any).extra).toBeUndefined();
  });
});
