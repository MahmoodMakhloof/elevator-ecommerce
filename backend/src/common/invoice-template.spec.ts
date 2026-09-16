import { displayVatBreakdown, formatEGP } from './invoice-template';

/**
 * Amounts on every generated document (commission invoices, client invoices,
 * delivery notes, project-order invoices) are shown in whole pounds. Customer
 * prices are stored as whole pounds by the pricing engine, so a "75.00" was
 * only ever noise the owner asked to remove.
 */
describe('formatEGP', () => {
  it('shows whole pounds without piastres', () => {
    expect(formatEGP(75)).toBe('75 ج.م');
  });

  it('groups thousands', () => {
    expect(formatEGP(1575)).toBe('1,575 ج.م');
  });

  it('rounds a fractional amount to the nearest pound for display', () => {
    expect(formatEGP(22.5)).toBe('23 ج.م');
    expect(formatEGP(14.49)).toBe('14 ج.م');
  });

  it('treats a non-finite amount as zero instead of printing NaN', () => {
    expect(formatEGP(Number.NaN)).toBe('0 ج.م');
  });
});

/**
 * Whole-pound display must not break the arithmetic a customer checks on an
 * invoice. Net and VAT are stored at 2dp and always sum to the total, but
 * rounding each line independently can show net + VAT one pound over the
 * total (e.g. 1381.50 + 193.50 = 1575 displays as 1382 + 194 = 1576). The
 * displayed net is therefore derived from the displayed total and VAT.
 */
describe('displayVatBreakdown', () => {
  it('passes whole-pound amounts through unchanged', () => {
    expect(displayVatBreakdown(1140, 140)).toEqual({ subtotal: 1000, vatAmount: 140, total: 1140 });
  });

  it('keeps the lines adding up when both would round the same way', () => {
    const shown = displayVatBreakdown(1575, 193.5);
    expect(shown.subtotal + shown.vatAmount).toBe(shown.total);
    expect(shown.total).toBe(1575);
  });

  it('reconciles for every whole-pound total a real VAT split can produce', () => {
    for (let total = 1; total <= 5000; total++) {
      const vat = Math.round(((total * 14) / 114) * 100) / 100;
      const shown = displayVatBreakdown(total, vat);
      expect(shown.subtotal + shown.vatAmount).toBe(shown.total);
    }
  });
});
