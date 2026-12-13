import { BadRequestException } from '@nestjs/common';
import { FoundingPartnersService } from './founding-partners.service';

type Slot = { kind: string; countryCode: string; slot: number; traderId: string; auto: boolean };

/** In-memory prisma fake with the unique keys of founding_slots (the concurrency guard). */
function fake(settings: Record<string, string> = {}, traders: any[] = []) {
  const slots: Slot[] = [];
  const profiles = new Map<string, any>(traders.map((t) => [t.id, { isFoundingTrader: false, isFoundingFactory: false, isSupplier: true, isCabinManufacturer: false, countryCode: 'EG', ...t }]));
  const plans = new Map<string, any>();
  const notices: any[] = [];
  const p2002 = () => Object.assign(new Error('unique'), { code: 'P2002' });
  const tx: any = {
    foundingSlot: {
      create: async ({ data }: any) => {
        if (slots.some((s) => s.kind === data.kind && s.countryCode === data.countryCode && s.slot === data.slot)) throw p2002();
        if (slots.some((s) => s.traderId === data.traderId && s.kind === data.kind)) throw p2002();
        slots.push({ ...data });
      },
      deleteMany: async ({ where }: any) => {
        for (let i = slots.length - 1; i >= 0; i--) if (slots[i].traderId === where.traderId && slots[i].kind === where.kind) slots.splice(i, 1);
      },
    },
    traderProfile: { update: async ({ where, data }: any) => void Object.assign(profiles.get(where.id), data) },
    marketTraderPlan: {
      findUnique: async ({ where }: any) => plans.get(where.traderId) ?? null,
      upsert: async ({ where, create, update }: any) => void plans.set(where.traderId, plans.has(where.traderId) ? { ...plans.get(where.traderId), ...update } : create),
    },
  };
  const prisma: any = {
    systemSetting: { findMany: async () => Object.entries(settings).map(([key, value]) => ({ key, value })) },
    traderProfile: { findUnique: async ({ where }: any) => profiles.get(where.id) ?? null, update: tx.traderProfile.update },
    foundingSlot: {
      ...tx.foundingSlot,
      findMany: async ({ where }: any) => slots.filter((s) => s.kind === where.kind && s.countryCode === where.countryCode).map((s) => ({ slot: s.slot })),
      findFirst: async ({ where }: any) => slots.find((s) => s.traderId === where.traderId && s.kind === where.kind) ?? null,
    },
    notification: { create: async (a: any) => { notices.push(a.data); return { id: 'n', ...a.data }; } },
    $transaction: async (fn: any) => fn(tx),
  };
  return { svc: new FoundingPartnersService(prisma), slots, profiles, plans, notices };
}
const on = { 'founding.enabled': '1', 'founding.maxSuppliers': '2', 'founding.maxFactories': '1' };
const sup = (id: string, extra = {}) => ({ id, ...extra });
const fac = (id: string, extra = {}) => ({ id, isSupplier: false, isCabinManufacturer: true, ...extra });

