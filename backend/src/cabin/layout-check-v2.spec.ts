import { featurePanelsOf, layoutProblem, mirrorsOf, type LayoutDesign, type LayoutInput } from './layout-check';
import { firstNonWallFinish, layoutFinishRefs, notAWallFinish } from './layout-finishes';

/** Design control v2 at order time: the same error rules as the studio's validateLayout. */
const design = (over: Partial<LayoutDesign> = {}): LayoutDesign => ({
  widthMm: 1100,
  depthMm: 1400,
  heightMm: 2300,
  doorPlacements: [{ wall: 'FRONT', offsetMm: 150, widthMm: 800, heightMm: 2100, opening: 'CENTER' }],
  copPlacement: { wall: 'RIGHT', offsetMm: 100 },
  ...over,
});
const base: LayoutInput = {
  handrail: { walls: ['BACK'], heightMm: 900 },
  mirror: { wall: 'BACK', offsetMm: 200, widthMm: 700, bottomMm: 960, heightMm: 1000 },
  featurePanel: null,
  skirtingMm: 100,
};
const panel = { wall: 'LEFT', offsetMm: 300, widthMm: 400, optionId: null, led: true };

describe('layoutProblem — design control v2', () => {
  it('accepts a full, buildable v2 layout', () => {
    const l: LayoutInput = {
      ...base,
      // A low band, with the second mirror above it on the same span, and a full-height panel beside them.
      featurePanels: [{ ...panel, bottomMm: 100, heightMm: 1300 }, { ...panel, offsetMm: 850, widthMm: 300 }],
      extraMirrors: [{ wall: 'LEFT', offsetMm: 300, widthMm: 400, bottomMm: 1600, heightMm: 500 }],
      mirrorStyle: { shape: 'ROUNDED', radiusMm: 100, frame: 'THIN_STEEL', tint: 'CLEAR' },
      ceiling: { lights: null, dropMm: 150 },
      floor: { borderMm: 200, pattern: 'CHECKER' },
      carDoor: { style: 'PLAIN', vision: { widthMm: 250, heightMm: 600, bottomMm: 1000 } },
      walls: { BACK: { rail: { heightMm: 1000, sizeMm: 80 } } },
    };
    expect(layoutProblem(l, design())).toBeNull();
  });

  it('reads the legacy single panel and the list alike', () => {
    expect(featurePanelsOf({ ...base, featurePanel: panel })).toEqual([panel]);
    expect(featurePanelsOf({ ...base, featurePanel: panel, featurePanels: [] })).toEqual([]);
    expect(mirrorsOf({ ...base, extraMirrors: [base.mirror!] })).toHaveLength(2);
    const overDoor = { ...panel, wall: 'FRONT', offsetMm: 100 };
    expect(layoutProblem({ ...base, featurePanel: overDoor }, design())).toMatch(/crosses a door/);
    expect(layoutProblem({ ...base, featurePanels: [panel, overDoor] }, design())).toMatch(/crosses a door/);
  });

  it('checks a panel band only where it meets a door or the control panel', () => {
    const onCop = { ...panel, wall: 'RIGHT', offsetMm: 100 };
    expect(layoutProblem({ ...base, featurePanels: [onCop] }, design())).toMatch(/covers the control panel/);
    expect(layoutProblem({ ...base, featurePanels: [{ ...onCop, bottomMm: 100, heightMm: 500 }] }, design())).toBeNull();
    const aboveDoor = { ...panel, wall: 'FRONT', offsetMm: 150, bottomMm: 2150, heightMm: 120 };
    expect(layoutProblem({ ...base, featurePanels: [aboveDoor] }, design())).toMatch(/too short/);
  });

  it('refuses overlapping panels, overlapping mirrors and too many of either', () => {
    expect(layoutProblem({ ...base, featurePanels: [panel, { ...panel, offsetMm: 500 }] }, design())).toMatch(/Two feature panels overlap/);
    expect(layoutProblem({ ...base, extraMirrors: [{ ...base.mirror!, offsetMm: 300 }] }, design())).toMatch(/two mirrors overlap/);
    expect(layoutProblem({ ...base, featurePanels: Array(5).fill(panel) }, design())).toMatch(/At most 4/);
    expect(layoutProblem({ ...base, extraMirrors: [base.mirror!, base.mirror!] }, design())).toMatch(/At most 2 mirrors/);
  });

  it('checks every mirror against doors, the panel and glass', () => {
    const second = { wall: 'FRONT', offsetMm: 200, widthMm: 400, bottomMm: 1000, heightMm: 800 };
    expect(layoutProblem({ ...base, extraMirrors: [second] }, design())).toMatch(/mirror covers a door/);
    const glassLeft: LayoutInput = { ...base, walls: { LEFT: { glass: true } } };
    expect(layoutProblem({ ...glassLeft, extraMirrors: [{ ...second, wall: 'LEFT' }] }, design())).toMatch(/mirror cannot go on the glass left wall/);
    expect(layoutProblem({ ...glassLeft, featurePanels: [panel] }, design())).toMatch(/feature panel cannot go on the glass left wall/);
  });

  it("refuses a mirror shape its size can't take", () => {
    expect(layoutProblem({ ...base, mirrorStyle: { shape: 'ROUNDED', radiusMm: 600, frame: 'NONE', tint: 'CLEAR' } }, design())).toMatch(/corner radius/);
    const low = { ...base, mirror: { ...base.mirror!, heightMm: 400 }, mirrorStyle: { shape: 'ARCH', radiusMm: 0, frame: 'NONE', tint: 'CLEAR' } };
    expect(layoutProblem(low, design())).toMatch(/arched mirror/);
  });

  it('keeps a suspended ceiling clear of the door heads, and the floor border to a quarter of the car', () => {
    expect(layoutProblem({ ...base, ceiling: { dropMm: 200 } }, design())).toMatch(/150 mm drop at most/);
    expect(layoutProblem({ ...base, ceiling: { dropMm: 150 } }, design())).toBeNull();
    expect(layoutProblem({ ...base, floor: { borderMm: 280, pattern: 'PLAIN' } }, design())).toMatch(/floor border/);
  });

  it('fits a vision panel inside the narrowest leaf and under the door head', () => {
    const vision = (v: { widthMm: number; heightMm: number; bottomMm: number }) => ({ ...base, carDoor: { style: 'PLAIN', vision: v } });
    expect(layoutProblem(vision({ widthMm: 300, heightMm: 600, bottomMm: 1000 }), design())).toBeNull();
    expect(layoutProblem(vision({ widthMm: 301, heightMm: 600, bottomMm: 1000 }), design())).toMatch(/vision panel/);
    expect(layoutProblem(vision({ widthMm: 200, heightMm: 1000, bottomMm: 1000 }), design())).toMatch(/vision panel/);
    const side3 = design({ doorPlacements: [{ wall: 'FRONT', offsetMm: 100, widthMm: 900, heightMm: 2100, opening: 'SIDE_3' }] });
    expect(layoutProblem(vision({ widthMm: 250, heightMm: 600, bottomMm: 1000 }), side3)).toMatch(/vision panel/);
  });

  it('keeps a mid-rail 200 mm clear of the floor and the ceiling', () => {
    expect(layoutProblem({ ...base, walls: { BACK: { rail: { heightMm: 2200, sizeMm: 80 } } } }, design())).toMatch(/mid-rail on the back wall/);
  });
});

