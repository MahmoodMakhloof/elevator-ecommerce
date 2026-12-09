import 'reflect-metadata';
import { OpsAdminController, OpsPublicController } from './ops.controller';
import { PILOT_SECTION_KEY } from './pilot.guard';
import { OpenMarketCustomerController } from '../open-market/open-market.controller';
import { UsedMarketController } from '../used-market/used-market.controller';

describe('ops permissions', () => {
  it('pilot editing, waitlist, approvals and reward decisions are ADMIN-only behind JWT + roles guards', () => {
    expect(Reflect.getMetadata('roles', OpsAdminController)).toEqual(['ADMIN']);
    const guards = Reflect.getMetadata('__guards__', OpsAdminController) as Array<{ name: string }>;
    expect(guards.map((g) => g.name)).toEqual(['JwtAuthGuard', 'RolesGuard']);
    for (const m of ['setPilotScope', 'waitlist', 'waitlistExport', 'approvalsOverview', 'setOwner', 'approveReward', 'rejectReward']) {
      expect(Reflect.getMetadata('isPublic', (OpsAdminController.prototype as any)[m])).toBeUndefined();
    }
  });

  it('only the scope, the waitlist sign-up and the reward offer are public', () => {
    for (const m of ['scope', 'join', 'dealRewardOffer']) {
      expect(Reflect.getMetadata('isPublic', (OpsPublicController.prototype as any)[m])).toBe(true);
    }
  });

  it('create endpoints carry their pilot section', () => {
    expect(Reflect.getMetadata(PILOT_SECTION_KEY, OpenMarketCustomerController.prototype.create)).toBe('market');
    expect(Reflect.getMetadata(PILOT_SECTION_KEY, UsedOpenMarketCustomerController.prototype.create)).toBe('used');
  });
});
