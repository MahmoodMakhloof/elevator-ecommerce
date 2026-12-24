import { BY_QUOTE, forModel } from './part-view';

const rope = { itemId: 'i1', name: 'Wire rope 8 mm', nameAr: 'حبل صلب 8 مم', price: 0, inStock: false, image: 'https://x/a.webp', category: 'حبال', slug: 'حبل-صلب' };

describe('forModel', () => {
  it('a part sold by quotes is there, with no word of stock, and no «999 days»', () => {
    expect(forModel([rope])).toEqual([{ itemId: 'i1', name: 'Wire rope 8 mm', nameAr: 'حبل صلب 8 مم', price: BY_QUOTE, category: 'حبال' }]);
    expect(forModel({ ...rope, brand: 'Gustav Wolf', leadTimeDays: 999 })).toEqual({ itemId: 'i1', name: 'Wire rope 8 mm', nameAr: 'حبل صلب 8 مم', price: BY_QUOTE, category: 'حبال', brand: 'Gustav Wolf' });
  });

  it('a priced part keeps its price, stock and lead time, and «loose» stays', () => {
    expect(forModel({ ...rope, price: 350, inStock: true, leadTimeDays: 3 })).toMatchObject({ price: 350, inStock: true, leadTimeDays: 3 });
    expect(forModel([{ ...rope, price: 350, inStock: false, loose: true }])).toMatchObject([{ price: 350, inStock: false, loose: true }]);
  });

  it('leaves every other result alone', () => {
    const cart = { items: [{ itemId: 'i1', inStock: false, unitPrice: 0 }] };
    expect(forModel(cart)).toBe(cart);
    expect(forModel(null)).toBeNull();
    expect(forModel(['أبواب'])).toEqual(['أبواب']);
  });
});
