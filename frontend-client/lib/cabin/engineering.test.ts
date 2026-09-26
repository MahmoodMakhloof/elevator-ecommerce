import { describe, expect, it } from 'vitest';
import { maxAreaForLoad, minAreaForPersons, personsForLoad, recommendedLoadForArea, evaluateDesign } from './engineering';

describe('EN 81-20 tables', () => {
  it('returns exact Table 6 rows', () => {
    expect(maxAreaForLoad(630)).toBe(1.66);
    expect(maxAreaForLoad(1000)).toBe(2.4);
    expect(maxAreaForLoad(2500)).toBe(5.0);
  });
  it('interpolates between rows and extends beyond 2500 kg by 0.16 m²/100 kg', () => {
    expect(maxAreaForLoad(3000)).toBeCloseTo(5.8, 5);
    const mid = maxAreaForLoad(700);
    expect(mid).toBeGreaterThan(1.75);
    expect(mid).toBeLessThan(1.9);
  });
  it('Table 7 persons and min area', () => {
    expect(personsForLoad(630)).toBe(8);
    expect(minAreaForPersons(8)).toBe(1.45);
    expect(minAreaForPersons(22)).toBeCloseTo(3.13 + 2 * 0.115, 5);
  });
  it('recommends the smallest load whose max area covers the car', () => {
    expect(recommendedLoadForArea(1.54)).toBe(600);
    expect(recommendedLoadForArea(0)).toBe(100);
  });
});

describe('evaluateDesign', () => {
  const base = { elevatorType: 'PASSENGER' as const, widthMm: 1100, depthMm: 1400, heightMm: 2300, ratedLoadKg: 630, doors: [{ widthMm: 800, heightMm: 2100 }] };
  it('is ok for a standard 630 kg car', () => {
    const s = evaluateDesign(base);
    expect(s.worst).toBe('ok');
    expect(s.areaM2).toBeCloseTo(1.54, 2);
    expect(s.persons).toBe(8);
  });
  it('errors when the car is too big for its rated load', () => {
    expect(evaluateDesign({ ...base, widthMm: 2000, depthMm: 1400 }).checks.find((c) => c.code === 'AREA_OVER_LOAD')?.level).toBe('error');
  });
  it('only warns for freight over Table 6', () => {
    expect(evaluateDesign({ ...base, elevatorType: 'FREIGHT', widthMm: 2000, depthMm: 3000, ratedLoadKg: 1000 }).checks.find((c) => c.code === 'AREA_OVER_LOAD')?.level).toBe('warning');
  });
  it('uses the recommended load when none is given', () => {
    expect(evaluateDesign({ ...base, ratedLoadKg: null }).persons).toBe(8);
  });
  it('errors on a door too tall for the cabin and warns on a short bed-lift car', () => {
    expect(evaluateDesign({ ...base, doors: [{ widthMm: 800, heightMm: 2250 }] }).worst).toBe('error');
    expect(evaluateDesign({ ...base, elevatorType: 'BED', widthMm: 1200, depthMm: 2000, ratedLoadKg: 1275 }).checks.some((c) => c.code === 'BED_DEPTH')).toBe(true);
  });
  it('never returns NaN for zero input', () => {
    const s = evaluateDesign({ ...base, widthMm: 0, depthMm: 0 });
    expect(Number.isNaN(s.areaM2)).toBe(false);
  });
});
