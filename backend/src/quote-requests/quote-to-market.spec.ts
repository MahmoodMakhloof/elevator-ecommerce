import { cartToMarketLines } from './quote-to-market';
import { QUOTE_REQUESTS_RETIRED_CODE, quoteRequestsGone } from './quote-retired';

describe('unpriced cart → open-market lines', () => {
  const items = new Map([
    ['a', { id: 'a', name: 'Door motor', nameAr: 'موتور باب', brand: 'Fermator', categoryId: 'cat1', slug: 'motor-bab' }],
    ['b', { id: 'b', name: 'Rope', nameAr: null, brand: null, categoryId: null, slug: null }],
  ]);

  it('one line per item (quantities summed), Arabic name first, brand and category kept', () => {
    const lines = cartToMarketLines(
      [{ itemId: 'a', quantity: 1 }, { itemId: 'b', quantity: 3 }, { itemId: 'a', quantity: 2 }, { itemId: 'gone', quantity: 1 }],
      items,
    );
    expect(lines).toEqual([
      { kind: 'PART', name: 'موتور باب', quantity: 3, brand: 'Fermator', categoryId: 'cat1', notes: 'من كتالوج مونترا: motor-bab' },
      { kind: 'PART', name: 'Rope', quantity: 3, notes: 'من كتالوج مونترا' },
    ]);
  });

  it('caps the number of lines', () => {
    expect(cartToMarketLines([{ itemId: 'a', quantity: 1 }, { itemId: 'b', quantity: 1 }], items, 1)).toHaveLength(1);
  });
});

describe('retired manual quote requests', () => {
  it('answers 410 with a clear code', () => {
    const e: any = quoteRequestsGone();
    expect(e.getStatus()).toBe(410);
    expect(e.getResponse().code).toBe(QUOTE_REQUESTS_RETIRED_CODE);
  });
});
