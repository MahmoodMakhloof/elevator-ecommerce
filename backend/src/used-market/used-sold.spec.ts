import { soldDetails } from './used-sold';

describe('used «مباع» details', () => {
  const reveals = [{ id: 'r1', buyerUserId: 'b1' }];
  it('keeps an optional price and a buyer among the listing contacts', () => {
    expect(soldDetails({ soldPrice: 45000.4567, buyerRevealId: 'r1' }, reveals, 2)).toEqual({ ok: true, soldPrice: 45000.46, soldRevealId: 'r1', soldBuyerUserId: 'b1', soldOutside: false });
    expect(soldDetails({ soldOutside: true }, [])).toEqual({ ok: true, soldPrice: null, soldRevealId: null, soldBuyerUserId: null, soldOutside: true });
    expect(soldDetails({}, [])).toEqual({ ok: true, soldPrice: null, soldRevealId: null, soldBuyerUserId: null, soldOutside: null });
  });
  it('refuses an unknown buyer, both answers, or a bad price', () => {
    expect(soldDetails({ buyerRevealId: 'zz' }, reveals)).toEqual({ ok: false, code: 'BUYER_NOT_REVEALED' });
    expect(soldDetails({ buyerRevealId: 'r1', soldOutside: true }, reveals)).toEqual({ ok: false, code: 'BOTH' });
    expect(soldDetails({ soldPrice: -3 }, [])).toEqual({ ok: false, code: 'PRICE' });
  });
});
