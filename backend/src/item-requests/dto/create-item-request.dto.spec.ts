import 'reflect-metadata';
import { dtoErrors } from '../../../test/helpers/validate-dto';
import { CreateItemRequestDto, MAX_ITEM_REQUEST_IMAGES } from './create-item-request.dto';

const base = { name: 'Door operator', categoryId: 'cat-1' };

describe('CreateItemRequestDto.images bounds', () => {
  it('accepts no images, and up to the cap', async () => {
    expect(await dtoErrors(CreateItemRequestDto, base)).toEqual([]);
    const imgs = Array.from({ length: MAX_ITEM_REQUEST_IMAGES }, (_, i) => `/uploads/i${i}.jpg`);
    expect(await dtoErrors(CreateItemRequestDto, { ...base, images: imgs })).toEqual([]);
  });

  it('rejects more than the cap (the trader UI allows 5; backend allows 10)', async () => {
    expect(MAX_ITEM_REQUEST_IMAGES).toBe(10);
    const imgs = Array.from({ length: MAX_ITEM_REQUEST_IMAGES + 1 }, (_, i) => `/uploads/i${i}.jpg`);
    expect(await dtoErrors(CreateItemRequestDto, { ...base, images: imgs })).not.toEqual([]);
  });

  it('rejects over-long image URLs', async () => {
    expect(await dtoErrors(CreateItemRequestDto, { ...base, images: ['x'.repeat(2049)] })).not.toEqual([]);
  });
});