describe('layout finishes — design control v2', () => {
  const W = 'w-ok';
  const F = 'f-ok';
  const layout: LayoutInput = {
    ...base,
    featurePanels: [{ ...panel, optionId: W }],
    walls: { LEFT: { panels: { count: 3, joint: 'STEEL_STRIP', jointOptionId: W }, rail: { heightMm: 1000, sizeMm: 80, optionId: W } } },
    handrailStyle: { profile: 'ROUND', diameterMm: 40, optionId: W, ends: 'OPEN', wrapCorners: false },
    ceiling: { frameOptionId: W, dropMm: 0 },
    floor: { borderMm: 100, borderOptionId: F, pattern: 'PLAIN', sillOptionId: W },
    carDoor: { style: 'PLAIN', frameOptionId: W },
    corners: { profile: 'STEEL_ANGLE', optionId: W },
    landing: { frame: 'WIDE', frameOptionId: W, lop: { style: 'BUTTONS', side: 'RIGHT', heightMm: 1000 }, indicator: 'NONE', wallOptionId: W },
  };

  it('names every v2 finish, the floor border as a floor finish', () => {
    const refs = layoutFinishRefs(layout);
    expect(refs.map((r) => r.label)).toEqual([
      'feature panel 1 finish',
      'left wall joint finish',
      'left wall mid-rail finish',
      'handrail finish',
      'ceiling frame finish',
      'sill finish',
      'door frame finish',
      'corner trim finish',
      'landing frame finish',
      'landing wall finish',
      'floor border finish',
    ]);
    expect(refs.find((r) => r.label === 'floor border finish')).toEqual({ label: 'floor border finish', id: F, slot: 'FLOOR' });
  });

  it('checks wall finishes against the wall group and the border against the floor group', async () => {
    const findMany = jest.fn(async ({ where }: any) => (where.group.renderSlot === 'WALL' ? [{ id: W }] : [{ id: F }]));
    expect(await firstNonWallFinish({ cabinOption: { findMany } } as any, layout)).toBeNull();
    expect(findMany).toHaveBeenCalledTimes(2);
    // A wall finish used as the border (or a floor finish as a rail) is refused.
    const swapped = { ...layout, floor: { ...layout.floor!, borderOptionId: W } };
    const bad = await firstNonWallFinish({ cabinOption: { findMany } } as any, swapped);
    expect(bad).toEqual({ label: 'floor border finish', id: W, slot: 'FLOOR' });
    expect(notAWallFinish(bad!)).toBe('The floor border finish is not a floor finish in the catalog');
    const railFloor = { ...layout, walls: { LEFT: { rail: { heightMm: 1000, sizeMm: 80, optionId: F } } } };
    expect(notAWallFinish((await firstNonWallFinish({ cabinOption: { findMany } } as any, railFloor))!)).toBe(
      'The left wall mid-rail finish is not a wall finish in the catalog',
    );
  });
});
