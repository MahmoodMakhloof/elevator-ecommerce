import 'reflect-metadata';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { MEMBER_ACTION_KEY } from '../business/member-access';
import { TradersController } from './traders.controller';
import { TraderAnalyticsQueryDto, TraderListQueryDto, UpdateTraderSectionsDto, DeprecatedSettlementDto } from './dto/traders-query.dto';
import { dtoErrors, validateAs } from '../../test/helpers/validate-dto';

const PORTAL = ['TRADER', 'CABIN_MANUFACTURER'];

describe('TradersController authorization', () => {
  const proto = TradersController.prototype as any;
  const handlers = Object.getOwnPropertyNames(proto).filter((n) => n !== 'constructor' && typeof proto[n] === 'function');
  const roles = (h: string) => Reflect.getMetadata(ROLES_KEY, proto[h]);

  it('every route declares explicit @Roles', () => {
    const missing = handlers.filter((h) => !Array.isArray(roles(h)) || roles(h).length === 0);
    expect(missing).toEqual([]);
  });

  it.each(['findAll', 'findOne', 'findBySlug', 'findAllAdmin', 'updateByAdmin', 'deleteTrader'])(
    '%s is ADMIN-only',
    (h) => expect(roles(h)).toEqual(['ADMIN']),
  );

  it.each(['getMyProfile', 'updateMyProfile', 'getMyAnalytics', 'getMyBalance', 'getMyBalanceBreakdown'])(
    '%s serves both portal audiences (supplier + cabin factory) and nobody else',
    (h) => expect([...roles(h)].sort()).toEqual([...PORTAL].sort()),
  );

  // Team members (SALES / ACCOUNTS) reach a handler only through @MemberAccess.
  const memberAction = (h: string) => Reflect.getMetadata(MEMBER_ACTION_KEY, proto[h]);
  it('profile edits and settlements stay owner-only; reads are opened by role', () => {
    expect(memberAction('updateMyProfile')).toBeUndefined();
    expect(memberAction('initiateMySettlement')).toBeUndefined();
    expect(memberAction('getMyProfile')).toBe('inbox.read');
    expect(memberAction('getMyBalance')).toBe('money.read');
    // Coverage areas are company settings: owner-only.
    expect(memberAction('updateMySections')).toBeUndefined();
    expect(memberAction('toggleMySection')).toBeUndefined();
    expect(memberAction('getMyAnalytics')).toBe('inbox.read');
  });
});

describe('TradersController query/body DTOs', () => {
  describe('TraderAnalyticsQueryDto.days', () => {
    it('defaults to 30 and converts numeric strings', async () => {
      expect((await validateAs(TraderAnalyticsQueryDto, {}, 'query')).days).toBe(30);
      expect((await validateAs(TraderAnalyticsQueryDto, { days: '7' }, 'query')).days).toBe(7);
      expect((await validateAs(TraderAnalyticsQueryDto, { days: '365' }, 'query')).days).toBe(365);
    });
    it.each(['0', '-5', '366', '100000', 'abc', '7.5'])('rejects days=%p', async (days) => {
      expect(await dtoErrors(TraderAnalyticsQueryDto, { days }, 'query')).not.toEqual([]);
    });
  });

  describe('TraderListQueryDto', () => {
    it('accepts limit and sortBy=rating', async () => {
      const q = await validateAs(TraderListQueryDto, { limit: '1', sortBy: 'rating' }, 'query');
      expect(q).toMatchObject({ limit: 1, sortBy: 'rating' });
    });
    it.each([{ limit: '0' }, { limit: '100000' }, { limit: 'x' }, { sortBy: 'password' }])('rejects %p', async (q) => {
      expect(await dtoErrors(TraderListQueryDto, q, 'query')).not.toEqual([]);
    });
  });

  describe('UpdateTraderSectionsDto', () => {
    it('accepts a list of ids (including empty to clear)', async () => {
      expect(await dtoErrors(UpdateTraderSectionsDto, { sectionIds: ['a', 'b'] })).toEqual([]);
      expect(await dtoErrors(UpdateTraderSectionsDto, { sectionIds: [] })).toEqual([]);
    });
    it('rejects missing, non-array, non-string members, oversized lists and extra fields', async () => {
      expect(await dtoErrors(UpdateTraderSectionsDto, {})).not.toEqual([]);
      expect(await dtoErrors(UpdateTraderSectionsDto, { sectionIds: 'a' })).not.toEqual([]);
      expect(await dtoErrors(UpdateTraderSectionsDto, { sectionIds: [{ a: 1 }] })).not.toEqual([]);
      expect(await dtoErrors(UpdateTraderSectionsDto, { sectionIds: Array.from({ length: 501 }, (_, i) => `s${i}`) })).not.toEqual([]);
      expect(await dtoErrors(UpdateTraderSectionsDto, { sectionIds: [], traderId: 'x' })).not.toEqual([]);
    });
  });

  describe('DeprecatedSettlementDto', () => {
    it('accepts the old optional shape and rejects extras', async () => {
      expect(await dtoErrors(DeprecatedSettlementDto, {})).toEqual([]);
      expect(await dtoErrors(DeprecatedSettlementDto, { notes: 'please settle' })).toEqual([]);
      expect(await dtoErrors(DeprecatedSettlementDto, { notes: 'x'.repeat(2001) })).not.toEqual([]);
      expect(await dtoErrors(DeprecatedSettlementDto, { amount: 5 })).not.toEqual([]);
    });
  });
});
