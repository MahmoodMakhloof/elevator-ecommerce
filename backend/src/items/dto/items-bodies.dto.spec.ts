import 'reflect-metadata';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { dtoErrors, validateAs } from '../../../test/helpers/validate-dto';
import { ImportItemsBodyDto, UpdateMinStockDto } from './items-bodies.dto';
import { ItemsController } from '../items.controller';

function bodyTypes(handler: string): any[] {
  const types = Reflect.getMetadata('design:paramtypes', ItemsController.prototype, handler) as any[];
  const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, ItemsController, handler) ?? {};
  return Object.entries(args)
    .filter(([k]) => k.startsWith('3:'))
    .map(([, v]: any) => types[v.index]);
}

describe('items @Body DTOs', () => {
  describe('UpdateMinStockDto', () => {
    it('accepts a non-negative integer (as the admin UI and e2e send it)', async () => {
      expect((await validateAs(UpdateMinStockDto, { minStock: 42 })).minStock).toBe(42);
      expect(await dtoErrors(UpdateMinStockDto, { minStock: 0 })).toEqual([]);
    });
    it.each([{}, { minStock: -1 }, { minStock: 1.5 }, { minStock: 10_000_001 }, { minStock: 5, price: 1 }])(
      'rejects %p',
      async (b) => expect(await dtoErrors(UpdateMinStockDto, b)).not.toEqual([]),
    );
    it('is the declared body type', () => expect(bodyTypes('updateMinStock')).toEqual([UpdateMinStockDto]));
  });

  describe('ImportItemsBodyDto (multipart text fields)', () => {
    it.each([{}, { dryRun: 'true' }, { dryRun: 'false' }])('accepts %p', async (b) => {
      expect(await dtoErrors(ImportItemsBodyDto, b)).toEqual([]);
    });
    it.each([{ dryRun: 'yes' }, { dryRun: 'true', categoryId: 'x' }])('rejects %p', async (b) => {
      expect(await dtoErrors(ImportItemsBodyDto, b)).not.toEqual([]);
    });
    it('is the declared body type', () => expect(bodyTypes('import')).toEqual([ImportItemsBodyDto]));
  });
});
