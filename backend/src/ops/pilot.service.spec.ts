import { PilotService } from './pilot.service';

function prisma(values: Record<string, string>) {
  return {
    systemSetting: { findMany: jest.fn(async () => Object.entries(values).map(([key, value]) => ({ key, value }))) },
    pilotWaitlistLead: { upsert: jest.fn(async () => ({})) },
  } as any;
}

async function codeOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p;
    return null;
  } catch (e) {
    return (e as { response?: { code?: string } }).response?.code ?? 'THROWN';
  }
}

describe('PilotService', () => {
  it('lets everything through by default', async () => {
    const s = new PilotService(prisma({}));
    await expect(s.assertOpen('tenders', { countryCode: 'EG', regionId: 'x' })).resolves.toBeUndefined();
  });

  it('refuses a hidden section and a place outside the pilot', async () => {
    const s = new PilotService(prisma({ 'pilot.hiddenSections': '["tenders"]', 'pilot.regions': '{"EG":["cairo"]}' }));
    await expect(s.scope(true)).resolves.toEqual({ hiddenSections: ['tenders'], regions: { EG: ['cairo'] } });
    expect(await codeOf(s.assertOpen('tenders', {}))).toBe('PILOT_SECTION_CLOSED');
    expect(await codeOf(s.assertOpen('market', { countryCode: 'EG', regionId: 'alex' }))).toBe('PILOT_OUT_OF_AREA');
    await expect(s.assertOpen('market', { countryCode: 'EG', regionId: 'cairo' })).resolves.toBeUndefined();
  });

  it('fails open when the settings cannot be read', async () => {
    const p = { systemSetting: { findMany: jest.fn(async () => { throw new Error('db'); }) } } as any;
    const s = new PilotService(p);
    await expect(s.scope(true)).resolves.toEqual({ hiddenSections: [], regions: {} });
  });

  it('stores one waitlist row per phone and country and rejects a bad phone', async () => {
    const p = prisma({});
    const s = new PilotService(p);
    expect(await codeOf(s.joinWaitlist({ countryCode: 'eg', phone: '01' }, null, 'ar'))).toBe('PILOT_WAITLIST_PHONE');
    await s.joinWaitlist({ countryCode: 'eg', phone: '+20 100 000 0000', section: 'market' }, null, 'ar');
    expect(p.pilotWaitlistLead.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { phone_countryCode: { phone: '+201000000000', countryCode: 'EG' } } }),
    );
  });
});
