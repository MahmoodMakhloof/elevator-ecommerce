import { canPayFromHeld, payableInvoice } from './commission-payments.policy';

describe('in-app dues payment policy', () => {
  it('only issued or overdue invoices are payable', () => {
    expect(payableInvoice('ISSUED')).toBe(true);
    expect(payableInvoice('OVERDUE')).toBe(true);
    for (const s of ['DRAFT', 'PAID', 'CANCELLED']) expect(payableInvoice(s)).toBe(false);
  });

  it('held money must cover the whole invoice', () => {
    expect(canPayFromHeld(900, 900)).toBe(true);
    expect(canPayFromHeld(899.995, 900)).toBe(true);
    expect(canPayFromHeld(500, 900)).toBe(false);
    expect(canPayFromHeld(0, 0)).toBe(false);
    expect(canPayFromHeld({ toString: () => '1000' }, { toString: () => '900' })).toBe(true);
  });
});
