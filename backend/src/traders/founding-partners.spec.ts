import { Decimal } from '@prisma/client/runtime/library';
import { FoundingConfig, capFor, decideGrant, kindsOf, pickFreeSlot, prioritiseFoundingFactories, resolveFoundingConfig } from './founding-partners';

const cfg = (o: Partial<FoundingConfig> = {}): FoundingConfig => ({ enabled: true, autoAssign: true, maxSuppliers: 2, maxFactories: 1, supplierMonths: 12, factoryMonths: 12, ...o });

describe('resolveFoundingConfig', () => {
  it('is OFF by default with the documented caps and months', () => {
    expect(resolveFoundingConfig({})).toEqual({ enabled: false, autoAssign: true, maxSuppliers: 50, maxFactories: 5, supplierMonths: 12, factoryMonths: 12 });
  });
  it('uses the new defaults (10 suppliers) once the programme is on', () => {
    expect(resolveFoundingConfig({ 'founding.enabled': '1' }).maxSuppliers).toBe(10);
  });
  it('keeps honouring the legacy keys until the new ones are saved', () => {
    const c = resolveFoundingConfig({ 'market.foundingMaxPerCountry': '7', 'market.foundingFreeMonths': '3' });
    expect([c.maxSuppliers, c.supplierMonths]).toEqual([7, 3]);
    const n = resolveFoundingConfig({ 'market.foundingMaxPerCountry': '7', 'founding.maxSuppliers': '4', 'founding.supplierMonths': '6' });
    expect([n.maxSuppliers, n.supplierMonths]).toEqual([4, 6]);
  });
  it('ignores garbage and out-of-range values', () => {
    const c = resolveFoundingConfig({ 'founding.maxFactories': 'x', 'founding.factoryMonths': '999' });
    expect([c.maxFactories, c.factoryMonths]).toEqual([5, 12]);
  });
});

describe('seats and grant decisions', () => {
  it('picks the lowest free seat and refuses when full', () => {
    expect(pickFreeSlot([], 2)).toBe(1);
    expect(pickFreeSlot([1, 3], 3)).toBe(2);
    expect(pickFreeSlot([1, 2], 2)).toBeNull();
    expect(pickFreeSlot([], 0)).toBeNull();
  });
  it('counts seats above a lowered cap as used', () => {
    expect(pickFreeSlot([1, 2, 9], 3)).toBeNull();
  });
  it('caps are per kind', () => {
    expect(capFor('SUPPLIER', cfg())).toBe(2);
    expect(capFor('FACTORY', cfg())).toBe(1);
    expect(decideGrant({ kind: 'FACTORY', auto: true, already: false, config: cfg(), taken: [1] })).toEqual({ ok: false, reason: 'CAP_REACHED' });
    expect(decideGrant({ kind: 'SUPPLIER', auto: true, already: false, config: cfg(), taken: [1] })).toEqual({ ok: true, slot: 2 });
  });
  it('disabled or autoAssign off means no AUTOMATIC grant, but manual still works', () => {
    expect(decideGrant({ kind: 'SUPPLIER', auto: true, already: false, config: cfg({ enabled: false }), taken: [] })).toEqual({ ok: false, reason: 'DISABLED' });
    expect(decideGrant({ kind: 'SUPPLIER', auto: true, already: false, config: cfg({ autoAssign: false }), taken: [] })).toEqual({ ok: false, reason: 'DISABLED' });
    expect(decideGrant({ kind: 'SUPPLIER', auto: false, already: false, config: cfg({ enabled: false }), taken: [] })).toEqual({ ok: true, slot: 1 });
  });
  it('does not grant twice', () => {
    expect(decideGrant({ kind: 'SUPPLIER', auto: false, already: true, config: cfg(), taken: [1] })).toEqual({ ok: false, reason: 'ALREADY' });
  });
  it('an account can hold the kinds it is', () => {
    expect(kindsOf({ isSupplier: true, isCabinManufacturer: false })).toEqual(['SUPPLIER']);
    expect(kindsOf({ isSupplier: false, isCabinManufacturer: true })).toEqual(['FACTORY']);
    expect(kindsOf({ isSupplier: true, isCabinManufacturer: true })).toEqual(['SUPPLIER', 'FACTORY']);
  });
});

describe('prioritiseFoundingFactories', () => {
  const m = (id: string, cost: number, isFounding = false) => ({ id, cost: new Decimal(cost), isFounding });
  it('puts a founding factory first among equally priced ones, keeping positions', () => {
    const out = prioritiseFoundingFactories([m('a', 100), m('b', 100, true), m('c', 120), m('d', 120, true)]);
    expect(out.map((x) => x.id)).toEqual(['b', 'a', 'd', 'c']);
  });
  it('never jumps a cheaper or dearer factory', () => {
    const out = prioritiseFoundingFactories([m('a', 100), m('b', 130, true)]);
    expect(out.map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('is a no-op without founding factories', () => {
    const input = [m('a', 100), m('b', 100), m('c', 90)];
    expect(prioritiseFoundingFactories(input).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});
