import { normalizeCartShareLines } from './cart-share.util';
import { CartSharesService } from './cart-shares.service';

/** v11 quote cart: cart-share lines carry `mode` (only QUOTE is stored; no mode = BUY). */
describe('cart share mode', () => {
  it('normalize keeps QUOTE, drops BUY/unknown to the default, merges duplicates', () => {
    expect(
      normalizeCartShareLines([
        { itemId: 'a', quantity: 2, mode: 'QUOTE' },
        { itemId: 'b', quantity: 1, mode: 'BUY' },
        { itemId: 'c', quantity: 1, mode: 'weird' },
        { itemId: 'a', quantity: 1 },
      ]),
    ).toEqual([
      { itemId: 'a', quantity: 3, mode: 'QUOTE' },
      { itemId: 'b', quantity: 1 },
      { itemId: 'c', quantity: 1 },
    ]);
  });

  it('keeps an unpriced item on a QUOTE line (price 0), still drops it on a BUY line, and stores the mode', async () => {
    let stored: any;
    const prisma: any = {
      item: { findMany: async () => [{ id: 'q', slug: null, name: 'Q', nameAr: null, images: [] }, { id: 'p', slug: 'p', name: 'P', nameAr: null, images: ['/uploads/p.jpg'] }, { id: 'u', slug: null, name: 'U', nameAr: null, images: [] }] },
      cartShare: { create: async (args: any) => { stored = args.data; return {}; } },
    };
    const pricing: any = { getItemPrice: async (id: string) => (id === 'p' ? { finalPrice: 100, stockAvailability: { totalStock: 3 } } : { finalPrice: 0 }) };
    const r: any = await new CartSharesService(prisma, pricing).create(
      [{ itemId: 'q', quantity: 2, mode: 'QUOTE' }, { itemId: 'p', quantity: 1 }, { itemId: 'u', quantity: 1, mode: 'BUY' }],
      new Date('2026-12-07T10:00:00Z'),
    );
    expect(r.items.map((i: any) => [i.itemId, i.price, i.mode])).toEqual([['q', 0, 'QUOTE'], ['p', 100, undefined]]);
    expect(r.droppedCount).toBe(1);
    expect(stored.items).toEqual([{ itemId: 'q', quantity: 2, mode: 'QUOTE' }, { itemId: 'p', quantity: 1 }]);
  });
});