describe('FoundingPartnersService', () => {
  it('is a no-op while the programme is off', async () => {
    const f = fake({}, [sup('s1')]);
    expect(await f.svc.autoAssignOnApproval('s1')).toEqual([]);
    expect(f.profiles.get('s1').isFoundingTrader).toBe(false);
  });

  it('auto-grants in approval order until the supplier cap, then stops', async () => {
    const f = fake(on, [sup('s1'), sup('s2'), sup('s3')]);
    await f.svc.autoAssignOnApproval('s1');
    await f.svc.autoAssignOnApproval('s2');
    const third = await f.svc.autoAssignOnApproval('s3');
    expect(['s1', 's2', 's3'].map((id) => f.profiles.get(id).isFoundingTrader)).toEqual([true, true, false]);
    expect(third).toEqual([{ granted: false, kind: 'SUPPLIER', reason: 'CAP_REACHED' }]);
    expect(f.slots.map((s) => [s.traderId, s.slot, s.auto])).toEqual([['s1', 1, true], ['s2', 2, true]]);
  });

  it('keeps separate caps per kind and per country', async () => {
    const f = fake(on, [fac('f1'), fac('f2'), fac('f3', { countryCode: 'SA' }), sup('s1')]);
    await f.svc.autoAssignOnApproval('f1');
    await f.svc.autoAssignOnApproval('f2');
    await f.svc.autoAssignOnApproval('f3');
    await f.svc.autoAssignOnApproval('s1');
    expect(['f1', 'f2', 'f3'].map((id) => f.profiles.get(id).isFoundingFactory)).toEqual([true, false, true]);
    expect(f.profiles.get('s1').isFoundingTrader).toBe(true);
  });

  it('supplier grant gives the free plan period; factory grant records its end and never touches pricing/plan', async () => {
    const f = fake(on, [sup('s1'), fac('f1')]);
    const now = new Date('2026-12-01T00:00:00Z');
    await f.svc.autoAssignOnApproval('s1', now);
    await f.svc.autoAssignOnApproval('f1', now);
    expect(f.plans.get('s1')).toMatchObject({ tier: 'SUBSCRIBED', subscribedUntil: new Date('2027-12-01T00:00:00Z') });
    expect(f.profiles.get('f1')).toMatchObject({ isFoundingFactory: true, foundingFactorySince: now, foundingFactoryUntil: new Date('2027-12-01T00:00:00Z') });
    expect(f.plans.has('f1')).toBe(false);
    expect(f.notices.map((n) => n.metadata.kind)).toEqual(['market.founding.welcome', 'market.founding.factory.welcome']);
  });

  it('manual grants count toward the cap and work while the programme is off; revoke frees the seat', async () => {
    const f = fake({ 'founding.maxSuppliers': '1' }, [sup('s1'), sup('s2')]);
    await f.svc.grant('s1', 'SUPPLIER');
    await expect(f.svc.grant('s2', 'SUPPLIER')).rejects.toBeInstanceOf(BadRequestException);
    await f.svc.revoke('s1', 'SUPPLIER');
    expect(f.profiles.get('s1').isFoundingTrader).toBe(false);
    await f.svc.grant('s2', 'SUPPLIER');
    expect(f.profiles.get('s2').isFoundingTrader).toBe(true);
  });

  it('refuses a kind the account is not', async () => {
    const f = fake(on, [sup('s1')]);
    await expect(f.svc.grant('s1', 'FACTORY')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('never grants the same partner twice', async () => {
    const f = fake(on, [sup('s1')]);
    await f.svc.autoAssignOnApproval('s1');
    const again = await f.svc.autoAssignOnApproval('s1');
    expect(again).toEqual([{ granted: false, kind: 'SUPPLIER', reason: 'ALREADY' }]);
    expect(f.slots).toHaveLength(1);
  });

  it('does not over-grant under concurrency (the unique seat key serialises racers)', async () => {
    const f = fake({ ...on, 'founding.maxSuppliers': '3' }, Array.from({ length: 10 }, (_, i) => sup(`s${i}`)));
    await Promise.all(Array.from({ length: 10 }, (_, i) => f.svc.autoAssignOnApproval(`s${i}`)));
    expect(f.slots).toHaveLength(3);
    expect(new Set(f.slots.map((s) => s.slot)).size).toBe(3);
    expect([...f.profiles.values()].filter((p) => p.isFoundingTrader)).toHaveLength(3);
  });

  it('a legacy cap still bounds manual grants while the programme is off', async () => {
    const f = fake({ 'market.foundingMaxPerCountry': '1' }, [sup('s1'), sup('s2')]);
    await f.svc.grant('s1', 'SUPPLIER');
    await expect(f.svc.grant('s2', 'SUPPLIER')).rejects.toThrow(/limit reached/);
  });
});
