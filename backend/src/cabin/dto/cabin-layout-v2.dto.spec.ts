import { dtoErrors, validateAs } from '../../../test/helpers/validate-dto';
import { CabinMarketQuoteDto, CreateStandardCabinDesignDto, UpdateStandardCabinDesignDto } from './cabin-standard-catalog.dto';

/**
 * Montra Studio design control v2 (Pro depth): wall panelisation and mid-rails,
 * several feature panels and mirrors, mirror / handrail styles, ceiling, floor,
 * car door, corners and the landing. Every field is optional; the global pipe
 * (whitelist + forbidNonWhitelisted) runs exactly as a request would.
 */
const A = '3f1e4e2a-6a1e-4a4e-9b3a-2c9f9e0d1a2b';
const B = '9b2d7c1e-1f4a-4c3b-8a2e-5d6f7a8b9c0d';

const base = { handrail: { walls: ['BACK'], heightMm: 900 }, mirror: null, featurePanel: null, skirtingMm: 100 };
const panel = { wall: 'BACK', offsetMm: 200, widthMm: 400, optionId: A, led: true };

export const fullV2 = {
  ...base,
  mirror: { wall: 'BACK', offsetMm: 200, widthMm: 600, bottomMm: 1000, heightMm: 1100 },
  walls: {
    BACK: {
      optionId: null,
      split: null,
      glass: false,
      panels: { count: 4, widthMm: null, joint: 'V_GROOVE', jointOptionId: null },
      rail: { heightMm: 1000, sizeMm: 80, optionId: A },
    },
    LEFT: { panels: { count: 3, widthMm: 450, joint: 'STEEL_STRIP', jointOptionId: B } },
  },
  featurePanels: [
    panel,
    { ...panel, wall: 'LEFT', bottomMm: 900, heightMm: 1000, ledEdges: { top: true, bottom: false, sides: true } },
  ],
  extraMirrors: [{ wall: 'LEFT', offsetMm: 300, widthMm: 500, bottomMm: 1000, heightMm: 1100 }],
  mirrorStyle: { shape: 'ARCH', radiusMm: 80, frame: 'BRONZE', tint: 'GREY' },
  handrailStyle: { profile: 'DOUBLE_TUBE', diameterMm: 38, optionId: A, ends: 'RETURN_TO_WALL', wrapCorners: true },
  ceiling: { lights: { layout: 'SPOTS', rows: 3, cols: 2, count: 2, direction: 'ALONG_DEPTH', spotDiameterMm: 90 }, frameOptionId: A, dropMm: 120 },
  floor: { borderMm: 120, borderOptionId: B, pattern: 'CHECKER', sillOptionId: A },
  carDoor: { style: 'HAIRLINE_ETCHED', vision: { widthMm: 150, heightMm: 600, bottomMm: 1000 }, frameOptionId: A },
  corners: { profile: 'ROUNDED_TRIM', optionId: A },
  landing: { frame: 'PORTAL', frameOptionId: A, lop: { style: 'TOUCH', side: 'LEFT', heightMm: 1000 }, indicator: 'DISPLAY', wallOptionId: B },
};

const errorsFor = (layout: unknown) => dtoErrors(CreateStandardCabinDesignDto, { widthMm: 1400, depthMm: 1100, heightMm: 2300, layout });
const joined = async (layout: unknown) => (await errorsFor(layout)).join(' | ');

