import { distanceKm, distancesFrom, haversineKm } from './distance';

// Region centres as seeded (docs/GEOGRAPHY.md): Cairo, Giza, Alexandria, Monufia.
const CAIRO = { latitude: 30.0444, longitude: 31.2357 };
const GIZA = { latitude: 30.0131, longitude: 31.2089 };
const ALEX = { latitude: 31.2001, longitude: 29.9187 };

describe('geo distance', () => {
  it('Cairo ↔ Alexandria is about 180 km (rounded to whole km)', () => {
    const km = distanceKm(CAIRO, ALEX)!;
    expect(Number.isInteger(km)).toBe(true);
    expect(km).toBeGreaterThanOrEqual(175);
    expect(km).toBeLessThanOrEqual(185);
  });

  it('is symmetric and 0 for the same point', () => {
    expect(distanceKm(CAIRO, GIZA)).toBe(distanceKm(GIZA, CAIRO));
    expect(distanceKm(CAIRO, CAIRO)).toBe(0);
    expect(distanceKm(CAIRO, GIZA)).toBe(4);
  });

  it('null when a side has no coordinates or invalid ones', () => {
    expect(distanceKm(CAIRO, null)).toBeNull();
    expect(distanceKm(undefined, CAIRO)).toBeNull();
    expect(distanceKm(CAIRO, { latitude: null, longitude: 31 })).toBeNull();
    expect(distanceKm(CAIRO, { latitude: 91, longitude: 31 })).toBeNull();
    expect(haversineKm(CAIRO, { latitude: NaN, longitude: 1 })).toBeNull();
  });

  it('distancesFrom maps target region ids, unknown ids → null', () => {
    const points = new Map([
      ['cairo', CAIRO],
      ['alex', ALEX],
      ['nowhere', { latitude: null, longitude: null }],
    ]);
    const [a, b, c, d] = distancesFrom('cairo', ['cairo', 'alex', 'nowhere', null], points);
    expect(a).toBe(0);
    expect(b).toBeGreaterThan(170);
    expect(c).toBeNull();
    expect(d).toBeNull();
    expect(distancesFrom(null, ['cairo'], points)).toEqual([null]);
    expect(distancesFrom('missing', ['cairo'], points)).toEqual([null]);
  });
});
