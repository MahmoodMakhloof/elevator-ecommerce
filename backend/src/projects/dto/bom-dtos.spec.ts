import 'reflect-metadata';
import { BOMCategory } from '@prisma/client';
import { dtoErrors } from '../../../test/helpers/validate-dto';
import { CreateBomPatternDto } from './create-bom-pattern.dto';
import { CreateBomItemDto, UpdateBomItemDto } from './bom-item.dto';

const line = (bomCategory: string) => ({
  label: 'line',
  bomCategory,
  productRole: 'role',
  quantityFormula: '1',
  unit: 'PCS',
});

describe('BOM DTO category validation', () => {
  const all = Object.values(BOMCategory);

  it('covers the seeded categories (SAFETY/ELECTRICAL/CABIN_FIXTURES)', () => {
    expect(all).toEqual(expect.arrayContaining(['SAFETY', 'ELECTRICAL', 'CABIN_FIXTURES']));
  });

  it.each(all)('CreateBomPatternDto accepts a %s line', async (cat) => {
    expect(await dtoErrors(CreateBomPatternDto, { name: 'p', items: [line(cat)] })).toEqual([]);
  });

  it('CreateBomPatternDto rejects an unknown category', async () => {
    expect(await dtoErrors(CreateBomPatternDto, { name: 'p', items: [line('BOGUS')] })).not.toEqual([]);
  });

  it.each(all)('CreateBomItemDto / UpdateBomItemDto accept category %s', async (cat) => {
    expect(await dtoErrors(CreateBomItemDto, { itemId: 'x', quantity: 1, unit: 'PCS', category: cat })).toEqual([]);
    expect(await dtoErrors(UpdateBomItemDto, { category: cat })).toEqual([]);
  });

  it('UpdateBomItemDto rejects an unknown category', async () => {
    expect(await dtoErrors(UpdateBomItemDto, { category: 'BOGUS' })).not.toEqual([]);
  });
});
