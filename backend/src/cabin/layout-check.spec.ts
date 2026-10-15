import { layoutProblem, type LayoutDesign, type LayoutInput } from './layout-check';

// 1100 × 1400 × 2300 car, one 800 mm door centred on the front wall.
const design = (over: Partial<LayoutDesign> = {}): LayoutDesign => ({
  widthMm: 1100,
  depthMm: 1400,
  heightMm: 2300,
  doorPlacements: [{ wall: 'FRONT', offsetMm: 150, widthMm: 800, heightMm: 2100 }],
  copPlacement: null,
  ...over,
});

const good: LayoutInput = {
  handrail: { walls: ['RIGHT'], heightMm: 900 },
  mirror: { wall: 'BACK', offsetMm: 200, widthMm: 700, bottomMm: 960, heightMm: 1000 },
  featurePanel: { wall: 'LEFT', offsetMm: 300, widthMm: 600, optionId: null },
};

describe('layoutProblem', () => {
  it('accepts no layout (Montra default) and a buildable one', () => {
    expect(layoutProblem(null, design())).toBeNull();
    expect(layoutProblem(undefined, design())).toBeNull();
    expect(layoutProblem(good, design())).toBeNull();
  });

  it('refuses a mirror over the door, but not one above the door head', () => {
    const onDoor = { ...good, mirror: { wall: 'FRONT', offsetMm: 200, widthMm: 600, bottomMm: 960, heightMm: 900 } };
    expect(layoutProblem(onDoor, design())).toMatch(/mirror covers a door/);
    const aboveHead = { ...good, mirror: { wall: 'FRONT', offsetMm: 200, widthMm: 600, bottomMm: 2100, heightMm: 150 } };
    expect(layoutProblem(aboveHead, design())).toBeNull();
  });

  it('refuses a mirror that leaves its wall or the cabin', () => {
    expect(layoutProblem({ ...good, mirror: { ...good.mirror!, offsetMm: 600 } }, design())).toMatch(/does not fit/);
    expect(layoutProblem({ ...good, mirror: { ...good.mirror!, offsetMm: -10 } }, design())).toMatch(/does not fit/);
    expect(layoutProblem({ ...good, mirror: { ...good.mirror!, bottomMm: 1500, heightMm: 1000 } }, design())).toMatch(/taller/);
  });

  it('checks the control panel only when the customer placed it', () => {
    const cop = { wall: 'BACK' as const, offsetMm: 400 };
    expect(layoutProblem(good, design())).toBeNull();
    expect(layoutProblem(good, design({ copPlacement: cop }))).toMatch(/mirror covers the control panel/);
    const panelOverCop = { ...good, mirror: null, featurePanel: { wall: 'BACK', offsetMm: 300, widthMm: 500 } };
    expect(layoutProblem(panelOverCop, design({ copPlacement: cop }))).toMatch(/feature panel covers the control panel/);
  });

  it('refuses a feature panel across a door and a mirror over the feature panel', () => {
    expect(layoutProblem({ ...good, featurePanel: { wall: 'FRONT', offsetMm: 0, widthMm: 300 } }, design())).toMatch(
      /feature panel crosses a door/,
    );
    expect(layoutProblem({ ...good, featurePanel: { wall: 'BACK', offsetMm: 600, widthMm: 400 } }, design())).toMatch(
      /overlaps the feature panel/,
    );
  });

  it('refuses a handrail on a wall a door fills, and keeps the studio clearance', () => {
    const wideDoor = design({ doorPlacements: [{ wall: 'FRONT', offsetMm: 100, widthMm: 900 }] });
    expect(layoutProblem({ handrail: { walls: ['FRONT'], heightMm: 900 } }, wideDoor)).toMatch(/No room for a handrail on the front/);
    // Mirror edge exactly 80 mm clear of the door jamb is fine; 79 mm is not.
    const side = design({ doorPlacements: [{ wall: 'LEFT', offsetMm: 0, widthMm: 600 }] });
    const at = (offsetMm: number) => ({ mirror: { wall: 'LEFT', offsetMm, widthMm: 500, bottomMm: 960, heightMm: 900 } });
    expect(layoutProblem(at(680), side)).toBeNull();
    expect(layoutProblem(at(679), side)).toMatch(/covers a door/);
  });
});

describe('layoutProblem — per-wall treatment', () => {
  const plain: LayoutInput = { handrail: { walls: [], heightMm: 900 }, mirror: null, featurePanel: null };

  it('accepts a glass wall with no door, panel or fixture on it, and a handrail on its frame', () => {
    const glass = { ...plain, handrail: { walls: ['BACK'], heightMm: 900 }, walls: { BACK: { glass: true } } };
    expect(layoutProblem(glass, design({ copPlacement: { wall: 'FRONT', offsetMm: 0 } }))).toBeNull();
  });

  it('refuses a glass wall that has a door or the control panel', () => {
    expect(layoutProblem({ ...plain, walls: { FRONT: { glass: true } } }, design())).toMatch(
      /front wall cannot be glass — it has a door/,
    );
    expect(
      layoutProblem({ ...plain, walls: { RIGHT: { glass: true } } }, design({ copPlacement: { wall: 'RIGHT', offsetMm: 100 } })),
    ).toMatch(/right wall cannot be glass — the control panel is on it/);
  });

  it('refuses a mirror or a feature panel on a glass wall', () => {
    expect(layoutProblem({ ...good, walls: { BACK: { glass: true } } }, design())).toMatch(
      /mirror cannot go on the glass back wall/,
    );
    expect(layoutProblem({ ...good, walls: { LEFT: { glass: true } } }, design())).toMatch(
      /feature panel cannot go on the glass left wall/,
    );
  });

  it('keeps a two-tone line 300 mm clear of the floor and the ceiling', () => {
    const split = (heightMm: number) => ({ ...plain, walls: { BACK: { optionId: null, split: { heightMm, lowerOptionId: null }, glass: false } } });
    // 2300 mm car: 300..2000 is fine.
    expect(layoutProblem(split(300), design())).toBeNull();
    expect(layoutProblem(split(2000), design())).toBeNull();
    expect(layoutProblem(split(299), design())).toMatch(/two-tone line on the back wall must be between 300 and 2000 mm/);
    expect(layoutProblem(split(2001), design())).toMatch(/between 300 and 2000/);
  });

  it('ignores the split of a glass wall, and walls left to the main finish', () => {
    const glassSplit = { ...plain, walls: { BACK: { glass: true, split: { heightMm: 50, lowerOptionId: null } }, LEFT: null } };
    expect(layoutProblem(glassSplit, design())).toBeNull();
    expect(layoutProblem({ ...good, walls: {} }, design())).toBeNull();
    expect(layoutProblem({ ...good, walls: null }, design())).toBeNull();
  });
});
