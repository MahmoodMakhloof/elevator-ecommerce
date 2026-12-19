import { estimateLiftSize, speedForFloors } from './lift-sizing';

describe('estimateLiftSize', () => {
  it('sizes a common Egyptian building: 8 floors, 8 passengers', () => {
    const r = estimateLiftSize({ floors: 8, passengers: 8 });
    expect(r).toMatchObject({ ok: true, loadKg: 630, speedMs: 1, drive: 'geared', motorHp: 10 });
  });

  it('reads Arabic-Indic digits and asks for passengers when nothing is known', () => {
    expect(estimateLiftSize({ floors: '٥' as any, passengers: '٦' as any })).toMatchObject({ ok: true, loadKg: 450 });
    expect(estimateLiftSize({ floors: 5 })).toEqual({ ok: false, needs: ['passengers'] });
  });

  it('picks speed by floors', () => {
    expect([3, 10, 15, 30].map(speedForFloors)).toEqual([0.63, 1, 1.6, 2.5]);
  });

  it('a gearless machine needs less power than a geared one', () => {
    const g = estimateLiftSize({ floors: 10, passengers: 13 }) as any;
    const gl = estimateLiftSize({ floors: 10, passengers: 13, drive: 'gearless' }) as any;
    expect(gl.motorKw).toBeLessThan(g.motorKw);
  });
});
