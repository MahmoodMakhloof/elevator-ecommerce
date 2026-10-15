import { dtoErrors, validateAs } from '../../../test/helpers/validate-dto';
import { CreateStandardCabinDesignDto, UpdateStandardCabinDesignDto } from './cabin-standard-catalog.dto';

/**
 * Montra Studio design control v1: the layout's per-wall treatment, lighting,
 * control-panel details and door/skirting finishes. Every field is optional, so
 * a design saved before them stays valid; run through the global pipe
 * (whitelist + forbidNonWhitelisted) exactly as a request would be.
 */
const A = '3f1e4e2a-6a1e-4a4e-9b3a-2c9f9e0d1a2b';
const B = '9b2d7c1e-1f4a-4c3b-8a2e-5d6f7a8b9c0d';

const base = {
  handrail: { walls: ['BACK'], heightMm: 900 },
  mirror: null,
  featurePanel: null,
  skirtingMm: 100,
};

const full = {
  ...base,
  walls: {
    BACK: { optionId: A, split: { heightMm: 1000, lowerOptionId: B }, glass: false },
    LEFT: { optionId: null, split: null, glass: true },
  },
  lighting: { temperature: 'WARM', brightness: 80, cove: true },
  cop: { buttons: 'ROUND', display: 'TFT', braille: true },
  doorFinishOptionId: A,
  skirtingOptionId: null,
};

const errorsFor = (layout: unknown) =>
  dtoErrors(CreateStandardCabinDesignDto, { widthMm: 1400, depthMm: 1100, heightMm: 2300, layout });

describe('CabinLayoutDto — design control v1 fields', () => {
  it('accepts a layout without any of the new fields (older designs)', async () => {
    expect(await errorsFor(base)).toEqual([]);
  });

  it('accepts every new field, and null for each', async () => {
    expect(await errorsFor(full)).toEqual([]);
    expect(
      await errorsFor({ ...base, walls: null, lighting: null, cop: null, doorFinishOptionId: null, skirtingOptionId: null }),
    ).toEqual([]);
    expect(await errorsFor({ ...base, walls: {} })).toEqual([]);
    expect(await errorsFor({ ...base, walls: { FRONT: { optionId: A } } })).toEqual([]);
  });

  it('keeps the values and rounds a dragged split height', async () => {
    const dto = await validateAs(CreateStandardCabinDesignDto, {
      widthMm: 1400,
      depthMm: 1100,
      heightMm: 2300,
      layout: { ...full, walls: { BACK: { optionId: A, split: { heightMm: 1000.4, lowerOptionId: B }, glass: false } } },
    });
    expect(dto.layout!.walls!.BACK!.split!.heightMm).toBe(1000);
    expect(dto.layout!.lighting).toEqual({ temperature: 'WARM', brightness: 80, cove: true });
    expect(dto.layout!.cop).toEqual({ buttons: 'ROUND', display: 'TFT', braille: true });
  });

  it('works on a PATCH too', async () => {
    expect(await dtoErrors(UpdateStandardCabinDesignDto, { layout: full })).toEqual([]);
  });

  it('rejects a key that is not a wall, and unknown fields anywhere', async () => {
    expect((await errorsFor({ ...base, walls: { ROOF: { optionId: A } } })).join()).toMatch(/ROOF should not exist/);
    expect((await errorsFor({ ...base, walls: { BACK: { optionId: A, colour: 'red' } } })).join()).toMatch(
      /colour should not exist/,
    );
    expect((await errorsFor({ ...base, lighting: { ...full.lighting, kelvin: 3000 } })).join()).toMatch(
      /kelvin should not exist/,
    );
    expect((await errorsFor({ ...base, cop: { ...full.cop, colour: 'red' } })).join()).toMatch(/colour should not exist/);
    expect((await errorsFor({ ...base, ceilingOptionId: A })).join()).toMatch(/ceilingOptionId should not exist/);
  });

  it('rejects walls given as an array or a string', async () => {
    expect((await errorsFor({ ...base, walls: [] })).length).toBeGreaterThan(0);
    expect((await errorsFor({ ...base, walls: 'BACK' })).length).toBeGreaterThan(0);
    expect((await errorsFor({ ...base, walls: { BACK: 'glass' } })).length).toBeGreaterThan(0);
  });

  it('rejects bad option ids', async () => {
    expect((await errorsFor({ ...base, walls: { BACK: { optionId: 'oak' } } })).join()).toMatch(/optionId must be a UUID/);
    expect(
      (await errorsFor({ ...base, walls: { BACK: { split: { heightMm: 1000, lowerOptionId: 'oak' } } } })).join(),
    ).toMatch(/lowerOptionId must be a UUID/);
    expect((await errorsFor({ ...base, doorFinishOptionId: 'oak' })).join()).toMatch(/doorFinishOptionId must be a UUID/);
    expect((await errorsFor({ ...base, skirtingOptionId: 7 })).join()).toMatch(/skirtingOptionId must be a UUID/);
  });

  it('rejects a split band outside 300 mm of the floor, or without a height', async () => {
    expect((await errorsFor({ ...base, walls: { BACK: { split: { heightMm: 299, lowerOptionId: null } } } })).join()).toMatch(
      /heightMm must not be less than 300/,
    );
    expect((await errorsFor({ ...base, walls: { BACK: { split: { heightMm: 3201, lowerOptionId: null } } } })).join()).toMatch(
      /heightMm must not be greater than 3200/,
    );
    expect((await errorsFor({ ...base, walls: { BACK: { split: { lowerOptionId: null } } } })).length).toBeGreaterThan(0);
  });

  it('rejects a glass flag that is not a boolean', async () => {
    expect((await errorsFor({ ...base, walls: { BACK: { glass: 'yes' } } })).join()).toMatch(/glass must be a boolean/);
  });

  it('rejects bad lighting', async () => {
    const lighting = (over: Record<string, unknown>) => errorsFor({ ...base, lighting: { ...full.lighting, ...over } });
    expect((await lighting({ temperature: 'HOT' })).join()).toMatch(/temperature must be one of/);
    expect((await lighting({ brightness: 29 })).join()).toMatch(/brightness must not be less than 30/);
    expect((await lighting({ brightness: 101 })).join()).toMatch(/brightness must not be greater than 100/);
    expect((await lighting({ cove: 'maybe' })).join()).toMatch(/cove must be a boolean/);
    expect((await errorsFor({ ...base, lighting: { temperature: 'WARM' } })).length).toBeGreaterThan(0);
  });

  it('rejects bad control-panel details', async () => {
    const cop = (over: Record<string, unknown>) => errorsFor({ ...base, cop: { ...full.cop, ...over } });
    expect((await cop({ buttons: 'TRIANGLE' })).join()).toMatch(/buttons must be one of/);
    expect((await cop({ display: 'OLED' })).join()).toMatch(/display must be one of/);
    expect((await cop({ braille: 1 })).join()).toMatch(/braille must be a boolean/);
  });
});
