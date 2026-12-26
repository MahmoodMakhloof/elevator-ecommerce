import { askedItem } from './asked-item';

describe('askedItem', () => {
  it('reads the product and the quantity from the message the site writes', () => {
    expect(askedItem('السلام عليكم، أريد سعر: ريلاي سقوط فاز\nالكمية: 4\nhttps://montralift.com/items/0022d2dc-5ad1-4af7-aac2-9ea59d746c1f')).toEqual({
      key: '0022d2dc-5ad1-4af7-aac2-9ea59d746c1f',
      quantity: 4,
    });
    expect(askedItem("Hello, I'd like the price of: Door lock\nQuantity: 2\nhttps://montralift.com/items/door-lock?utm_source=x")).toEqual({ key: 'door-lock', quantity: 2 });
  });

  it('reads a product page shared from the browser, with its Arabic address', () => {
    expect(askedItem(`بكام دي؟ https://montralift.com/items/${encodeURIComponent('كالون-باب-150-مم')}`)).toEqual({ key: 'كالون-باب-150-مم', quantity: 1 });
    expect(askedItem('https://montralift.com/items/كالون-باب الكمية ٣')).toEqual({ key: 'كالون-باب', quantity: 3 });
  });

  it.each(['بكام كالون باب؟', 'https://montralift.com/items', 'https://montralift.com/categories/doors', 'https://x.com/items/%E0%A4%A', 'https://x.com/items/a%20b%27%3B', '', null, undefined])(
    '«%s» names no product',
    (text) => expect(askedItem(text)).toBeNull(),
  );
});
