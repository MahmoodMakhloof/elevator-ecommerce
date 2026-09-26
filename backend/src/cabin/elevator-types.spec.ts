import { ELEVATOR_TYPES, profileFor, designProblem } from './elevator-types';

const door = (o: Partial<any> = {}) => ({ wall: 'FRONT', offsetMm: 100, widthMm: 900, ...o });

describe('elevator types', () => {
  it('defines the four v1 types with sane limits and presets inside them', () => {
    expect(ELEVATOR_TYPES.map((t) => t.code)).toEqual(['PASSENGER', 'BED', 'FREIGHT', 'HOME']);
    for (const t of ELEVATOR_TYPES) {
      expect(t.openings).toContain(t.defaults.opening);
      for (const p of t.sizePresets) {
        expect(p.widthMm).toBeGreaterThanOrEqual(t.limits.minWidthMm);
        expect(p.widthMm).toBeLessThanOrEqual(t.limits.maxWidthMm);
        expect(p.depthMm).toBeGreaterThanOrEqual(t.limits.minDepthMm);
        expect(p.depthMm).toBeLessThanOrEqual(t.limits.maxDepthMm);
      }
    }
  });

  it('falls back to PASSENGER for unknown or missing types', () => {
    expect(profileFor(undefined).code).toBe('PASSENGER');
    expect(profileFor('ROCKET').code).toBe('PASSENGER');
  });

  it('accepts a normal passenger cabin', () => {
    expect(designProblem({ widthMm: 1100, depthMm: 1400, heightMm: 2300, doorPlacements: [door()] })).toBeNull();
  });

  it('names the field and the range when a dimension is out of range', () => {
    const p = designProblem({ elevatorType: 'HOME', widthMm: 2000, depthMm: 1200, heightMm: 2200, doorPlacements: [door({ widthMm: 800 })] });
    expect(p).toMatch(/width/i);
    expect(p).toMatch(/700.*1400/);
  });

  it('rejects too many doors, a door opening not allowed for the type, and a too-wide door', () => {
    const base = { elevatorType: 'HOME', widthMm: 1000, depthMm: 1250, heightMm: 2200 };
    expect(designProblem({ ...base, doorPlacements: [door({ widthMm: 800, opening: 'VERTICAL_BIPARTING' })] })).toMatch(/opening/i);
    expect(designProblem({ ...base, doorPlacements: [door({ widthMm: 1200 })] })).toMatch(/door width/i);
    expect(designProblem({ ...base, doorPlacements: [1, 2, 3, 4].map((i) => door({ widthMm: 700, wall: ['FRONT', 'BACK', 'LEFT', 'RIGHT'][i - 1] })) })).toMatch(/doors/i);
  });

  it('rejects a door taller than the cabin allows', () => {
    expect(designProblem({ widthMm: 1100, depthMm: 1400, heightMm: 2200, doorPlacements: [door({ heightMm: 2150 })] })).toMatch(/door height/i);
  });

  it('ignores a missing opening (old clients)', () => {
    expect(designProblem({ elevatorType: 'FREIGHT', widthMm: 1400, depthMm: 2400, heightMm: 2300, doorPlacements: [door({ widthMm: 1300 })] })).toBeNull();
  });
});
