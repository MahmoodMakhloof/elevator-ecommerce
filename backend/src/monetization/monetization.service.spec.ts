import { MonetizationService } from './monetization.service';
import * as readiness from './monetization-readiness';

jest.mock('./monetization-readiness', () => ({
  ...jest.requireActual('./monetization-readiness'),
  readEffectiveSettings: jest.fn(),
  guardProfitSwitchWrites: jest.fn(),
}));
jest.mock('../common/platform-settings.util', () => ({ getPlatformBankDetails: jest.fn().mockResolvedValue({ iban: 'EG123' }) }));

const eff = readiness.readEffectiveSettings as jest.Mock;
const guard = readiness.guardProfitSwitchWrites as jest.Mock;

const prisma = {
  serviceProviderProfile: { count: jest.fn().mockResolvedValue(2) },
  country: { findMany: jest.fn().mockResolvedValue([]) },
} as any;

describe('MonetizationService.channels (GET aggregation)', () => {
  const svc = new MonetizationService(prisma);
  beforeEach(() => {
    eff.mockImplementation(async (_p: unknown, keys: string[]) => Object.fromEntries(keys.map((k) => [k, ''])));
    guard.mockResolvedValue({ opened: [], closed: [] });
  });

  it('lists every preset with switches (current/open/closed), config metadata and the close dry run', async () => {
    const res = await svc.channels(new Date('2027-01-01'));
    expect(res.channels.map((c) => c.channel)).toEqual(['technicians', 'openMarket', 'used', 'tenders', 'contracts', 'providerSubscription']);
    expect(res.withoutPaidMode.map((c) => c.channel)).toEqual(expect.arrayContaining(['cabin', 'store']));
    const used = res.channels.find((c) => c.channel === 'used')!;
    expect(used.switches[0]).toMatchObject({ key: 'usedMarket.featuredEnabled', open: '0', closed: '1', profitSwitch: true });
    expect(used.config.map((f) => f.key)).toEqual(['usedMarket.featuredPrice', 'usedMarket.featuredDays']);
    expect(used.config[0]).toMatchObject({ type: 'number', labelAr: expect.any(String), labelEn: expect.any(String) });
    expect(used.closeCheck!.ready).toBe(false);
    expect(used.closeCheck!.problems.map((p) => p.code)).toContain('FEATURED_PRICE_ZERO');
    expect(used.closeCheck!.problems[0]).toMatchObject({ messageAr: expect.any(String), messageEn: expect.any(String) });
  });

  it('reports the typed phrases when the guard asks for confirmation, and skips the dry run for a CLOSED channel', async () => {
    eff.mockImplementation(async (_p: unknown, keys: string[]) => {
      const v: Record<string, string> = Object.fromEntries(keys.map((k) => [k, '']));
      Object.assign(v, { 'providers.contractBilling': '0', 'providers.contractCommissionPercent': '5', 'providers.phase': 'SUBSCRIPTION', 'providers.subscriptionPrices': '{"EG":300}' });
      return v;
    });
    guard.mockRejectedValue(Object.assign(new (require('@nestjs/common').ConflictException)({ code: 'MONETIZATION_CONFIRMATION_REQUIRED', message: 'm', missing: [{ id: 'providers.contractBilling', phrase: 'providers.contractBilling', unmetAr: ['x'], unmetEn: ['y'] }] })));
    const res = await svc.channels(new Date('2027-01-01'));
    const contracts = res.channels.find((c) => c.channel === 'contracts')!;
    expect(contracts.closeCheck).toMatchObject({ ready: false, confirmationRequired: true, phrases: ['providers.contractBilling'] });
    const sub = res.channels.find((c) => c.channel === 'providerSubscription')!;
    expect(sub.state).toBe('CLOSED');
    expect(sub.closeCheck).toBeNull();
  });
});