describe('CabinLayoutDto — design control v2 fields', () => {
  it('accepts every v2 field, null for each, and still the v1 / older layouts', async () => {
    expect(await errorsFor(fullV2)).toEqual([]);
    expect(
      await errorsFor({ ...base, mirrorStyle: null, handrailStyle: null, ceiling: null, floor: null, carDoor: null, corners: null, landing: null }),
    ).toEqual([]);
    expect(await errorsFor({ ...base, featurePanels: [], extraMirrors: [] })).toEqual([]);
    expect(await errorsFor(base)).toEqual([]);
    // The legacy single panel is still accepted next to (or instead of) the list.
    expect(await errorsFor({ ...base, featurePanel: panel })).toEqual([]);
    expect(await dtoErrors(UpdateStandardCabinDesignDto, { layout: fullV2 })).toEqual([]);
    expect(
      await dtoErrors(CabinMarketQuoteDto, { widthMm: 1400, depthMm: 1100, heightMm: 2300, doorPlacements: [], optionIds: [], layout: fullV2 }),
    ).not.toContainEqual(expect.stringMatching(/layout/));
  });

  it('keeps the values and rounds dragged millimetres', async () => {
    const dto = await validateAs(CreateStandardCabinDesignDto, {
      widthMm: 1400,
      depthMm: 1100,
      heightMm: 2300,
      layout: { ...fullV2, ceiling: { ...fullV2.ceiling, dropMm: 120.4 } },
    });
    expect(dto.layout!.ceiling!.dropMm).toBe(120);
    expect(dto.layout!.featurePanels![1].ledEdges).toEqual({ top: true, bottom: false, sides: true });
    expect(dto.layout!.landing!.lop).toEqual({ style: 'TOUCH', side: 'LEFT', heightMm: 1000 });
    expect(dto.layout!.walls!.LEFT!.panels!.joint).toBe('STEEL_STRIP');
  });

  it('rejects unknown keys anywhere in the new fields (forbidNonWhitelisted)', async () => {
    expect(await joined({ ...base, landing: { ...fullV2.landing, colour: 'red' } })).toMatch(/colour should not exist/);
    expect(await joined({ ...base, landing: { ...fullV2.landing, lop: { ...fullV2.landing.lop, beep: true } } })).toMatch(/beep should not exist/);
    expect(await joined({ ...base, walls: { BACK: { panels: { ...fullV2.walls.BACK.panels, gap: 3 } } } })).toMatch(/gap should not exist/);
    expect(await joined({ ...base, featurePanels: [{ ...panel, ledEdges: { top: true, bottom: true, sides: true, glow: 1 } }] })).toMatch(/glow should not exist/);
    expect(await joined({ ...base, ceiling: { ...fullV2.ceiling, lights: { ...fullV2.ceiling.lights, kelvin: 3000 } } })).toMatch(/kelvin should not exist/);
    expect(await joined({ ...base, shelf: { wall: 'BACK' } })).toMatch(/shelf should not exist/);
  });

  it('rejects values outside each enum and range', async () => {
    expect(await joined({ ...base, walls: { BACK: { panels: { count: 9, joint: 'FLUSH' } } } })).toMatch(/count must not be greater than 8/);
    expect(await joined({ ...base, walls: { BACK: { panels: { count: 2, widthMm: 150, joint: 'FLUSH' } } } })).toMatch(/widthMm must not be less than 200/);
    expect(await joined({ ...base, walls: { BACK: { panels: { count: 2, joint: 'WAVY' } } } })).toMatch(/joint must be one of/);
    expect(await joined({ ...base, walls: { BACK: { rail: { heightMm: 1000, sizeMm: 300 } } } })).toMatch(/sizeMm must not be greater than 200/);
    expect(await joined({ ...base, mirrorStyle: { ...fullV2.mirrorStyle, shape: 'OVAL' } })).toMatch(/shape must be one of/);
    expect(await joined({ ...base, mirrorStyle: { ...fullV2.mirrorStyle, radiusMm: 301 } })).toMatch(/radiusMm must not be greater than 300/);
    expect(await joined({ ...base, handrailStyle: { ...fullV2.handrailStyle, diameterMm: 70 } })).toMatch(/diameterMm must not be greater than 60/);
    expect(await joined({ ...base, handrailStyle: { ...fullV2.handrailStyle, ends: 'SPIRAL' } })).toMatch(/ends must be one of/);
    expect(await joined({ ...base, ceiling: { ...fullV2.ceiling, dropMm: 301 } })).toMatch(/dropMm must not be greater than 300/);
    expect(await joined({ ...base, ceiling: { ...fullV2.ceiling, lights: { ...fullV2.ceiling.lights, rows: 7 } } })).toMatch(/rows must not be greater than 6/);
    expect(await joined({ ...base, floor: { ...fullV2.floor, pattern: 'HERRINGBONE' } })).toMatch(/pattern must be one of/);
    expect(await joined({ ...base, floor: { ...fullV2.floor, borderMm: 400 } })).toMatch(/borderMm must not be greater than 300/);
    expect(await joined({ ...base, carDoor: { ...fullV2.carDoor, style: 'MIRROR' } })).toMatch(/style must be one of/);
    expect(await joined({ ...base, corners: { profile: 'BEVEL' } })).toMatch(/profile must be one of/);
    expect(await joined({ ...base, landing: { ...fullV2.landing, frame: 'ARCH' } })).toMatch(/frame must be one of/);
    expect(await joined({ ...base, landing: { ...fullV2.landing, lop: { ...fullV2.landing.lop, heightMm: 1300 } } })).toMatch(/heightMm must not be greater than 1200/);
    expect((await errorsFor({ ...base, landing: { frame: 'WIDE', indicator: 'NONE' } })).length).toBeGreaterThan(0);
  });

  it('caps the lists: four feature panels, one extra mirror', async () => {
    expect(await joined({ ...base, featurePanels: Array(5).fill(panel) })).toMatch(/featurePanels must contain no more than 4/);
    expect(await joined({ ...base, extraMirrors: Array(2).fill(fullV2.extraMirrors[0]) })).toMatch(/extraMirrors must contain no more than 1/);
    expect((await errorsFor({ ...base, featurePanels: panel })).length).toBeGreaterThan(0);
  });

  it('rejects option ids that are not UUIDs', async () => {
    expect(await joined({ ...base, floor: { ...fullV2.floor, borderOptionId: 'marble' } })).toMatch(/borderOptionId must be a UUID/);
    expect(await joined({ ...base, landing: { ...fullV2.landing, wallOptionId: 'oak' } })).toMatch(/wallOptionId must be a UUID/);
    expect(await joined({ ...base, walls: { BACK: { rail: { heightMm: 1000, sizeMm: 80, optionId: 'gold' } } } })).toMatch(/optionId must be a UUID/);
  });
});
