import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { dtoErrors, validateAs } from '../../../test/helpers/validate-dto';
import { AdminSettlementDto, ListingReviewDto, SystemSettingsArrayPipe } from './admin-bodies.dto';
import { AdminController } from '../admin.controller';
import { AdminListingsController } from '../admin-listings.controller';

/** The metatype Nest will validate each handler's @Body() against. */
function bodyTypes(ctrl: any, handler: string): any[] {
  const types = Reflect.getMetadata('design:paramtypes', ctrl.prototype, handler) as any[];
  const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, ctrl, handler) ?? {};
  return Object.entries(args)
    .filter(([k]) => k.startsWith('3:')) // RouteParamtypes.BODY
    .map(([, v]: any) => ({ type: types[v.index], pipes: v.pipes }));
}

describe('admin @Body DTOs', () => {
  describe('ListingReviewDto (PATCH /admin/listings/:id/review)', () => {
    it.each(['APPROVE', 'REJECT'])('accepts %s', async (action) => {
      expect(await dtoErrors(ListingReviewDto, { action })).toEqual([]);
    });
    it.each([{}, { action: 'DELETE' }, { action: 'approve' }, { action: 'APPROVE', extra: 1 }])('rejects %p', async (b) => {
      expect(await dtoErrors(ListingReviewDto, b)).not.toEqual([]);
    });
    it('is the declared body type of the controller', () => {
      expect(bodyTypes(AdminListingsController, 'review').map((b) => b.type)).toEqual([ListingReviewDto]);
    });
  });

  describe('AdminSettlementDto (deprecated POST /admin/settlements/traders/:id)', () => {
    it('keeps the old optional shape', async () => {
      expect(await dtoErrors(AdminSettlementDto, {})).toEqual([]);
      expect(await dtoErrors(AdminSettlementDto, { notes: 'n/a' })).toEqual([]);
      expect(await dtoErrors(AdminSettlementDto, { notes: 'n/a', attachmentUrl: 'https://x/y.pdf' })).toEqual([]);
    });
    it('rejects unknown fields and oversized notes', async () => {
      expect(await dtoErrors(AdminSettlementDto, { amount: 5 })).not.toEqual([]);
      expect(await dtoErrors(AdminSettlementDto, { notes: 'x'.repeat(2001) })).not.toEqual([]);
    });
    it('is the declared body type of the controller', () => {
      expect(bodyTypes(AdminController, 'initiateTraderSettlement').map((b) => b.type)).toEqual([AdminSettlementDto]);
    });
  });

  describe('SystemSettingsArrayPipe (PATCH /admin/settings)', () => {
    const pipe = new SystemSettingsArrayPipe();
    const run = (v: unknown) => pipe.transform(v, { type: 'body', metatype: Array, data: undefined });

    it('accepts the frontend/e2e shape [{ key, value }]', async () => {
      const out = await run([
        { key: 'some_general_flag', value: 'on' },
        { key: 'assignment_timeout_minutes', value: '15' },
        { key: 'platform_bank_details', value: JSON.stringify({ bankName: 'CIB' }) },
      ]);
      expect(out).toHaveLength(3);
      expect(out[0]).toEqual({ key: 'some_general_flag', value: 'on' });
    });

    it.each([
      ['a non-array body', { key: 'a', value: 'b' }],
      ['an empty array', []],
      ['a missing value', [{ key: 'a' }]],
      ['a missing key', [{ value: 'a' }]],
      ['an object value', [{ key: 'a', value: { x: 1 } }]],
      ['an extra field', [{ key: 'a', value: 'b', category: 'pricing' }]],
      ['a key with spaces/symbols', [{ key: 'a b;drop', value: 'x' }]],
      ['an over-long key', [{ key: 'k'.repeat(101), value: 'x' }]],
      ['an over-long value', [{ key: 'a', value: 'x'.repeat(65_001) }]],
      ['too many entries', Array.from({ length: 201 }, (_, i) => ({ key: `k${i}`, value: 'v' }))],
    ])('rejects %s', async (_l, body) => {
      await expect(run(body)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('is wired as the pipe on the controller body', () => {
      const [b] = bodyTypes(AdminController, 'updateSystemSettings');
      expect(b.pipes.some((p: any) => p === SystemSettingsArrayPipe || p instanceof SystemSettingsArrayPipe)).toBe(true);
    });
  });

  it('validateAs helper sanity: ListingReviewDto round-trips', async () => {
    expect(await validateAs(ListingReviewDto, { action: 'APPROVE' })).toBeInstanceOf(ListingReviewDto);
  });
});
